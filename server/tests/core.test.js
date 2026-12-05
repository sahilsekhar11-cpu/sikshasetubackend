import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQuiz } from '../tools/quizEvaluator.js';
import { isDomainAllowlisted, validatePublicEducationalUrl } from '../tools/browserTool.js';
import { startLearningSchema, submitQuizSchema } from '../utils/validation.js';

test('quizEvaluator computes score, weak concepts, and foundation band (< 60%)', () => {
  const questions = [
    { id: 'q1', concept: 'For-loop iteration', correctIndex: 0, explanation: 'Starts at 0' },
    { id: 'q2', concept: 'While-loop', correctIndex: 1, explanation: 'Stops when False' },
    { id: 'q3', concept: 'Break', correctIndex: 2, explanation: 'Exits loop' },
    { id: 'q4', concept: 'Continue', correctIndex: 1, explanation: 'Skips iteration' },
    { id: 'q5', concept: 'Accumulator', correctIndex: 2, explanation: 'Sums items' },
  ];

  const result = evaluateQuiz(questions, { q1: 1, q2: 1, q3: 0, q4: 0, q5: 2 });
  assert.equal(result.score, 40);
  assert.equal(result.correctCount, 2);
  assert.equal(result.heuristicBand, 'foundation');
  assert.deepEqual(result.weakConcepts, ['For-loop iteration', 'Break', 'Continue']);
});

test('quizEvaluator computes advance band (>= 80%)', () => {
  const questions = [
    { id: 'q1', concept: 'A', correctIndex: 0 },
    { id: 'q2', concept: 'B', correctIndex: 1 },
    { id: 'q3', concept: 'C', correctIndex: 2 },
    { id: 'q4', concept: 'D', correctIndex: 3 },
    { id: 'q5', concept: 'E', correctIndex: 0 },
  ];
  const result = evaluateQuiz(questions, { q1: 0, q2: 1, q3: 2, q4: 3, q5: 1 });
  assert.equal(result.score, 80);
  assert.equal(result.heuristicBand, 'advance');
});

test('browserTool allowlist permits trusted educational domains and blocks others', () => {
  assert.equal(isDomainAllowlisted('www.khanacademy.org'), true);
  assert.equal(isDomainAllowlisted('ncert.nic.in'), true);
  assert.equal(isDomainAllowlisted('docs.python.org'), true);
  assert.equal(isDomainAllowlisted('evil-site.example'), false);
});

test('browserTool blocks localhost, private IPs, and non-HTTP schemes', async () => {
  const localRes = await validatePublicEducationalUrl('http://localhost:5000/api/health');
  assert.equal(localRes.valid, false);

  const ipRes = await validatePublicEducationalUrl('http://127.0.0.1/secret');
  assert.equal(ipRes.valid, false);

  const fileRes = await validatePublicEducationalUrl('file:///etc/passwd');
  assert.equal(fileRes.valid, false);
});

test('Zod validation schemas accept valid learning goal and reject invalid minutes', () => {
  const valid = startLearningSchema.parse({
    subject: 'Computer Science',
    topic: 'Python loops',
    learning_goal: 'Learn for-loops in 60 minutes daily',
    daily_study_minutes: 60,
  });
  assert.equal(valid.topic, 'Python loops');

  assert.throws(() =>
    startLearningSchema.parse({
      subject: 'CS',
      topic: 'Loops',
      learning_goal: 'Learn loops',
      daily_study_minutes: 2,
    })
  );

  const quiz = submitQuizSchema.parse({ answers: { q1: 0, q2: 2 } });
  assert.equal(quiz.answers.q1, 0);
});
