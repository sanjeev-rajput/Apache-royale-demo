import test from "node:test";
import assert from "node:assert/strict";
import { getAdaptiveAssessmentQuestionRange, getAdaptiveAssessmentQuestionMode } from "../adaptive/assessment/adaptiveAssessmentQuestionConfig.js";

test("central configProp controls the question mode", () => {
  assert.equal(getAdaptiveAssessmentQuestionMode(), "MIN");
  assert.deepEqual(getAdaptiveAssessmentQuestionRange(), { min: 3, max: 3 });
});
