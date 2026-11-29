import { configProp } from "../../services/configProp.js";

const MIN_QUESTIONS = 3;
const MAX_QUESTIONS = 5;

/**
 * AI Practice question-count mode, configured centrally in services/configProp.js.
 * MIN produces exactly 3 questions; MAX produces exactly 5 questions.
 */
export function getAdaptiveAssessmentQuestionRange() {
  const mode = String(configProp.adaptiveAssessment.questionMode || "MIN")
    .trim()
    .toUpperCase();
  const count = mode === "MAX" ? MAX_QUESTIONS : MIN_QUESTIONS;
  return { min: count, max: count };
}

export function getAdaptiveAssessmentQuestionMode() {
  return String(configProp.adaptiveAssessment.questionMode || "MIN")
    .trim()
    .toUpperCase() === "MAX" ? "MAX" : "MIN";
}
