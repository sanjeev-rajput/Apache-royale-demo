import test from "node:test";
import assert from "node:assert/strict";
import { configProp } from "../services/configProp.js";
import { getAdaptiveAssessmentQuestionRange, getAdaptiveAssessmentQuestionMode } from "../adaptive/assessment/adaptiveAssessmentQuestionConfig.js";
import { validateAssessmentPayload } from "../adaptive/assessment/adaptiveAssessmentValidator.js";
import { isAdaptiveAssessmentVerificationEnabled } from "../adaptive/assessment/adaptiveAssessmentVerificationConfig.js";
import { isAdaptiveIntelligenceEnabled } from "../services/adaptiveIntelligenceConfig.js";

function payload(explanation = "Because the numerator tells us how many parts are selected.") {
  return {
    title: "Fractions",
    instructions: "Choose one answer.",
    questions: Array.from({ length: 3 }, (_, index) => ({
      id: `q${index + 1}`,
      prompt: `What does the numerator show in a fraction?`,
      options: [
        { id: "A", text: "Selected parts" },
        { id: "B", text: "Total equal parts" },
        { id: "C", text: "The denominator" },
        { id: "D", text: "The whole number" }
      ],
      correctOptionId: "A",
      explanation
    }))
  };
}

test("central config defaults AI Practice to exactly three questions", () => {
  assert.equal(getAdaptiveAssessmentQuestionMode(), "MIN");
  assert.deepEqual(getAdaptiveAssessmentQuestionRange(), { min: 3, max: 3 });
});

test("central config exposes the agreed explanation limits", () => {
  assert.equal(configProp.adaptiveAssessment.explanationMaxSentences, 2);
  assert.equal(configProp.adaptiveAssessment.explanationMaxCharacters, 300);
  assert.equal(validateAssessmentPayload(payload()).questions.length, 3);
});

test("validator rejects explanations longer than 300 characters", () => {
  assert.throws(
    () => validateAssessmentPayload(payload("x".repeat(301))),
    /explanation exceeds 300 characters/i
  );
});

test("validator rejects explanations with more than two sentences", () => {
  assert.throws(
    () => validateAssessmentPayload(payload("First sentence. Second sentence. Third sentence.")),
    /no more than 2 sentences/i
  );
});

test("feature switches are read from configProp, not .env", () => {
  assert.equal(isAdaptiveAssessmentVerificationEnabled(), false);
  assert.equal(isAdaptiveIntelligenceEnabled(), true);
  assert.equal(configProp.adaptiveSession.testSidEnabled, true);
});
