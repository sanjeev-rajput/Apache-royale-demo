import { randomUUID } from "node:crypto";
import { configProp } from "./configProp.js";
import { getLearningCatalogueResources, getLearningVideos } from "./learningResourceService.js";
import { sessions, pruneSessions, requireSession, serviceError, SESSION_TTL_MS } from "./adaptiveSessionRegistry.js";
import { generateExplanation } from "./adaptiveExplanationService.js";
import { publicSession, recommendationsFor } from "./adaptiveActionService.js";
export { normalizeAdaptiveAssessmentResult, attachAssessmentQuestionDetails } from "./adaptiveActionService.js";
export { selectUnseenQuestionBankQuestions } from "./questionBank/questionBankSelection.js";


function learningResourceRequest(session) {
  const parts = ["I want to learn", session.topic];
  if (session.grade) parts.push(`for ${session.grade}`);
  // The shared deterministic parser recognizes a trailing subject token;
  // "in English" leaves a dangling "for" and suppresses matching activities.
  if (session.subject) parts.push(session.subject);
  return parts.join(" ");
}


function normalizeTopic(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function extractSessionInput(input = {}) {
  const prompt = String(input.prompt || input.learningPrompt || "").trim();
  let grade = String(input.grade || "").trim();
  let subject = String(input.subject || "").trim();
  let topic = String(input.topic || "").trim();

  if (!grade && prompt) {
    const gradeMatch = prompt.match(/\b(?:class|grade)\s*[-:]?\s*(\d{1,2})\b/i);
    if (gradeMatch) grade = `Class ${gradeMatch[1]}`;
  }

  if (!subject && prompt) {
    const subjectMatch = prompt.match(/\b(?:subject\s*[:=]\s*|in\s+)(English|Mathematics|Maths?|Science|EVS|Environmental Studies|Social Science|Computer Science|Hindi)\b/i);
    if (subjectMatch) subject = subjectMatch[1];
  }

  if (!topic && prompt) {
    topic = prompt
      .replace(/^\s*(?:hi[,! ]*)?(?:i am a student[, ]*)?(?:and\s+)?/i, "")
      .replace(/^\s*(?:i\s+)?(?:would\s+like|want|wants|wish|need)\s+to\s+learn\s+/i, "")
      .replace(/^\s*(?:please\s+)?teach\s+me\s+(?:about\s+)?/i, "")
      .replace(/^\s*(?:explain|learn)\s+/i, "")
      .replace(/\b(?:for|in)\s+(?:class|grade)\s*\d{1,2}\b.*$/i, "")
      .replace(/\b(?:class|grade)\s*\d{1,2}\b.*$/i, "")
      .replace(/\b(?:in\s+)?(?:English|Mathematics|Maths?|Science|EVS|Environmental Studies|Social Science|Computer Science|Hindi)\b\s*$/i, "")
      .replace(/[?.!,;:]+$/g, "")
      .trim();
  }

  return { topic, grade, subject, language: String(input.language || "English").trim() };
}

function saveTopicSnapshot(session) {
  const version = String(session.topicVersion);
  session.topicHistory ||= {};
  session.topicHistory[version] = {
    topic: session.topic,
    grade: session.grade,
    subject: session.subject,
    language: session.language,
    content: {
      explanation: "",
      activities: [...(session.content.activities || [])],
      videos: [...(session.content.videos || [])],
      availability: { ...(session.content.availability || {}) }
    },
    explanationStatus: "pending",
    explanation: ""
  };

  const versions = Object.keys(session.topicHistory).map(Number).sort((a, b) => a - b);
  while (versions.length > 20) {
    delete session.topicHistory[String(versions.shift())];
  }
}

export async function createAdaptiveSession(input = {}) {
  pruneSessions();
  const normalizedInput = extractSessionInput(input);
  const topic = normalizeTopic(normalizedInput.topic);
  const grade = normalizedInput.grade;
  const subject = normalizedInput.subject;
  const language = normalizedInput.language;
  if (!topic || topic.length > 160) throw serviceError("Enter a topic of 1 to 160 characters.");

  // Optional caller-supplied SID is a local testing aid, disabled by default.
  const suppliedTestSessionId = String(input.testSessionId || "").trim();
  let sessionId = randomUUID();
  if (suppliedTestSessionId) {
    if (configProp.adaptiveSession.testSidEnabled !== true) {
      throw serviceError("Manual session IDs are disabled. Remove the test SID or enable the local testing flag.", 403, "SESSION_TEST_SID_DISABLED");
    }
    if (sessions.has(suppliedTestSessionId)) {
      throw serviceError("This session ID is already active. Please start a new session or clear the test SID.", 409, "SESSION_ID_ALREADY_ACTIVE");
    }
    sessionId = suppliedTestSessionId;
  }
  const heartbeatToken = randomUUID();
  const now = Date.now();
  const session = {
    sessionId, topic, grade, subject, language, heartbeatToken,
    lastHeartbeatAt: now, status: "active", createdAt: new Date(now).toISOString(), expiresAt: now + SESSION_TTL_MS,
    content: { explanation: "", activities: [], videos: [], availability: {} },
    explanationStatus: "pending",
    topicVersion: 1,
    topicHistory: {},
    activityOffset: 0,
    videoOffset: 0,
    completedActions: [], assessmentCount: 0, latestResult: null,
    assessmentHistory: [],
    seenQuestionIds: {}, activeAttempt: null
  };
  sessions.set(session.sessionId, session);

  const request = learningResourceRequest(session);
  const [catalogue, videos] = await Promise.allSettled([
    Promise.resolve().then(() => getLearningCatalogueResources(request)),
    getLearningVideos(request)
  ]);

  if (catalogue.status === "fulfilled") {
    session.content.activities = catalogue.value.results || [];
    session.content.availability.catalogue = catalogue.value.availability?.catalogue === true;
  }
  if (videos.status === "fulfilled") {
    session.content.videos = videos.value.videos || [];
    session.content.availability.youtube = videos.value.availability?.youtube === true;
  }

  session.content.explanationAvailable = false;
  session.explanationStatus = "pending";
  saveTopicSnapshot(session);

  return {
    session: publicSession(session),
    heartbeatToken,
    content: {
      ...session.content,
      explanationStatus: session.explanationStatus,
      topicVersion: session.topicVersion,
      activities: session.content.activities.slice(0, 10)
    },
    recommendations: recommendationsFor(session),
    message: ""
  };
}

/**
 * Generate the current topic explanation independently from resource retrieval.
 * The topic version prevents a slow response for an older topic overwriting a newer one.
 */
export async function generateAdaptiveSessionExplanation(sessionId, expectedTopicVersion) {
  const session = requireSession(sessionId);
  const version = Number(expectedTopicVersion);
  if (!Number.isInteger(version)) {
    throw serviceError("A valid learning topic version is required.", 400, "INVALID_TOPIC_VERSION");
  }

  const topicRecord = session.topicHistory?.[String(version)];
  if (!topicRecord) {
    throw serviceError("This topic's explanation is no longer available. Please select the topic again.", 409, "TOPIC_HISTORY_EXPIRED");
  }

  if (topicRecord.explanationStatus === "ready" && topicRecord.explanation) {
    return {
      available: true, stale: false, cached: true,
      topic: topicRecord.topic, topicVersion: version,
      explanation: topicRecord.explanation
    };
  }

  try {
    const topicSnapshot = {
      ...session,
      topic: topicRecord.topic,
      grade: topicRecord.grade,
      subject: topicRecord.subject,
      language: topicRecord.language,
      content: topicRecord.content
    };
    const explanation = await generateExplanation(topicSnapshot);
    const current = sessions.get(session.sessionId);
    const savedRecord = current?.topicHistory?.[String(version)];
    if (!current || !savedRecord) {
      return { available: false, stale: true, topic: topicRecord.topic, topicVersion: version };
    }

    savedRecord.explanation = explanation;
    savedRecord.explanationStatus = "ready";
    return {
      available: true, stale: false, cached: false,
      topic: savedRecord.topic, topicVersion: version, explanation
    };
  } catch (error) {
    const current = sessions.get(session.sessionId);
    const savedRecord = current?.topicHistory?.[String(version)];
    if (savedRecord) savedRecord.explanationStatus = "unavailable";
    console.warn("[Adaptive Learning] Topic explanation unavailable:", error.message);
    throw error;
  }
}

export { performAdaptiveAction } from "./adaptiveActionService.js";

export { acknowledgeAdaptiveSessionHeartbeat, endAdaptiveSession, resetAdaptiveSessionsForTests } from "./adaptiveSessionRegistry.js";

