import { isAdaptiveIntelligenceEnabled } from "./adaptiveIntelligenceConfig.js";
import { buildAdaptiveRecommendations, getAdaptiveLearningPolicy } from "./adaptiveLearningPolicy.js";
import { getAdaptiveAssessmentQuestionRange } from "../adaptive/assessment/adaptiveAssessmentQuestionConfig.js";
import { createAdaptiveAssessment, submitAdaptiveAssessment } from "../adaptive/assessment/adaptiveAssessmentService.js";
import { adaptiveAssessmentAttemptManager } from "../adaptive/assessment/adaptiveAssessmentAttemptManager.js";
import { reserveAdaptiveAttempt, isAdaptiveAttemptReservationCurrent, releaseAdaptiveAttemptReservation } from "../adaptive/assessment/adaptiveAttemptReservation.js";
import { listQuestionBankTopics, listNcertQuestionBankTopics, submitQuestionBankAssessment, submitNcertQuestionBankAssessment } from "./questionBank/questionBankAssessmentService.js";
import { questionBankRepository, ncertQuestionBankRepository, isNcertQuestionBankEnabled } from "./questionBank/questionBankRepository.js";
import { questionBankAttemptManager } from "./questionBank/questionBankAttemptManager.js";
import { selectUnseenQuestionBankQuestions } from "./questionBank/questionBankSelection.js";
import { sessions, requireSession, serviceError, SESSION_TTL_MS } from "./adaptiveSessionRegistry.js";
import { generateExplanation, assessmentContext, generateAdaptiveExplanation } from "./adaptiveExplanationService.js";

export function recommendationsFor(session) {
  return buildAdaptiveRecommendations(session, getAdaptiveLearningPolicy());
}

export function publicSession(session) {
  return {
    sessionId: session.sessionId,
    topic: session.topic,
    grade: session.grade,
    subject: session.subject,
    status: session.status,
    createdAt: session.createdAt,
    expiresAt: new Date(session.expiresAt).toISOString(),
    completedActions: session.completedActions.length,
    assessmentCount: session.assessmentCount,
    completedAssessmentCount: (session.assessmentHistory || []).length,
    assessmentHistory: (session.assessmentHistory || []).map(item => ({ ...item })),
    latestResult: session.latestResult
  };
}

export function normalizeAdaptiveAssessmentResult(source, attemptId, result, topic) {
  const questions = (Array.isArray(result.questionResults) ? result.questionResults : []).map(item => ({
    questionId: item.questionId,
    selectedOptionId: item.selectedOptionId ?? null,
    answered: item.selectedOptionId != null,
    correctOptionId: item.correctOptionId,
    isCorrect: item.isCorrect === true,
    score: source !== "ai" ? Number(item.score || 0) : (item.isCorrect === true ? 1 : 0),
    totalMarks: source !== "ai" ? Number(item.totalMarks || 0) : 1,
    earnedMarks: source !== "ai" ? Number(item.score || 0) : (item.isCorrect === true ? 1 : 0),
    availableMarks: source !== "ai" ? Number(item.totalMarks || 0) : 1,
    feedback: source !== "ai" ? (item.feedback || "") : (item.explanation || "")
  }));
  return {
    source,
    attemptId,
    topic,
    score: Number(result.score || 0),
    total: Number(result.total || 0),
    percentage: Number(result.percentage || 0),
    completedAt: new Date().toISOString(),
    questions
  };
}

export function attachAssessmentQuestionDetails(normalized, attempt = {}) {
  const questionDetails = new Map((attempt.questions || []).map(question => [question.questionId, question]));
  return {
    ...normalized,
    title: attempt.title || normalized.title || `${normalized.topic} — ${normalized.source === "ai" ? "AI" : (normalized.source === "ncert_question_bank" ? "NCERT Question Bank" : "Question Bank")} Practice`,
    context: { ...(attempt.context || {}), topic: normalized.topic },
    questions: (normalized.questions || []).map(question => {
      const detail = questionDetails.get(question.questionId) || {};
      const options = Array.isArray(detail.options) ? detail.options : [];
      const selected = options.find(option => option.id === question.selectedOptionId);
      const correct = options.find(option => option.id === question.correctOptionId);
      return {
        ...question,
        prompt: detail.prompt || "",
        options,
        selectedAnswer: selected?.text || "",
        correctAnswer: correct?.text || question.correctAnswer || ""
      };
    })
  };
}

