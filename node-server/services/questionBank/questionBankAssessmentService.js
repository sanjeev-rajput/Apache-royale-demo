import {
  questionBankRepository,
  ncertQuestionBankRepository,
  isNcertQuestionBankEnabled
} from './questionBankRepository.js';
import { questionBankAttemptManager } from './questionBankAttemptManager.js';

function badRequest(message, code = 'INVALID_QUESTION_BANK_REQUEST') {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = code;
  return error;
}

export function normalizeSelection(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Assessment selection must be an object.');
  }
  const classId = String(input.classId || '').trim();
  const subjectId = String(input.subjectId || '').trim();
  const topicId = String(input.topicId || '').trim();
  if (!classId || !subjectId || !topicId) throw badRequest('Class, subject and topic are required.');

  // Agentic Question Bank honours the count explicitly selected by the learner.
  // Adaptive Learning has a separate question-count policy and must not override it.
  const questionCount = Number(input.questionCount);
  if (!Number.isSafeInteger(questionCount) || questionCount < 1) {
    throw badRequest('Select a valid number of questions.');
  }
  return { classId, subjectId, topicId, questionCount };
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export async function listQuestionBankTopics() {
  return { classes: await questionBankRepository.listTopics() };
}

function ensureNcertEnabled() {
  if (!isNcertQuestionBankEnabled()) {
    const error = new Error('NCERT Question Practice is currently unavailable.');
    error.statusCode = 503;
    error.code = 'NCERT_QUESTION_BANK_DISABLED';
    throw error;
  }
  if (ncertQuestionBankRepository.dataDir === questionBankRepository.dataDir) {
    const error = new Error('NCERT and publisher Question Bank repositories must use separate data directories.');
    error.statusCode = 500;
    error.code = 'QUESTION_BANK_REPOSITORIES_NOT_SEPARATE';
    throw error;
  }
}

export async function listNcertQuestionBankTopics() {
  ensureNcertEnabled();
  return { classes: await ncertQuestionBankRepository.listTopics() };
}

async function startAssessmentWithRepository(input, repository, provider, practiceTitle) {
  const selection = normalizeSelection(input);
  const topic = await repository.getTopicQuestions(selection);
  if (selection.questionCount > topic.questions.length) {
    throw badRequest(`Only ${topic.questions.length} scored questions are available for this topic.`, 'QUESTION_COUNT_EXCEEDS_AVAILABLE');
  }

  const selected = shuffle(topic.questions).slice(0, selection.questionCount);
  const assessment = {
    title: `${[topic.classification?.category, topic.classification?.topic || selection.topicId].filter(Boolean).join(' — ')} — ${practiceTitle}`,
    instructions: 'Choose one answer for each question, then submit your answers.',
    questions: selected.map((sourceQuestion, index) => {
      const options = sourceQuestion.options.map((text, optionIndex) => ({
        id: String.fromCharCode(65 + optionIndex),
        text
      }));
      return {
        id: sourceQuestion.id,
        prompt: sourceQuestion.question,
        options,
        correctOptionId: String.fromCharCode(64 + sourceQuestion.correctOption),
        score: sourceQuestion.score,
        feedback: sourceQuestion.feedback || { correct: null, wrong: null }
      };
    })
  };

  const attempt = questionBankAttemptManager.create({
    assessment,
    context: { ...selection, publisher: topic.publisher || null, provider }
  });

  return {
    attemptId: attempt.attemptId,
    questionCount: assessment.questions.length,
    expiresAt: attempt.expiresAt,
    assessment: {
      title: assessment.title,
      instructions: assessment.instructions,
      totalMarks: assessment.questions.reduce((sum, question) => sum + question.score, 0),
      questions: assessment.questions.map(({ id, prompt, options }) => ({ id, prompt, options }))
    }
  };
}

export async function startQuestionBankAssessment(input) {
  return startAssessmentWithRepository(
    input, questionBankRepository, 'publisher', 'Question Bank Practice'
  );
}

