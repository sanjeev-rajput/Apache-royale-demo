import test from "node:test";
import assert from "node:assert/strict";

import { validateAssessmentPayload, toLearnerAssessment } from "../adaptive/assessment/adaptiveAssessmentValidator.js";
import { decideAssessment, MAX_GENERATION_ATTEMPTS } from "../adaptive/assessment/adaptiveAssessmentDecision.js";
import { AssessmentAttemptManager } from "../adaptive/assessment/adaptiveAssessmentAttemptManager.js";
import { evaluateAnswers } from "../adaptive/assessment/adaptiveAssessmentEvaluator.js";
import { isAdaptiveAssessmentVerificationEnabled } from "../adaptive/assessment/adaptiveAssessmentVerificationConfig.js";
import { prepareAdaptiveAssessment } from "../adaptive/assessment/adaptiveAssessmentOrchestrator.js";
import { getAdaptiveAssessmentQuestionRange } from "../adaptive/assessment/adaptiveAssessmentQuestionConfig.js";

function validPayload(count = 3) {
  return {
    title: "Fractions",
    instructions: "Choose one answer.",
    questions: Array.from({ length: count }, (_, index) => ({
      id: `q${index + 1}`,
      prompt: `What is ${index + 1} divided by 1?`,
      options: [
        { id: "A", text: String(index + 1) },
        { id: "B", text: "0" },
        { id: "C", text: "2" },
        { id: "D", text: "3" }
      ],
      correctOptionId: "A",
      explanation: "Dividing by one leaves the number unchanged."
    }))
  };
}

test("AI assessment question count is controlled by configProp", () => {
  assert.deepEqual(getAdaptiveAssessmentQuestionRange(), { min: 3, max: 3 });
});

test("AI assessment validator accepts exactly three questions and rejects other counts", () => {
  assert.equal(validateAssessmentPayload(validPayload(3)).questions.length, 3);
  assert.throws(() => validateAssessmentPayload(validPayload(2)), /exactly 3 questions/i);
  assert.throws(() => validateAssessmentPayload(validPayload(5)), /exactly 3 questions/i);
});

test("Adaptive validator rejects an empty option before learner delivery", () => {
  const payload = validPayload();
  payload.questions[2].options[3].text = "  ";
  assert.throws(() => validateAssessmentPayload(payload), /option D must be a non-empty string/i);
});

test("Adaptive learner payload never contains answer keys or explanations", () => {
  const assessment = validateAssessmentPayload(validPayload());
  const learnerView = toLearnerAssessment(assessment);
  assert.equal("correctOptionId" in learnerView.questions[0], false);
  assert.equal("explanation" in learnerView.questions[0], false);
  assert.equal(learnerView.questions.length, 3);
});

test("decision engine accepts verified content and bounds regeneration", () => {
  assert.deepEqual(decideAssessment({ accepted: true }, 1), { action: "accept" });
  assert.equal(decideAssessment({ accepted: false, failures: ["q1 mismatch"] }, 1).action, "regenerate");
  assert.equal(decideAssessment({ accepted: false, failures: ["q1 mismatch"] }, MAX_GENERATION_ATTEMPTS).action, "reject");
});

test("Adaptive attempts score deterministically and reject duplicate submissions", () => {
  const manager = new AssessmentAttemptManager();
  const assessment = validateAssessmentPayload(validPayload());
  const attempt = manager.create({ assessment, context: { topic: "fractions" } });
  const result = evaluateAnswers(assessment, assessment.questions.map(question => ({
    questionId: question.id,
    selectedOptionId: "A"
  })));
  assert.equal(result.score, 3);
  assert.equal(result.percentage, 100);
  manager.markSubmitted(attempt.attemptId, result);
  assert.throws(() => manager.markSubmitted(attempt.attemptId, result), /already been submitted/i);
});


test("independent assessment verification is controlled by configProp", () => {
  assert.equal(isAdaptiveAssessmentVerificationEnabled(), false);
});

test("semantic verification accepts before attempt creation and uses one batched check per assessment", async () => {
  let generationCalls = 0;
  let verificationCalls = 0;
  const assessment = await prepareAdaptiveAssessment({ topic: "Fractions", grade: "Class 6" }, {
    verificationEnabled: true,
    generate: async () => { generationCalls++; return validPayload(); },
    verify: async (candidate) => {
      verificationCalls++;
      assert.equal(candidate.questions.length, 3);
      return { accepted: true, verifiedCount: 3, questionCount: 3, failures: [] };
    }
  });
  assert.equal(assessment.questions.length, 3);
  assert.equal(generationCalls, 1);
  assert.equal(verificationCalls, 1);
});

test("semantic rejection regenerates once and only returns an accepted assessment", async () => {
  let generationCalls = 0;
  let verificationCalls = 0;
  const assessment = await prepareAdaptiveAssessment({ topic: "Fractions" }, {
    verificationEnabled: true,
    generate: async () => { generationCalls++; return validPayload(); },
    verify: async () => {
      verificationCalls++;
      return verificationCalls === 1
        ? { accepted: false, failures: ["q2: ambiguous" ] }
        : { accepted: true, verifiedCount: 3, questionCount: 3, failures: [] };
    }
  });
  assert.equal(assessment.questions.length, 3);
  assert.equal(generationCalls, 2);
  assert.equal(verificationCalls, 2);
});

test("semantic rejection after the bounded retry fails closed", async () => {
  await assert.rejects(
    prepareAdaptiveAssessment({ topic: "Fractions" }, {
      verificationEnabled: true,
      generate: async () => validPayload(),
      verify: async () => ({ accepted: false, failures: ["q1: answer key mismatch"] })
    }),
    error => error.code === "ADAPTIVE_ASSESSMENT_QUALITY_FAILED" && error.statusCode === 502
  );
});

test("verifier outage fails closed instead of returning unverified questions", async () => {
  await assert.rejects(
    prepareAdaptiveAssessment({ topic: "Fractions" }, {
      verificationEnabled: true,
      generate: async () => validPayload(),
      verify: async () => { throw new Error("provider timeout"); }
    }),
    error => error.code === "ADAPTIVE_ASSESSMENT_VERIFICATION_UNAVAILABLE" && error.statusCode === 503
  );
});

test("verification disabled preserves the single-generation path without a verifier call", async () => {
  let verificationCalls = 0;
  const assessment = await prepareAdaptiveAssessment({ topic: "Fractions" }, {
    verificationEnabled: false,
    generate: async () => validPayload(),
    verify: async () => { verificationCalls++; throw new Error("must not run"); }
  });
  assert.equal(assessment.questions.length, 3);
  assert.equal(verificationCalls, 0);
});
