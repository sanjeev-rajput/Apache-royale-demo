/** Ollama transport adapter. Provider-neutral policy stays in llmProvider.js. */
export async function requestOllamaChatCompletion({
  url,
  model,
  messages,
  temperature,
  maxTokens,
  json = false,
  jsonSchema,
  signal,
  fetchImpl = globalThis.fetch
} = {}) {
  if (typeof fetchImpl !== "function") {
    const error = new Error("Fetch is unavailable for Ollama.");
    error.failureType = "configuration";
    error.retryable = false;
    throw error;
  }

  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      think: false,
      ...(json ? { format: jsonSchema || "json" } : {}),
      options: { temperature, num_predict: maxTokens }
    }),
    signal
  });

  const raw = await response.text();
  if (!response.ok) {
    const error = new Error(`Ollama request failed (${response.status}): ${raw.slice(0, 1200)}`);
    error.provider = "ollama";
    error.status = response.status;
    error.failureType = response.status === 429 ? "rate_limit" : response.status >= 500 ? "provider_error" : "request_rejected";
    error.retryable = false;
    throw error;
  }

  let data;
  try { data = JSON.parse(raw); }
  catch (cause) {
    const error = new Error("Ollama returned an invalid JSON response envelope.");
    error.provider = "ollama";
    error.failureType = "invalid_response";
    error.cause = cause;
    throw error;
  }

  const content = data.message?.content;
  const metadata = {
    provider: "ollama",
    modelId: data.model || model,
    finishReason: data.done_reason || null,
    promptTokens: data.prompt_eval_count ?? null,
    completionTokens: data.eval_count ?? null,
    totalDuration: data.total_duration ?? null
  };
  if (typeof content !== "string" || !content.trim()) {
    const error = new Error("Ollama returned empty message content.");
    Object.assign(error, metadata, { failureType: "empty_content", rawContent: content ?? "" });
    throw error;
  }
  if (json && ["length", "max_tokens"].includes(String(data.done_reason || "").toLowerCase())) {
    const error = new Error(`Ollama output may be truncated (done_reason=${data.done_reason}).`);
    Object.assign(error, metadata, { failureType: "output_truncated", maxTokens, rawContent: content });
    throw error;
  }
  return { content: content.trim(), ...metadata };
}