export async function startNcertQuestionBankAssessment(input) {
  ensureNcertEnabled();
  return startAssessmentWithRepository(
    input, ncertQuestionBankRepository, 'ncert', 'NCERT Question Practice'
  );
}

function evaluateQuestionBankAnswers(assessment, submittedAnswers) {
  if (!Array.isArray(submittedAnswers)) throw badRequest('answers must be an array.');
  const questionById = new Map(assessment.questions.map(question => [question.id, question]));
  const submittedById = new Map();

  for (const answer of submittedAnswers) {
    if (!answer || typeof answer !== 'object' || Array.isArray(answer)) throw badRequest('Each answer must be an object.');
    const questionId = String(answer.questionId || '').trim();
    if (!questionById.has(questionId)) throw badRequest(`Unknown question id: ${questionId || '(empty)'}`);
    if (submittedById.has(questionId)) throw badRequest(`Duplicate answer for question: ${questionId}`);
    const selectedOptionId = answer.selectedOptionId == null ? null : String(answer.selectedOptionId).trim().toUpperCase();
    const question = questionById.get(questionId);
    if (selectedOptionId !== null && !question.options.some(option => option.id === selectedOptionId)) {
      throw badRequest(`Invalid selected option for question: ${questionId}`);
    }
    submittedById.set(questionId, selectedOptionId);
  }

  if (submittedById.size !== assessment.questions.length) {
    throw badRequest(`Submit one answer for each of the ${assessment.questions.length} questions. Use null for unanswered questions.`);
  }

  let score = 0;
  let total = 0;
  const questionResults = assessment.questions.map(question => {
    const selectedOptionId = submittedById.get(question.id);
    const isCorrect = selectedOptionId === question.correctOptionId;
    total += question.score;
    if (isCorrect) score += question.score;
    const correctOption = question.options.find(option => option.id === question.correctOptionId);
    const feedbackText = isCorrect ? question.feedback?.correct : question.feedback?.wrong;
    return {
      questionId: question.id,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      isCorrect,
      correctAnswer: correctOption?.text || '',
      score: isCorrect ? question.score : 0,
      totalMarks: question.score,
      feedback: feedbackText || null
    };
  });

  return {
    score,
    total,
    percentage: total > 0 ? Math.round((score / total) * 100) : 0,
    questionResults
  };
}

function submitAssessmentForProvider({ attemptId, answers }, expectedProvider) {
  const id = String(attemptId || '').trim();
  if (!id || id.length > 80) throw badRequest('A valid attemptId is required.');
  const attempt = questionBankAttemptManager.get(id);
  if (!attempt) {
    const error = new Error('This question-bank assessment attempt was not found or has expired. Please start a new assessment.');
    error.statusCode = 404;
    error.code = 'ASSESSMENT_ATTEMPT_NOT_FOUND';
    throw error;
  }
  const actualProvider = attempt.context?.provider || 'publisher';
  if (actualProvider !== expectedProvider) {
    const error = new Error('This assessment attempt does not belong to the selected question-bank provider.');
    error.statusCode = 404;
    error.code = 'ASSESSMENT_ATTEMPT_NOT_FOUND';
    throw error;
  }
  if (attempt.submitted) {
    const error = new Error('This question-bank assessment has already been submitted.');
    error.statusCode = 409;
    error.code = 'ATTEMPT_ALREADY_SUBMITTED';
    throw error;
  }
  const result = evaluateQuestionBankAnswers(attempt.assessment, answers);
  questionBankAttemptManager.markSubmitted(id, result);
  return { attemptId: id, ...result };
}

export function submitQuestionBankAssessment(input) {
  return submitAssessmentForProvider(input, 'publisher');
}

export function submitNcertQuestionBankAssessment(input) {
  // Existing attempts remain submittable even if the feature switch is changed mid-session.
  return submitAssessmentForProvider(input, 'ncert');
}
