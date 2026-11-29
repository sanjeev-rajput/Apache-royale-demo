import { questionBankAttemptManager } from "./questionBank/questionBankAttemptManager.js";
import { adaptiveAssessmentAttemptManager } from "../adaptive/assessment/adaptiveAssessmentAttemptManager.js";

export const SESSION_TTL_MS = 11 * 60 * 1000;
export const sessions = new Map();

export function serviceError(message, statusCode = 400, code = "ADAPTIVE_REQUEST_INVALID") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function deleteSessionAttemptData(session) {
  if (!session) return;
  const attempts = [];
  if (session.activeAttempt?.attemptId) attempts.push(session.activeAttempt);
  for (const item of session.assessmentHistory || []) {
    if (item?.attemptId) attempts.push(item);
  }
  for (const attempt of attempts) {
    if (attempt.source === "question_bank") questionBankAttemptManager.delete(attempt.attemptId);
    else adaptiveAssessmentAttemptManager.delete(attempt.attemptId);
  }
}

export function pruneSessions() {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) {
      sessions.delete(id);
      deleteSessionAttemptData(session);
      console.info(`[Adaptive Learning] Expired inactive session: ${id}`);
    }
  }
}

export function requireSession(sessionId) {
  pruneSessions();
  const session = sessions.get(String(sessionId || ""));
  if (!session) throw serviceError("This learning session has expired. Start a new session.", 404, "SESSION_NOT_FOUND");
  return session;
}


export function acknowledgeAdaptiveSessionHeartbeat(sessionId, token) {
  const session = sessions.get(String(sessionId || ""));
  if (!session || session.expiresAt <= Date.now()) {
    if (session) sessions.delete(session.sessionId);
    throw serviceError("This learning session has expired. Start a new session.", 404, "SESSION_NOT_FOUND");
  }
  const supplied = String(token || "");
  if (!supplied || supplied !== session.heartbeatToken) {
    throw serviceError("The session heartbeat could not be validated.", 403, "SESSION_HEARTBEAT_INVALID");
  }
  const now = Date.now();
  session.lastHeartbeatAt = now;
  session.expiresAt = now + SESSION_TTL_MS;
  return { acknowledged: true, expiresAt: new Date(session.expiresAt).toISOString() };
}

export function endAdaptiveSession(sessionId) {
  const id = String(sessionId || "");
  const session = sessions.get(id);
  const existed = sessions.delete(id);
  if (existed) deleteSessionAttemptData(session);
  return { ended: existed };
}

export function resetAdaptiveSessionsForTests() {
  for (const session of sessions.values()) deleteSessionAttemptData(session);
  sessions.clear();
}


// Periodic cleanup removes abandoned sessions even when no other API requests arrive.
const sessionCleanupTimer = setInterval(pruneSessions, 60 * 1000);
sessionCleanupTimer.unref?.();
