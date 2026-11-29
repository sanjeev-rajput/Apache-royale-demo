import test from "node:test";
import assert from "node:assert/strict";
import { runLlmRequest, getLlmRequestStatus, resetLlmRequestStatusForTests } from "../services/llmRequestManager.js";

test("tracks successful request lifecycle and latency", async () => {
  resetLlmRequestStatusForTests();
  const result = await runLlmRequest({ operation: "text_generation", provider: "ollama", model: "test", feature: "test_feature" }, async ({ requestId }) => ({ requestId, value: "ok" }));
  assert.equal(result.value, "ok");
  const status = getLlmRequestStatus();
  assert.equal(status.inFlight, 0);
  assert.equal(status.totals.started, 1);
  assert.equal(status.totals.succeeded, 1);
  assert.equal(status.totals.failed, 0);
  assert.equal(status.totals.byProvider.ollama.succeeded, 1);
  assert.equal(status.totals.byFeature.test_feature.succeeded, 1);
  assert.equal(status.recent[0].outcome, "succeeded");
  assert.equal(status.recent[0].feature, "test_feature");
});

test("tracks failures and attaches request identity without exposing prompt data", async () => {
  resetLlmRequestStatusForTests();
  const error = new Error("provider unavailable");
  await assert.rejects(runLlmRequest({ operation: "structured_generation", provider: "openrouter", feature: "test_feature" }, async () => { throw error; }), /provider unavailable/);
  assert.ok(error.requestId);
  assert.equal(error.provider, "openrouter");
  const status = getLlmRequestStatus();
  assert.equal(status.totals.failed, 1);
  assert.equal(status.totals.succeeded, 0);
});

test("propagates caller cancellation to the provider operation", async () => {
  resetLlmRequestStatusForTests();
  const controller = new AbortController();
  const pending = runLlmRequest({ provider: "ollama", signal: controller.signal }, async ({ signal }) => {
    assert.equal(signal.aborted, false);
    controller.abort();
    await new Promise(resolve => setImmediate(resolve));
    if (signal.aborted) {
      const error = new Error("cancelled");
      error.name = "AbortError";
      throw error;
    }
  });
  await assert.rejects(pending, /cancelled/);
  assert.equal(getLlmRequestStatus().totals.failed, 1);
});
