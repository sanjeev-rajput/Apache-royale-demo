import { getAdaptiveAssessmentQuestionRange } from '../../adaptive/assessment/adaptiveAssessmentQuestionConfig.js';

/**
 * Select unseen publisher questions using the same authoritative count as AI Practice.
 * A stale frontend/internal caller cannot request more than the configured count.
 */
export function selectUnseenQuestionBankQuestions(
  questions,
  seenIds = [],
  requestedCount = getAdaptiveAssessmentQuestionRange().min
) {
  const seen = new Set(Array.isArray(seenIds) ? seenIds : []);
  const configuredCount = getAdaptiveAssessmentQuestionRange().min;
  const parsedRequestedCount = Number(requestedCount);
  const count = Math.max(
    1,
    Math.min(configuredCount, Number.isFinite(parsedRequestedCount) && parsedRequestedCount > 0
      ? Math.floor(parsedRequestedCount)
      : configuredCount)
  );

  return (Array.isArray(questions) ? questions : [])
    .filter(question => question && !seen.has(question.id))
    .slice(0, count);
}