function topicKey(input) {
  return [input.classId, input.subjectId, input.topicId].map(value => String(value || "").trim()).join("|");
}

function comparableLearningValue(value) {
  const normalized = String(value || "")
    .toLowerCase()
    .replace(/^class\\s+/, "")
    .replace(/\\s+/g, " ")
    .trim()
    .replace(/s$/, "");
  if (["math", "maths", "mathematic"].includes(normalized)) return "mathematics";
  if (["ev", "environmental studies"].includes(normalized)) return "evs";
  return normalized;
}

async function startQuestionBank(session, input = {}, reservation, provider = "publisher") {
  if (provider !== "publisher" && provider !== "ncert") {
    throw serviceError("Unsupported Question Bank provider.", 400, "INVALID_QUESTION_BANK_PROVIDER");
  }
  if (provider === "ncert" && !isNcertQuestionBankEnabled()) {
    throw serviceError("NCERT Question Practice is currently unavailable.", 503, "NCERT_QUESTION_BANK_DISABLED");
  }

  const repository = provider === "ncert" ? ncertQuestionBankRepository : questionBankRepository;
  if (provider === "ncert" && repository.dataDir === questionBankRepository.dataDir) {
    throw serviceError("NCERT and publisher Question Bank repositories must use separate data directories.", 500, "QUESTION_BANK_REPOSITORIES_NOT_SEPARATE");
  }

  const selection = {
    classId: String(input.classId || "").trim(),
    subjectId: String(input.subjectId || "").trim(),
    topicId: String(input.topicId || "").trim()
  };
  if (!selection.classId || !selection.subjectId || !selection.topicId) {
    throw serviceError("Choose a class, subject, and Question Bank topic.");
  }
  const topic = await repository.getTopicQuestions(selection);
  const manifest = await repository.getManifest();
  const classEntry = manifest.classes?.[selection.classId];
  const subjectEntry = classEntry?.subjects?.[selection.subjectId];
  const selectedTopicName = String(topic.classification?.topic || selection.topicId);
  const selectedGrade = String(classEntry?.name || topic.classification?.class || session.grade || "");
  const selectedSubject = String(subjectEntry?.name || topic.classification?.subject || session.subject || "");

  // The UI asks for confirmation and creates a fresh session before reaching
  // this action. Keep the API boundary consistent with that session contract.
  const contextChanged =
    (session.grade && selectedGrade && comparableLearningValue(session.grade) !== comparableLearningValue(selectedGrade)) ||
    (session.subject && selectedSubject && comparableLearningValue(session.subject) !== comparableLearningValue(selectedSubject)) ||
    comparableLearningValue(session.topic) !== comparableLearningValue(selectedTopicName);
  if (contextChanged) {
    throw serviceError(
      "This Question Bank topic differs from your current learning session. Confirm the topic change and start a new session first.",
      409,
      "ADAPTIVE_TOPIC_CHANGE_REQUIRED"
    );
  }

  const key = `${provider}|${topicKey(selection)}`;
  const seenIds = session.seenQuestionIds[key] || [];
  const requestedCount = getAdaptiveAssessmentQuestionRange().min;
  const selected = selectUnseenQuestionBankQuestions(topic.questions, seenIds, requestedCount);
  if (selected.length < requestedCount) {
    throw serviceError(
      selected.length === 0
        ? "You have practised all available questions for this topic in this session. Choose another next step."
        : `Only ${selected.length} unseen questions remain for this topic. ${requestedCount} new questions are required, so please choose another topic or learning activity.`,
      409,
      "INSUFFICIENT_UNSEEN_QUESTIONS"
    );
  }
  const source = provider === "ncert" ? "ncert_question_bank" : "question_bank";
  const practiceName = provider === "ncert" ? "NCERT Question Practice" : "Adaptive Question Bank Practice";
  const assessment = {
    title: `${topic.classification?.topic || selection.topicId} — ${practiceName}`,
    instructions: "Choose one answer for each question, then submit your answers.",
    questions: selected.map(question => ({
      id: question.id,
      prompt: question.question,
      options: question.options.map((text, index) => ({ id: String.fromCharCode(65 + index), text })),
      correctOptionId: String.fromCharCode(64 + question.correctOption),
      score: question.score,
      feedback: question.feedback || { correct: null, wrong: null }
    }))
  };
  if (sessions.get(session.sessionId) !== session || !isAdaptiveAttemptReservationCurrent(session, reservation)) {
    throw serviceError("This learning session is no longer available. Start a new session.", 404, "SESSION_NOT_FOUND");
  }

  const attempt = questionBankAttemptManager.create({
    assessment,
    context: { ...selection, publisher: topic.publisher || null, provider }
  });
  session.seenQuestionIds[key] = [...seenIds, ...selected.map(question => question.id)];
  session.activeAttempt = {
    source,
    attemptId: attempt.attemptId,
    title: assessment.title,
    context: {
      provider,
      classId: selection.classId,
      subjectId: selection.subjectId,
      topicId: selection.topicId,
      grade: topic.classification?.class || selection.classId,
      subject: topic.classification?.subject || selection.subjectId,
      topic: topic.classification?.topic || selection.topicId
    },
    questions: assessment.questions.map(question => ({
      questionId: question.id,
      prompt: question.prompt,
      options: question.options.map(option => ({ id: option.id, text: option.text }))
    }))
  };
  return {
    attemptId: attempt.attemptId,
    expiresAt: attempt.expiresAt,
    source,
    assessment: {
      title: assessment.title,
      instructions: assessment.instructions,
      totalMarks: assessment.questions.reduce((sum, question) => sum + question.score, 0),
      questions: assessment.questions.map(({ id, prompt, options }) => ({ id, prompt, options }))
    }
  };
}


