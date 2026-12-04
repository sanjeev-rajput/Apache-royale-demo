/**
 * Central application-behaviour configuration.
 *
 * Keep secrets, provider endpoints/models, deployment paths and environment-
 * specific values in .env. Keep application policy and feature switches here.
 * Restart the Node server after changing this file.
 */
export const configProp = Object.freeze({
  adaptiveAssessment: Object.freeze({
    // MIN = exactly 3 questions; MAX = exactly 5 questions.
    questionMode: "MIN",
    // Each explanation must be 1-2 sentences and no longer than this limit.
    explanationMaxSentences: 2,
    explanationMaxCharacters: 300,
    maxGenerationAttempts: 2,
    verificationEnabled: false
  }),
  adaptiveIntelligence: Object.freeze({
    enabled: true
  }),
  adaptiveSession: Object.freeze({
    // Manual test SIDs are a local diagnostic aid; disable outside testing.
    testSidEnabled: true
  }),
  agentModelDiscovery: Object.freeze({
    maxDiscoveredModels: 40,
    timeoutMs: 12000
  }),
  questionBank: Object.freeze({
    ncertEnabled: true
  }),
  anonymousUsage: Object.freeze({
    enabled: true,
    dailyPromptLimit: 10,
    timezone: "Asia/Kolkata"
  })
});
