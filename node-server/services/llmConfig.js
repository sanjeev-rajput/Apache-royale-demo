/**
 * Single source of truth for runtime LLM provider configuration.
 *
 * APP_ENV remains the legacy authoritative selector when explicitly set:
 * LOCAL -> Ollama, LIVE -> OpenRouter. When APP_ENV is absent, AI_PROVIDER
 * supports the current .env convention (ollama | openrouter).
 */
export function resolveLlmConfig(env = process.env) {
  const appEnv = String(env.APP_ENV || "").trim().toUpperCase();
  const requestedProvider = String(env.AI_PROVIDER || "").trim().toLowerCase();
  let provider = "disabled";
  let source = "none";
  let configurationError = null;
  let configurationWarning = null;

  if (appEnv) {
    source = "APP_ENV";
    if (appEnv === "LOCAL") provider = "ollama";
    else if (appEnv === "LIVE") provider = "openrouter";
    else configurationError = `Invalid APP_ENV: "${appEnv}". Use LOCAL or LIVE.`;
    if (requestedProvider && provider !== "disabled") {
      const expected = provider === "ollama" ? "ollama" : "openrouter";
      if (requestedProvider !== expected) {
        // Keep the established APP_ENV precedence but make the conflict visible.
        configurationWarning = `APP_ENV selects ${expected}, but AI_PROVIDER is ${requestedProvider}; APP_ENV takes precedence.`;
      }
    }
  } else if (requestedProvider === "ollama" || requestedProvider === "openrouter") {
    provider = requestedProvider;
    source = "AI_PROVIDER";
  } else if (requestedProvider) {
    configurationError = `Invalid AI_PROVIDER: "${requestedProvider}". Use ollama or openrouter.`;
  } else {
    configurationError = "LLM provider is not configured. Set APP_ENV=LOCAL/LIVE or AI_PROVIDER=ollama/openrouter.";
  }

  if (provider === "ollama" && String(env.OLLAMA_ENABLED ?? "true").trim().toLowerCase() === "false") {
    provider = "disabled";
    configurationError = "Ollama is selected but OLLAMA_ENABLED=false.";
  }

  const timeoutValue = Number(env.AI_TIMEOUT_MS || 60000);
  const timeoutMs = Number.isFinite(timeoutValue) && timeoutValue > 0 ? timeoutValue : 60000;

  return Object.freeze({
    provider,
    source,
    appEnv,
    model: provider === "ollama" ? (env.OLLAMA_MODEL || "qwen3.5:4b") : provider === "openrouter" ? "auto-free" : null,
    url: provider === "ollama"
      ? (env.OLLAMA_URL || "http://localhost:11434/api/chat")
      : provider === "openrouter"
        ? (env.OPENROUTER_API_URL || "https://openrouter.ai/api/v1/chat/completions")
        : null,
    apiKey: provider === "openrouter" ? (env.OPENROUTER_API_KEY || "") : "",
    timeoutMs,
    configurationError,
    configurationWarning
  });
}

export function isOpenRouterEnabled(env = process.env) {
  return resolveLlmConfig(env).provider === "openrouter";
}
