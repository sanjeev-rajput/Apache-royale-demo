import test from "node:test";
import assert from "node:assert/strict";

process.env.APP_ENV ||= "LOCAL";
process.env.LEARNING_CONFIG_DIR ||= "../src/config";

const facade = await import("../services/adaptiveLearningService.js");
const actionService = await import("../services/adaptiveActionService.js");

test("compatibility facade continues to expose the existing adaptive action API", () => {
  assert.equal(typeof facade.performAdaptiveAction, "function");
  assert.equal(typeof facade.createAdaptiveSession, "function");
  assert.equal(typeof facade.generateAdaptiveSessionExplanation, "function");
  assert.equal(typeof facade.acknowledgeAdaptiveSessionHeartbeat, "function");
  assert.equal(typeof facade.endAdaptiveSession, "function");
});

test("action orchestration is owned by the dedicated action service", () => {
  assert.equal(facade.performAdaptiveAction, actionService.performAdaptiveAction);
});

test("assessment result normalization remains available through the compatibility facade", () => {
  assert.equal(typeof facade.normalizeAdaptiveAssessmentResult, "function");
  assert.equal(typeof facade.attachAssessmentQuestionDetails, "function");
});
