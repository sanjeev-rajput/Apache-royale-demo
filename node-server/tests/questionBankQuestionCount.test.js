import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSelection } from '../services/questionBank/questionBankAssessmentService.js';

test('Agentic Question Bank preserves the learner-selected question count', () => {
  for (const questionCount of [5, 10, 15, 20, 25, 30, 41]) {
    const selection = normalizeSelection({
      classId: 'class-8',
      subjectId: 'math',
      topicId: 'cubes-roots',
      questionCount
    });
    assert.equal(selection.questionCount, questionCount);
  }
});

test('Agentic Question Bank rejects missing or invalid question counts', () => {
  const base = { classId: 'class-8', subjectId: 'math', topicId: 'cubes-roots' };
  for (const questionCount of [undefined, 0, -1, 2.5, 'abc', null]) {
    assert.throws(() => normalizeSelection({ ...base, questionCount }), /valid number of questions/i);
  }
});

test('Agentic Question Bank requires class, subject and topic', () => {
  assert.throws(() => normalizeSelection({ questionCount: 5 }), /Class, subject and topic are required/i);
});
