import { generateStructuredResponse } from "../../services/llmProvider.js";
import { getConfigPath } from "../../services/configPath.js";
import fs from "node:fs/promises";
import { getAdaptiveAssessmentQuestionRange } from "./adaptiveAssessmentQuestionConfig.js";
import { configProp } from "../../services/configProp.js";

async function resolveProfileGuidance(context) {
  const profileId = String(context.instructionProfileId || "").trim();
  if (!/^[a-z0-9_-]+$/i.test(profileId)) return "";

  try {
    const file = getConfigPath("profiles", `${profileId}.json`);
    const profile = JSON.parse(await fs.readFile(file, "utf8"));
    const language = profile?.responseGuidelines?.language;
    const level = profile?.responseGuidelines?.languageLevel;
    return [
      language ? `Language: ${language}` : "",
      level ? `Language level: ${level}` : "",
      ...(Array.isArray(profile?.qualityGuidelines)
        ? profile.qualityGuidelines.map(item => `Quality guideline: ${item}`)
        : []),
      ...(Array.isArray(profile?.assessmentGuidelines)
        ? profile.assessmentGuidelines.map(item => `Assessment guideline: ${item}`)
        : [])
    ].filter(Boolean).join("\n");
  } catch (error) {
    console.warn(`[Adaptive Assessment Agent] SME profile '${profileId}' could not be read: ${error.message}`);
    return "";
  }
}

function buildAssessmentJsonSchema(questionCount, explanationMaxCharacters) {
  const optionSchema = {
    type: "object",
    properties: {
      id: { type: "string", enum: ["A", "B", "C", "D"] },
      text: { type: "string", minLength: 1, maxLength: 300 }
    },
    required: ["id", "text"],
    additionalProperties: false
  };

  const questionSchema = {
    type: "object",
    properties: {
      id: { type: "string", minLength: 1, maxLength: 40 },
      prompt: { type: "string", minLength: 1, maxLength: 1000 },
      options: {
        type: "array",
        minItems: 4,
        maxItems: 4,
        items: optionSchema
      },
      correctOptionId: { type: "string", enum: ["A", "B", "C", "D"] },
      explanation: {
        type: "string",
        minLength: 1,
        maxLength: explanationMaxCharacters
      }
    },
    required: ["id", "prompt", "options", "correctOptionId", "explanation"],
    additionalProperties: false
  };

  return {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1, maxLength: 160 },
      instructions: { type: "string", minLength: 1, maxLength: 500 },
      questions: {
        type: "array",
        minItems: questionCount,
        maxItems: questionCount,
        items: questionSchema
      }
    },
    required: ["title", "instructions", "questions"],
    additionalProperties: false
  };
}

export async function generateAssessment(context) {
  const profileGuidance = await resolveProfileGuidance(context);
  const language = String(context.language || "English").trim();
  const questionRange = getAdaptiveAssessmentQuestionRange();

  const systemPrompt = `
You are an assessment-question writer for a K-12 learning platform.
Create a short, age-appropriate multiple-choice assessment using only the
supplied topic, grade and subject context.

Return one JSON object with exactly this structure:
{
  "title": "Short assessment title",
  "instructions": "One short instruction for the learner",
  "questions": [
    {
      "id": "q1",
      "prompt": "Question text",
      "options": [
        {"id": "A", "text": "Option A"},
        {"id": "B", "text": "Option B"},
        {"id": "C", "text": "Option C"},
        {"id": "D", "text": "Option D"}
      ],
      "correctOptionId": "A",
      "explanation": "A short explanation of the correct answer"
    }
  ]
}

Mandatory rules:
- Return exactly ${questionRange.min} questions. Do not return fewer or more.
- For EVERY question, return an options array containing exactly FOUR objects: A, B, C and D, each with a non-empty text value.
- Never omit an option. Never combine options. Never return fewer than four options.
- Exactly one option must be correct for each question; correctOptionId must match one of A, B, C or D.
- Do not reveal the correct answer in the prompt or option wording.
- Follow the supplied SME profile guidance for educational quality and grade-band expectations.
- Every explanation must be at most ${configProp.adaptiveAssessment.explanationMaxSentences} sentences AND at most ${configProp.adaptiveAssessment.explanationMaxCharacters} characters including spaces.
- Prefer ONE short sentence. Do not use multiple clauses separated by semicolons as a way to extend the explanation.
- Do not repeat the question, answer option, or the same idea in the explanation.
- Output language: ${language}.
- Return valid JSON only. No Markdown fences or commentary.
${context.assessmentRetryHint ? `\nRETRY CORRECTION:\n${context.assessmentRetryHint}` : ""}
  ${profileGuidance ? `\nSME PROFILE GUIDANCE:\n${profileGuidance}` : ""}
`;

  const userPayload = {
    topic: context.topic,
    grade: context.grade || "Not specified",
    subject: context.subject || "Not specified",
    language,
    learningContext: context.learningContext || ""
  };

  const raw = await generateStructuredResponse({
    systemPrompt,
    userPayload,
    temperature: context.assessmentRetryHint ? 0.1 : 0.2,
    maxTokens: Math.min(2200, 400 + (questionRange.max * 300)),
    // Ollama supports JSON Schema constrained output. Other providers retain
    // their existing JSON-object mode and receive the same explicit prompt.
    feature: "adaptive_ai_assessment",
    jsonSchema: buildAssessmentJsonSchema(
      questionRange.min,
      configProp.adaptiveAssessment.explanationMaxCharacters
    )
  });

  return raw;
}
