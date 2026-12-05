import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.js';
import { clearCachedSender, sendReminderEmail } from '../services/brevoService.js';
import {
  createAutomation,
  demoAutomationStore,
  processDueAutomations,
} from '../services/automationScheduler.js';

test('brevoService.sendReminderEmail sends transactional payload and retries once on 500', async () => {
  process.env.BREVO_API_KEY = 'test-key';
  process.env.BREVO_SENDER_EMAIL = 'sender@example.com';
  clearCachedSender();

  let calls = 0;
  const mockFetch = async (_url, opts) => {
    calls += 1;
    const body = JSON.parse(opts.body);
    assert.equal(body.sender.email, 'sender@example.com');
    assert.equal(body.to[0].email, 'student@example.com');
    assert.ok(body.subject.includes('Python loops'));

    if (calls === 1) {
      return new Response('Transient error', { status: 500 });
    }
    return new Response(JSON.stringify({ messageId: '<msg-123>' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const res = await sendReminderEmail(
    {
      toEmail: 'student@example.com',
      toName: 'Aarav',
      taskTitle: 'Python loops practice',
      topic: 'Python loops',
      scheduledFor: new Date().toISOString(),
      language: 'English',
    },
    mockFetch
  );

  assert.equal(calls, 2);
  assert.equal(res.ok, true);
  assert.equal(res.messageId, '<msg-123>');
});

test('automationScheduler.processDueAutomations dispatches due tasks and skips future tasks', async () => {
  demoAutomationStore.clear();

  const pastIso = new Date(Date.now() - 60000).toISOString();
  const futureIso = new Date(Date.now() + 3600000).toISOString();

  const dueOnce = await createAutomation({
    supabase: null,
    studentId: 'demo-student',
    input: {
      task_title: 'Due one-time task',
      student_email: 'a@example.com',
      scheduled_for: pastIso,
      recurrence: 'once',
      demo_mode: true,
    },
  });

  const dueDaily = await createAutomation({
    supabase: null,
    studentId: 'demo-student',
    input: {
      task_title: 'Due daily task',
      student_email: 'b@example.com',
      scheduled_for: pastIso,
      recurrence: 'daily',
      demo_mode: true,
    },
  });

  const futureTask = await createAutomation({
    supabase: null,
    studentId: 'demo-student',
    input: {
      task_title: 'Future task',
      student_email: 'c@example.com',
      scheduled_for: futureIso,
      recurrence: 'once',
      demo_mode: true,
    },
  });

  const sentTitles = [];
  const summary = await processDueAutomations({
    sendEmailImpl: async ({ taskTitle }) => {
      sentTitles.push(taskTitle);
      return { ok: true, messageId: '<mock>' };
    },
  });

  assert.equal(summary.processed, 2);
  assert.equal(summary.sent, 2);
  assert.deepEqual(sentTitles, ['Due one-time task', 'Due daily task']);

  assert.equal(demoAutomationStore.get(dueOnce.id).status, 'sent');
  assert.equal(demoAutomationStore.get(dueDaily.id).status, 'scheduled');
  assert.ok(new Date(demoAutomationStore.get(dueDaily.id).scheduled_for) > new Date());
  assert.equal(demoAutomationStore.get(futureTask.id).status, 'scheduled');
});

test('HTTP /api/automations CRUD & validation flow works in Demo Mode', async () => {
  demoAutomationStore.clear();
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const createRes = await fetch(`${baseUrl}/automations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task_title: 'Revise range() examples',
        topic: 'Python loops',
        student_email: 'student@example.com',
        scheduled_for: new Date(Date.now() + 300000).toISOString(),
        recurrence: 'once',
        demo_mode: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const { automation } = await createRes.json();
    assert.equal(automation.status, 'scheduled');

    const listRes = await fetch(`${baseUrl}/automations`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.automations.length, 1);

    const cancelRes = await fetch(`${baseUrl}/automations/${automation.id}/cancel`, {
      method: 'PATCH',
    });
    assert.equal(cancelRes.status, 200);
    const cancelData = await cancelRes.json();
    assert.equal(cancelData.automation.status, 'cancelled');

    const delRes = await fetch(`${baseUrl}/automations/${automation.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
  } finally {
    server.close();
  }
});
