import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePracticeMessage } from '../services/interactiveLearning.js';

const validQuestion = (question, options = ['A', 'B', 'C'], answer = 'A') => ({
  question,
  options,
  answer,
  explanation: 'A is the correct choice.'
});

function createGenerator(responses) {
  const calls = [];
  const generateStructuredResponse = async request => {
    calls.push(request);
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { generateStructuredResponse, calls };
}

test('practice question generation requests a strict schema with exactly three options', async () => {
  const generator = createGenerator([validQuestion('First question?')]);
  const result = await handlePracticeMessage({
    conversationId: 'schema-test-' + Date.now(),
    message: 'give me a quiz on alphabet',
    context: { topic: 'alphabet', subtopic: 'alphabet', grade: 'Class 2' },
    generateStructuredResponse: generator.generateStructuredResponse
  });
  assert.equal(result.handled, true);
  assert.equal(generator.calls.length, 1);
  assert.equal(generator.calls[0].jsonSchema.properties.options.minItems, 3);
  assert.equal(generator.calls[0].jsonSchema.properties.options.maxItems, 3);
  assert.match(generator.calls[0].systemPrompt, /exactly THREE options/i);
});

test('invalid model output is retried and quiz continues without losing score', async () => {
  const generator = createGenerator([
    validQuestion('First question?'),
    { question: 'Malformed second?', options: ['A', 'B'], answer: 'A', explanation: 'No third option.' },
    validQuestion('Second question?', ['C', 'D', 'E'], 'C')
  ]);
  const conversationId = 'retry-test-' + Date.now();
  const start = await handlePracticeMessage({
    conversationId,
    message: 'give me a quiz on alphabet',
    context: { topic: 'alphabet', subtopic: 'alphabet', grade: 'Class 2' },
    generateStructuredResponse: generator.generateStructuredResponse
  });
  assert.match(start.reply, /Question 1/);

  const answer = await handlePracticeMessage({
    conversationId, message: 'A', generateStructuredResponse: generator.generateStructuredResponse
  });
  assert.match(answer.reply, /Your score: 1\/1/);

  const next = await handlePracticeMessage({
    conversationId, message: 'yes', generateStructuredResponse: generator.generateStructuredResponse
  });
  assert.match(next.reply, /Question 2/);
  assert.equal(generator.calls.length, 3);
  assert.match(generator.calls[2].messages.at(-1).content, /exactly three distinct options/i);
});

test('two invalid generations preserve continuation state and allow a later retry', async () => {
  const generator = createGenerator([
    validQuestion('First question?'),
    { question: 'Bad second?', options: ['A'], answer: 'A', explanation: 'Bad.' },
    { question: 'Still bad?', options: ['A', 'B'], answer: 'A', explanation: 'Bad.' },
    validQuestion('Recovered second question?', ['X', 'Y', 'Z'], 'X')
  ]);
  const conversationId = 'state-test-' + Date.now();
  await handlePracticeMessage({
    conversationId, message: 'give me a quiz on alphabet',
    context: { topic: 'alphabet', subtopic: 'alphabet', grade: 'Class 2' },
    generateStructuredResponse: generator.generateStructuredResponse
  });
  await handlePracticeMessage({ conversationId, message: 'A', generateStructuredResponse: generator.generateStructuredResponse });

  const failed = await handlePracticeMessage({ conversationId, message: 'yes', generateStructuredResponse: generator.generateStructuredResponse });
  assert.equal(failed.intent, 'practice_question_retry');
  assert.match(failed.reply, /progress is saved/i);

  const recovered = await handlePracticeMessage({ conversationId, message: 'yes', generateStructuredResponse: generator.generateStructuredResponse });
  assert.match(recovered.reply, /Question 2/);
  assert.equal(generator.calls.length, 4);
});
