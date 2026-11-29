import { generateAssessment } from "./adaptiveAssessmentGenerator.js";
import { validateAssessmentPayload } from "./adaptiveAssessmentValidator.js";
import { verifyAdaptiveAssessment } from "./adaptiveAssessmentVerifier.js";
import { decideAssessment } from "./adaptiveAssessmentDecision.js";
import { getAdaptiveAssessmentQuestionRange } from "./adaptiveAssessmentQuestionConfig.js";
import { configProp } from "../../services/configProp.js";

function createError(message, statusCode, code, cause) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  if (cause) error.cause = cause;
  return error;
}

/**
 * Generate, structurally validate, and (when enabled) semantically verify an
 * assessment before it can be turned into a learner attempt.
 * Dependencies are injectable so the orchestration can be tested without LLM calls.
 */
export async function prepareAdaptiveAssessment(context, {
  generate = generateAssessment,
  verify = verifyAdaptiveAssessment,
  verificationEnabled = false
} = {}) {
  const questionRange = getAdaptiveAssessmentQuestionRange();
  let retryHint = "";
  let lastStructuralFailure = null;

  for (let attemptNumber = 1; attemptNumber <= configProp.adaptiveAssessment.maxGenerationAttempts; attemptNumber++) {
    let assessment;
    try {
      const generated = await generate({ ...context, assessmentRetryHint: retryHint });
      assessment = validateAssessmentPayload(generated);
    } catch (error) {
      lastStructuralFailure = error;
      retryHint = `Correct the structural validation error: ${error.message}. Start again and return exactly ${questionRange.min} complete questions, each with four non-empty options. Each explanation must be 1-2 sentences and at most ${configProp.adaptiveAssessment.explanationMaxCharacters} characters. Keep the JSON compact and do not repeat wording.`;
      if (attemptNumber === configProp.adaptiveAssessment.maxGenerationAttempts) {
        throw createError(
          "AI assessment questions could not be generated in the required question format. Please try again or use the Question Bank.",
          502,
          "ADAPTIVE_ASSESSMENT_GENERATION_FAILED",
          lastStructuralFailure
        );
      }
      continue;
    }

    if (!verificationEnabled) return assessment;

    let verification;
    try {
      // One batched verifier request covers every generated question.
      verification = await verify(assessment, context);
    } catch (error) {
      // A verifier/provider failure is not evidence that the questions are bad.
      // Fail closed: never create or deliver an unverified attempt when verification is enabled.
      throw createError(
        "The assessment quality check is temporarily unavailable. Please try again or use the Question Bank.",
        503,
        "ADAPTIVE_ASSESSMENT_VERIFICATION_UNAVAILABLE",
        error
      );
    }

    const decision = decideAssessment(verification, attemptNumber);
    if (decision.action === "accept") return assessment;
    if (decision.action === "regenerate") {
      retryHint = decision.retryHint;
      continue;
    }

    throw createError(
      "The generated assessment did not pass the quality check. Please try again or use the Question Bank.",
      502,
      "ADAPTIVE_ASSESSMENT_QUALITY_FAILED"
    );
  }

  throw createError(
    "AI assessment generation did not complete. Please try again or use the Question Bank.",
    502,
    "ADAPTIVE_ASSESSMENT_GENERATION_FAILED"
  );
}
