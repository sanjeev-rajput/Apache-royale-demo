import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const providerUrl = new URL("../services/llmProvider.js", import.meta.url).href;

function runProviderScript(scriptBody, envOverrides = {}) {
  const env = { ...process.env, AI_PROVIDER: "ollama", OLLAMA_ENABLED: "true", OLLAMA_MODEL: "test-model", ...envOverrides };
  delete env.APP_ENV;
  const script = `${scriptBody}\n`;
  return spawnSync(process.execPath, ["--input-type=module", "-e", script], { env, encoding: "utf8" });
}

test("text generation is recorded in central lifecycle metrics", () => {
  const result = runProviderScript(`
    globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ model: "test-model", message: { content: "hello" }, done_reason: "stop", eval_count: 3 }) });
    const m = await import(${JSON.stringify(providerUrl)});
    const text = await m.generateText({ messages: [{ role: "user", content: "hi" }], feature: "test_feature" });
    const status = m.getLlmRuntimeStatus();
    process.stdout.write(JSON.stringify({ text, status: status.requests }));
  `);
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout.trim().split("\n").at(-1));
  assert.equal(output.text, "hello");
  assert.equal(output.status.totals.started, 1);
  assert.equal(output.status.totals.succeeded, 1);
  assert.equal(output.status.totals.byProvider.ollama.succeeded, 1);
});

test("invalid structured JSON is recorded as a failed lifecycle request", () => {
  const result = runProviderScript(`
    globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ model: "test-model", message: { content: "{not-json" }, done_reason: "stop" }) });
    const m = await import(${JSON.stringify(providerUrl)});
    let requestId = null;
    try { await m.generateStructuredResponse({ systemPrompt: "test", userPayload: {} }); }
    catch (error) { requestId = error.requestId; }
    const status = m.getLlmRuntimeStatus();
    process.stdout.write(JSON.stringify({ requestId, status: status.requests }));
  `);
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout.trim().split("\n").at(-1));
  assert.ok(output.requestId);
  assert.equal(output.status.totals.failed, 1);
  assert.equal(output.status.totals.succeeded, 0);
});
