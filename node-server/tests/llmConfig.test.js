import test from "node:test";
import assert from "node:assert/strict";
import { resolveLlmConfig } from "../services/llmConfig.js";

test("legacy APP_ENV=LOCAL takes precedence and selects Ollama", () => {
  const result = resolveLlmConfig({ APP_ENV: "LOCAL", OLLAMA_MODEL: "local-model" });
  assert.equal(result.provider, "ollama");
  assert.equal(result.model, "local-model");
});

test("current AI_PROVIDER=ollama convention works without APP_ENV", () => {
  const result = resolveLlmConfig({ AI_PROVIDER: "ollama", OLLAMA_ENABLED: "true", OLLAMA_MODEL: "lfm3:latest" });
  assert.equal(result.provider, "ollama");
  assert.equal(result.model, "lfm3:latest");
});

test("OLLAMA_ENABLED=false disables selected Ollama", () => {
  const result = resolveLlmConfig({ AI_PROVIDER: "ollama", OLLAMA_ENABLED: "false" });
  assert.equal(result.provider, "disabled");
});

test("AI_PROVIDER=openrouter works without APP_ENV", () => {
  const result = resolveLlmConfig({ AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "test" });
  assert.equal(result.provider, "openrouter");
});

test("APP_ENV remains authoritative if it conflicts with AI_PROVIDER", () => {
  const result = resolveLlmConfig({ APP_ENV: "LIVE", AI_PROVIDER: "ollama", OPENROUTER_API_KEY: "test" });
  assert.equal(result.provider, "openrouter");
  assert.match(result.configurationWarning, /APP_ENV takes precedence/);
});
