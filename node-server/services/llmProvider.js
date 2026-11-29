import { resolveLlmConfig } from "./llmConfig.js";
import { runLlmRequest, getLlmRequestStatus } from "./llmRequestManager.js";
import { requestOllamaChatCompletion } from "./providers/ollamaProvider.js";
import { requestOpenRouterGeneration, requestOpenRouterVision } from "./providers/openRouterProvider.js";
import { getOpenRouterRequestStatus } from "./openRouterRequestManager.js";
import { getFreeModelSelectionStatus } from "./openRouterModelManager.js";

// Resolve provider/model configuration once. Feature services never select models.
const config = resolveLlmConfig();
if (config.provider === "openrouter" && !config.apiKey) {
  console.warn("OpenRouter is selected, but OPENROUTER_API_KEY is not configured.");
}
if (config.configurationWarning) console.warn(`[LLM] ${config.configurationWarning}`);
if (config.provider === "disabled") {
  console.error(`[LLM] ${config.configurationError} AI features are disabled; non-LLM services remain available.`);
}
console.log(`[LLM] provider=${config.provider}; model=${config.model || "none"}; source=${config.source}`);

function parseJson(content) {
  const cleaned = String(content || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

function assertProviderAvailable() {
  if (config.provider === "disabled") {
    const error = new Error(config.configurationError || "The LLM provider is not configured.");
    error.name = "LlmProviderUnavailableError";
    error.code = "LLM_PROVIDER_MISCONFIGURED";
    error.failureType = "configuration";
    error.retryable = false;
    throw error;
  }
  if (config.provider === "openrouter" && !config.apiKey) {
    const error = new Error("OPENROUTER_API_KEY is not configured.");
    error.name = "LlmProviderUnavailableError";
    error.code = "LLM_PROVIDER_NOT_CONFIGURED";
    error.provider = "openrouter";
    error.failureType = "configuration";
    error.retryable = false;
    throw error;
  }
}

async function executeGeneration({ messages, temperature, maxTokens, timeoutMs, json, jsonSchema, signal, feature, operation, requestId, parseStructured = false }) {
  assertProviderAvailable();
  return runLlmRequest({
    operation,
    provider: config.provider,
    model: config.model,
    feature,
    timeoutMs,
    signal,
    requestId
  }, async lifecycle => {
    const request = {
      messages,
      temperature,
      maxTokens,
      timeoutMs,
      json,
      jsonSchema,
      signal: lifecycle.signal,
      callerSignal: lifecycle.callerSignal
    };
    const result = config.provider === "openrouter"
      ? await requestOpenRouterGeneration(request)
      : await requestOllamaChatCompletion({ url: config.url, model: config.model, ...request });
    if (!parseStructured) return result;
    try { return { ...result, parsed: parseJson(result.content) }; }
    catch (cause) {
      const error = new Error(`The ${config.provider} model returned invalid JSON: ${result.content.slice(0, 500)}`);
      error.modelId = result.modelId || config.model;
      error.provider = config.provider;
      error.failureType = "invalid_json";
      error.rawContent = result.content;
      error.cause = cause;
      throw error;
    }
  });
}

export function getLlmConfig() {
  return { provider: config.provider, model: config.model };
}

export function getLlmRuntimeStatus() {
  const openRouterStatus = config.provider === "openrouter" ? getOpenRouterRequestStatus() : null;
  const modelSelection = config.provider === "openrouter" ? getFreeModelSelectionStatus() : null;
  return {
    provider: config.provider,
    model: config.provider === "openrouter" ? (modelSelection.selectedTextModel || modelSelection.selectedJsonModel || "auto-free") : config.model,
    modelSelection,
    available: config.provider !== "disabled" && !(config.provider === "openrouter" && (!config.apiKey || openRouterStatus.circuit.state === "open" || openRouterStatus.remaining <= 0)),
    configurationError: config.configurationError || (config.provider === "openrouter" && !config.apiKey ? "OPENROUTER_API_KEY is not configured." : null),
    configurationWarning: config.configurationWarning,
    requests: getLlmRequestStatus(),
    ...(openRouterStatus ? { openRouter: openRouterStatus } : {})
  };
}

export async function generateText({
  messages,
  temperature = 0.4,
  maxTokens = 500,
  timeoutMs = config.timeoutMs,
  model,
  feature = "unspecified",
  signal,
  requestId
}) {
  const result = await executeGeneration({
    messages,
    temperature,
    maxTokens,
    timeoutMs,
    json: false,
    feature,
    signal,
    requestId,
    operation: "text_generation"
  });
  return result.content;
}

export async function generateStructuredResponse({
  systemPrompt,
  userPayload,
  temperature = 0,
  maxTokens = 450,
  timeoutMs = config.timeoutMs,
  model,
  jsonSchema,
  feature = "unspecified",
  signal,
  requestId
}) {
  const messages = [
    { role: "system", content: `${systemPrompt}\nReturn one valid JSON object only. Do not include Markdown fences or commentary.` },
    { role: "user", content: typeof userPayload === "string" ? userPayload : JSON.stringify(userPayload) }
  ];
  const result = await executeGeneration({
    messages,
    temperature,
    maxTokens,
    timeoutMs,
    json: true,
    jsonSchema,
    feature,
    signal,
    requestId,
    operation: "structured_generation",
    parseStructured: true
  });
  return result.parsed;
}

/** Vision is a first-class provider operation but remains OpenRouter-only, as before. */
export async function generateVisionResponse({ prompt, imageUrl, timeoutMs = config.timeoutMs, signal, feature = "vision", requestId }) {
  assertProviderAvailable();
  if (config.provider !== "openrouter") {
    const error = new Error("Image analysis is unavailable in the current local model configuration.");
    error.code = "LLM_VISION_UNAVAILABLE";
    error.provider = config.provider;
    error.failureType = "capability_unavailable";
    error.retryable = false;
    throw error;
  }
  return runLlmRequest({
    operation: "vision_generation",
    provider: config.provider,
    model: config.model,
    feature,
    timeoutMs,
    signal,
    requestId
  }, lifecycle => requestOpenRouterVision({ prompt, imageUrl, timeoutMs, signal: lifecycle.signal, callerSignal: lifecycle.callerSignal }));
}
