import { randomUUID } from "node:crypto";

const activeRequests = new Map();
const recentRequests = [];
const MAX_RECENT_REQUESTS = 50;
const totals = {
  started: 0,
  succeeded: 0,
  failed: 0,
  totalDurationMs: 0,
  byProvider: Object.create(null),
  byOperation: Object.create(null),
  byFeature: Object.create(null)
};

function increment(bucket, key, field) {
  const current = bucket[key] || { started: 0, succeeded: 0, failed: 0 };
  current[field] += 1;
  bucket[key] = current;
}

function makeSignal(timeoutMs, callerSignal) {
  const timeout = Number(timeoutMs);
  const timeoutSignal = Number.isFinite(timeout) && timeout > 0 ? AbortSignal.timeout(timeout) : null;
  if (timeoutSignal && callerSignal) return AbortSignal.any([timeoutSignal, callerSignal]);
  return callerSignal || timeoutSignal || undefined;
}

/**
 * Runs one provider operation with consistent identity, timeout propagation,
 * in-flight tracking, latency metrics and safe error metadata. It deliberately
 * does not retry: retries are operation-specific and must never duplicate an
 * assessment or consume provider quota blindly.
 */
export async function runLlmRequest({
  operation = "generation",
  provider,
  model = null,
  feature = "unspecified",
  timeoutMs,
  signal: callerSignal,
  requestId: suppliedRequestId
} = {}, execute) {
  if (typeof execute !== "function") throw new TypeError("runLlmRequest requires an execute callback.");
  const requestId = String(suppliedRequestId || randomUUID());
  const startedAt = Date.now();
  const signal = makeSignal(timeoutMs, callerSignal);
  const metadata = { requestId, operation, provider: provider || "unknown", model: model || null, feature };

  totals.started += 1;
  increment(totals.byProvider, metadata.provider, "started");
  increment(totals.byOperation, operation, "started");
  increment(totals.byFeature, feature, "started");
  activeRequests.set(requestId, { ...metadata, startedAt });
  let outcome = "succeeded";
  let failureType = null;

  try {
    if (signal?.aborted) {
      const error = new Error("LLM request was cancelled before provider execution.");
      error.name = "AbortError";
      error.failureType = "cancelled";
      throw error;
    }
    const result = await execute({ signal, callerSignal, requestId, metadata });
    totals.succeeded += 1;
    increment(totals.byProvider, metadata.provider, "succeeded");
    increment(totals.byOperation, operation, "succeeded");
    increment(totals.byFeature, feature, "succeeded");
    return result;
  } catch (error) {
    outcome = "failed";
    failureType = callerSignal?.aborted ? "cancelled" : error?.failureType || (signal?.aborted ? "timeout" : "unknown");
    totals.failed += 1;
    increment(totals.byProvider, metadata.provider, "failed");
    increment(totals.byOperation, operation, "failed");
    increment(totals.byFeature, feature, "failed");
    if (error && typeof error === "object") {
      if (callerSignal?.aborted) error.failureType = "cancelled";
      if (!error.requestId) error.requestId = requestId;
      if (!error.provider) error.provider = metadata.provider;
      if (!error.modelId && metadata.model) error.modelId = metadata.model;
      if (!error.feature) error.feature = feature;
      if (!error.failureType && signal?.aborted) error.failureType = callerSignal?.aborted ? "cancelled" : "timeout";
    }
    throw error;
  } finally {
    const durationMs = Math.max(0, Date.now() - startedAt);
    totals.totalDurationMs += durationMs;
    activeRequests.delete(requestId);
    recentRequests.push({
      requestId,
      operation,
      provider: metadata.provider,
      model: metadata.model,
      feature,
      outcome,
      failureType,
      durationMs,
      completedAt: new Date().toISOString()
    });
    if (recentRequests.length > MAX_RECENT_REQUESTS) recentRequests.shift();
  }
}

export function getLlmRequestStatus() {
  const averageLatencyMs = totals.succeeded + totals.failed > 0
    ? Math.round(totals.totalDurationMs / (totals.succeeded + totals.failed))
    : 0;
  return {
    inFlight: activeRequests.size,
    active: [...activeRequests.values()].map(item => ({
      requestId: item.requestId,
      operation: item.operation,
      provider: item.provider,
      model: item.model,
      feature: item.feature,
      elapsedMs: Math.max(0, Date.now() - item.startedAt)
    })),
    totals: {
      started: totals.started,
      succeeded: totals.succeeded,
      failed: totals.failed,
      averageLatencyMs,
      byProvider: structuredClone(totals.byProvider),
      byOperation: structuredClone(totals.byOperation),
      byFeature: structuredClone(totals.byFeature)
    },
    recent: recentRequests.map(item => ({ ...item }))
  };
}

export function resetLlmRequestStatusForTests() {
  activeRequests.clear();
  recentRequests.length = 0;
  totals.started = 0;
  totals.succeeded = 0;
  totals.failed = 0;
  totals.totalDurationMs = 0;
  totals.byProvider = Object.create(null);
  totals.byOperation = Object.create(null);
  totals.byFeature = Object.create(null);
}
