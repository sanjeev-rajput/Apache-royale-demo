/** OpenRouter transport adapter. Discovery, budget and circuit state remain centralized. */
import { requestOpenRouterChatCompletion } from "../openRouterRequestManager.js";
import {
  getSelectedFreeModel,
  markFreeModelUnavailable,
  isCapabilityCompatibilityError
} from "../openRouterModelManager.js";

export async function requestOpenRouterGeneration({
  messages,
  temperature,
  maxTokens,
  json = false,
  timeoutMs,
  signal,
  callerSignal,
  fetchImpl
} = {}) {
  const selected = await getSelectedFreeModel({ requireJson: json });
  try {
    const result = await requestOpenRouterChatCompletion({
      body: {
        model: selected.id,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" } } : {})
      },
      timeoutMs,
      signal,
      callerSignal,
      fetchImpl,
      title: "Royale-K12-Tutor"
    });
    return { content: result.content, ...result, provider: "openrouter" };
  } catch (error) {
    if (Number(error?.status) === 404) {
      markFreeModelUnavailable(selected.id, "HTTP 404", { global: true });
    } else if (isCapabilityCompatibilityError(error, json ? "json" : "text")) {
      markFreeModelUnavailable(selected.id, `HTTP 422 capability incompatibility (${json ? "json" : "text"})`, { capability: json ? "json" : "text" });
    }
    throw error;
  }
}

export async function requestOpenRouterVision({
  prompt,
  imageUrl,
  timeoutMs,
  signal,
  callerSignal,
  fetchImpl
} = {}) {
  const selected = await getSelectedFreeModel({ requireImage: true });
  try {
    const result = await requestOpenRouterChatCompletion({
      body: {
        model: selected.id,
        messages: [{ role: "user", content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: imageUrl } }
        ] }]
      },
      timeoutMs,
      signal,
      callerSignal,
      fetchImpl,
      title: "Royale-ImageVision"
    });
    return { ...result, provider: "openrouter" };
  } catch (error) {
    if (Number(error?.status) === 404) {
      markFreeModelUnavailable(selected.id, "Vision HTTP 404", { global: true });
    } else if (isCapabilityCompatibilityError(error, "image")) {
      markFreeModelUnavailable(selected.id, "Vision HTTP 422 image capability incompatibility", { capability: "image" });
    }
    throw error;
  }
}
