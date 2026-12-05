import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createApp } from '../index.js';
import {
  clearVerifiedModelCache,
  generateStructuredJson,
  verifyConfiguredModel,
} from '../services/geminiService.js';

test('geminiService.verifyConfiguredModel reports actual error when model is unavailable', async () => {
  clearVerifiedModelCache();
  const mockClient = {
    models: {
      get: async () => {
        const err = new Error('Model not found');
        err.status = 404;
        throw err;
      },
    },
  };

  await assert.rejects(
    () => verifyConfiguredModel(mockClient),
    /Configured Gemini model .* is unavailable: Model not found/
  );
});

test('geminiService.generateStructuredJson repairs malformed JSON on retry', async () => {
  clearVerifiedModelCache();
  let calls = 0;
  const mockClient = {
    models: { get: async () => ({ name: 'models/gemini-3.8-flash' }) },
    interactions: {
      create: async () => {
        calls += 1;
        if (calls === 1) {
          return { output_text: '{invalid json' };
        }
        return { output_text: JSON.stringify({ ok: true, count: 3 }) };
      },
    },
  };

  const result = await generateStructuredJson({
    systemInstruction: 'Return JSON',
    prompt: 'Test prompt',
    jsonSchema: { type: 'object' },
    zodSchema: z.object({ ok: z.boolean(), count: z.number() }),
    clientOverride: mockClient,
  });

  assert.equal(calls, 2);
  assert.deepEqual(result, { ok: true, count: 3 });
});

test('geminiService.generateStructuredJson surfaces rate limit (429) errors', async () => {
  clearVerifiedModelCache();
  const mockClient = {
    models: { get: async () => ({ name: 'models/gemini-3.8-flash' }) },
    interactions: {
      create: async () => {
        const err = new Error('Quota exceeded');
        err.status = 429;
        throw err;
      },
    },
  };

  await assert.rejects(
    () =>
      generateStructuredJson({
        systemInstruction: 'Return JSON',
        prompt: 'Test prompt',
        jsonSchema: { type: 'object' },
        zodSchema: z.object({ ok: z.boolean() }),
        clientOverride: mockClient,
      }),
    /rate limit exceeded/i
  );
});

test('Full E2E API workflow: start -> quiz -> submit -> idempotency -> roadmap -> task toggle -> practice -> progress -> cancel', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.ok(health.integrations.geminiModel);

    // 2. Auth protection check (when unauthenticated & non-demo)
    const unauthStart = await fetch(`${baseUrl}/learning/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Computer Science',
        topic: 'Python loops',
        learning_goal: 'Learn Python loops in 60 minutes daily',
        daily_study_minutes: 60,
        demo_mode: false,
      }),
    });
    assert.equal(unauthStart.status, 401);

    // 3. Zod validation check
    const badInput = await fetch(`${baseUrl}/learning/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'C',
        topic: 'L',
        learning_goal: 'Hi',
        daily_study_minutes: 1,
        demo_mode: true,
      }),
    });
    assert.equal(badInput.status, 400);

    // 4. Start learning goal in Demo Mode
    const startRes = await fetch(`${baseUrl}/learning/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Computer Science',
        topic: 'Python loops',
        learning_goal: 'I want to learn Python loops. I can study 60 minutes daily.',
        weak_areas: 'For-loop iteration',
        daily_study_minutes: 60,
        preferred_language: 'English',
        demo_mode: true,
      }),
    });
    assert.equal(startRes.status, 201);
    const startData = await startRes.json();
    assert.equal(startData.goal.status, 'awaiting_answers');
    assert.equal(startData.assessment.questions.length, 5);
    // Ensure correctIndex is never exposed before submission
    assert.equal(startData.assessment.questions[0].correctIndex, undefined);

    const goalId = startData.goal.id;
    const assessmentId = startData.assessment.id;

    // 5. Submit quiz answers
    const answers = { q1: 1, q2: 1, q3: 2, q4: 0, q5: 2 };
    const submitRes = await fetch(`${baseUrl}/assessment/${assessmentId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers, demo_mode: true }),
    });
    assert.equal(submitRes.status, 200);
    const submitData = await submitRes.json();
    assert.equal(submitData.evaluation.score, 60);
    assert.equal(submitData.evaluation.heuristicBand, 'practice');
    assert.ok(Array.isArray(submitData.evaluation.strongConcepts));
    assert.ok(Array.isArray(submitData.evaluation.weakConcepts));
    assert.equal(submitData.pipelineStarted, true);

    // 6. Duplicate submission should be idempotent
    const dupRes = await fetch(`${baseUrl}/assessment/${assessmentId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers, demo_mode: true }),
    });
    assert.equal(dupRes.status, 200);
    const dupData = await dupRes.json();
    assert.equal(dupData.alreadySubmitted, true);
    assert.equal(dupData.pipelineStarted, false);

    // 7. Wait for background pipeline to finish
    let finalStatus = '';
    for (let i = 0; i < 20; i++) {
      const stRes = await fetch(`${baseUrl}/learning/${goalId}/status`);
      const stData = await stRes.json();
      finalStatus = stData.status;
      if (finalStatus === 'completed' || finalStatus === 'failed') break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(finalStatus, 'completed');

    // 8. Check logs, resources, and roadmap
    const [logsRes, resRes, roadmapRes] = await Promise.all([
      fetch(`${baseUrl}/learning/${goalId}/logs`).then((r) => r.json()),
      fetch(`${baseUrl}/learning/${goalId}/resources`).then((r) => r.json()),
      fetch(`${baseUrl}/learning/${goalId}/roadmap`).then((r) => r.json()),
    ]);

    assert.ok(logsRes.logs.length >= 5);
    assert.ok(resRes.resources.length >= 1);
    assert.equal(roadmapRes.roadmap.plan.days.length, 3);

    // 9. Toggle a roadmap task and verify progress updates
    const firstTaskId = roadmapRes.roadmap.plan.days[0].tasks[0].id;
    const toggleRes = await fetch(`${baseUrl}/learning/${goalId}/roadmap/task`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId: firstTaskId, completed: true }),
    });
    assert.equal(toggleRes.status, 200);
    const toggleData = await toggleRes.json();
    assert.equal(toggleData.completed_tasks, 1);
    assert.ok(toggleData.progress_percentage > 0);

    // 10. Generate & submit practice quiz
    const practiceRes = await fetch(`${baseUrl}/learning/${goalId}/practice-quiz`, {
      method: 'POST',
    });
    assert.equal(practiceRes.status, 201);
    const practiceData = await practiceRes.json();
    assert.equal(practiceData.assessment.assessment_type, 'practice');

    // 11. Check progress endpoint
    const progRes = await fetch(`${baseUrl}/progress`);
    assert.equal(progRes.status, 200);
    const progData = await progRes.json();
    assert.ok(progData.assessments.length >= 1);
    assert.ok(progData.metrics.goalsCount >= 1);

    // 12. Cancel endpoint
    const cancelRes = await fetch(`${baseUrl}/learning/${goalId}/cancel`, {
      method: 'POST',
    });
    assert.equal(cancelRes.status, 200);
    const cancelData = await cancelRes.json();
    assert.equal(cancelData.cancelled, true);
  } finally {
    server.close();
  }
});