export async function performAdaptiveAction(sessionId, action, input = {}) {
  const session = requireSession(sessionId);
  let result = {};
  switch (String(action || "")) {
    case "repeat_explanation": {
      try {
        session.content.explanation = await generateExplanation(session);
        session.content.explanationAvailable = true;
        session.explanationStatus = "ready";
      } catch {
        session.content.explanationAvailable = false;
        session.explanationStatus = "unavailable";
        throw serviceError("The AI explanation is unavailable right now. Try another next step.", 502, "AI_EXPLANATION_UNAVAILABLE");
      }
      result = { content: { explanation: session.content.explanation } };
      break;
    }
    case "show_activities": {
      const start = session.activityOffset || 10;
      const end = Math.min(start + 10, session.content.activities.length);
      result = { activities: session.content.activities.slice(start, end), hasMore: end < session.content.activities.length };
      session.activityOffset = end;
      break;
    }
    case "show_videos": {
      const start = session.videoOffset || 5;
      const end = Math.min(start + 5, session.content.videos.length);
      result = { videos: session.content.videos.slice(start, end), hasMore: end < session.content.videos.length };
      session.videoOffset = end;
      break;
    }
    case "start_ai_assessment": {
      const reservation = reserveAdaptiveAttempt(session);
      let assessment = null;
      try {
        assessment = await createAdaptiveAssessment(assessmentContext(session));
        if (sessions.get(session.sessionId) !== session || !isAdaptiveAttemptReservationCurrent(session, reservation)) {
          if (assessment?.attemptId) adaptiveAssessmentAttemptManager.delete(assessment.attemptId);
          throw serviceError("This learning session is no longer available. Start a new session.", 404, "SESSION_NOT_FOUND");
        }
        if (!assessment || !assessment.attemptId || !assessment.assessment ||
            !Array.isArray(assessment.assessment.questions) ||
            assessment.assessment.questions.length === 0) {
          throw serviceError("AI practice questions are not available for this topic right now. Please choose another learning activity or try again later.", 503, "AI_ASSESSMENT_UNAVAILABLE");
        }
        session.activeAttempt = {
          source: "ai",
          attemptId: assessment.attemptId,
          title: assessment.assessment.title || `${session.topic} — AI Practice`,
          context: {
            grade: session.grade,
            subject: session.subject,
            topic: session.topic
          },
          questions: (assessment.assessment.questions || []).map(question => ({
            questionId: question.id,
            prompt: question.prompt,
            options: (question.options || []).map(option => ({ id: option.id, text: option.text }))
          }))
        };
        result = { ...assessment, source: "ai" };
      } catch (error) {
        if (assessment?.attemptId) adaptiveAssessmentAttemptManager.delete(assessment.attemptId);
        releaseAdaptiveAttemptReservation(session, reservation);
        throw error;
      }
      break;
    }
    case "choose_question_bank":
      result = { questionBankTopics: await listQuestionBankTopics(), questionBankProvider: "publisher" };
      break;
    case "choose_ncert_question_bank":
      result = { questionBankTopics: await listNcertQuestionBankTopics(), questionBankProvider: "ncert" };
      break;
    case "start_question_bank": {
      const reservation = reserveAdaptiveAttempt(session);
      try {
        result = await startQuestionBank(session, input, reservation, String(input.provider || "publisher"));
      } catch (error) {
        releaseAdaptiveAttemptReservation(session, reservation);
        throw error;
      }
      break;
    }
    case "submit_assessment": {
      const source = String(input.source || "");
      const attemptId = String(input.attemptId || "");
      if (!session.activeAttempt || session.activeAttempt.source !== source || session.activeAttempt.attemptId !== attemptId) {
        throw serviceError("This assessment attempt is no longer active. Start a new practice assessment.", 409, "ADAPTIVE_ATTEMPT_NOT_ACTIVE");
      }
      const activeAttempt = session.activeAttempt;
      const submitted = source === "ai"
        ? submitAdaptiveAssessment({ attemptId, answers: input.answers })
        : source === "question_bank"
          ? submitQuestionBankAssessment({ attemptId, answers: input.answers })
          : source === "ncert_question_bank"
            ? submitNcertQuestionBankAssessment({ attemptId, answers: input.answers })
            : null;
      if (!submitted) throw serviceError("Unsupported assessment type.");

      const normalized = attachAssessmentQuestionDetails(
        normalizeAdaptiveAssessmentResult(source, attemptId, submitted, session.topic),
        activeAttempt
      );

      session.latestResult = normalized;
      session.assessmentHistory ||= [];
      session.assessmentHistory.push(normalized);
      session.assessmentCount = session.assessmentHistory.length;
      session.activeAttempt = null;
      session.completedActions.push("assessment_completed");
      const adaptiveIntelligenceEnabled = isAdaptiveIntelligenceEnabled();
      let adaptiveExplanation = "";
      let adaptiveIntelligenceStatus = adaptiveIntelligenceEnabled ? "unavailable" : "disabled";
      if (adaptiveIntelligenceEnabled) {
        try {
          // One bounded post-assessment request. The attempt is already consumed,
          // so a repeated submission cannot process the same evidence again.
          adaptiveExplanation = await generateAdaptiveExplanation(session, normalized);
          adaptiveIntelligenceStatus = adaptiveExplanation ? "generated" : "unavailable";
        } catch (error) {
          console.warn("[Adaptive Learning] Adaptive Intelligence follow-up unavailable:", error.message);
        }
      }
      result = {
        assessmentResult: normalized,
        adaptiveIntelligence: {
          enabled: adaptiveIntelligenceEnabled,
          status: adaptiveIntelligenceStatus
        },
        content: adaptiveExplanation ? { explanation: adaptiveExplanation } : null,
        message: adaptiveExplanation
          ? ""
          : adaptiveIntelligenceStatus === "disabled"
            ? "Your assessment was evaluated successfully. Adaptive Intelligence is disabled for this deployment."
            : "Your assessment was evaluated successfully, but the optional Adaptive Intelligence follow-up is unavailable right now."
      };
      break;
    }
    default:
      throw serviceError("Choose one of the available learning actions.");
  }

  session.completedActions.push(String(action));
  session.expiresAt = Date.now() + SESSION_TTL_MS;
  return {
    ...result,
    session: publicSession(session),
    recommendations: recommendationsFor(session)
  };
}

