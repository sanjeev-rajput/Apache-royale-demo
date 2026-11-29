import { generateText } from "./llmProvider.js";
import { getLearningExplanationGuidance, getLearningProfileGuidance } from "./learningResourceService.js";

function learningRequest(session) {
  const parts = ["Teach me about", session.topic];
  if (session.grade) parts.push(`for ${session.grade}`);
  if (session.subject) parts.push(`in ${session.subject}`);
  return parts.join(" ");
}

export async function generateExplanation(session) {
  const request = learningRequest(session);
  const guidance = await getLearningExplanationGuidance(request);
  return generateText({
    messages: [
      {
        role: "system",
        content: `You are a friendly, age-appropriate K-12 tutor. Explain the learner's requested topic clearly, in short sections, with one simple example. Do not invent catalogue activities or links.${guidance ? `\n\n${guidance}` : ""}`
      },
      {
        role: "user",
        content: `Topic: ${session.topic}\nGrade: ${session.grade || "Not specified"}\nSubject: ${session.subject || "Not specified"}\nLanguage: ${session.language}\nPlease teach this topic.`
      }
    ],
    temperature: 0.4,
    maxTokens: 750,
    feature: "adaptive_initial_explanation"
  });
}

export function selectedInstructionProfileId(session) {
  const firstActivity = session.content.activities[0] || {};
  return String(firstActivity.instructionProfileId || "").trim();
}

export function assessmentContext(session) {
  const firstActivity = session.content.activities[0] || {};
  return {
    topic: session.topic,
    topicVersion: session.topicVersion,
    explanationStatus: session.explanationStatus,
    grade: session.grade,
    subject: session.subject || firstActivity.subject || "",
    language: session.language,
    instructionProfileId: selectedInstructionProfileId(session),
    learningContext: String(session.content.explanation || learningRequest(session)).slice(0, 1000)
  };
}


export async function generateAdaptiveExplanation(session, result) {
  const evidence = (result.questions || []).map((question, index) => {
    const options = Array.isArray(question.options) ? question.options : [];
    const selected = options.find(option => option.id === question.selectedOptionId);
    const correct = options.find(option => option.id === question.correctOptionId);
    return {
      questionNumber: index + 1,
      prompt: question.prompt || "",
      answered: question.answered === true,
      correct: question.isCorrect,
      selectedAnswer: selected?.text || "",
      correctAnswer: correct?.text || question.correctAnswer || "",
      feedback: question.feedback || ""
    };
  });
  // Use the same selected profile that was supplied to AI assessment generation.
  // Do not re-search the catalogue and accidentally combine unrelated profiles.
  const guidance = await getLearningProfileGuidance(selectedInstructionProfileId(session));
  const response = await generateText({
    messages: [
      {
        role: "system",
        content: `You are continuing a K-12 learning session on the topic: ${session.topic}. The SME-defined teaching-response instructions supplied below are the authority for interpreting the assessment evidence and deciding how to teach the learner. Follow those instructions and the learner's grade, subject and language. Treat the supplied question-level evidence as the complete evidence record; do not invent learner responses, misconceptions, marks, answer keys or assessment results. Do not change the assessment outcome. ${guidance || ""}`
      },
      {
        role: "user",
        content: `Topic: ${session.topic}
Class: ${session.grade || "Not specified"}
Subject: ${session.subject || "Not specified"}
Assessment source: ${result.source}
Score: ${result.score}/${result.total} (${result.percentage}%)
Question-level evidence (answered=false means the learner left the question unanswered):
${JSON.stringify(evidence)}
Create the next teaching response by applying the SME-defined teaching-response guidelines supplied in the system instructions to the complete question-level evidence above.`
      }
    ],
    temperature: 0.4,
    // Leave sufficient output budget for profile-directed coverage of multiple gaps.
    maxTokens: 1200,
    feature: "adaptive_follow_up_explanation"
  });
  return response;
}

