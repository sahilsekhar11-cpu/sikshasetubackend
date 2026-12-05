import crypto from 'node:crypto';
import { getAdminClient, isSupabaseConfigured } from './supabaseService.js';
import { isBrevoConfigured, sendReminderEmail } from './brevoService.js';
import { logger } from '../utils/logger.js';

// In-memory store for Demo Mode automations
export const demoAutomationStore = new Map();

let schedulerTimer = null;
let isTickRunning = false;

function mapMissingTableError(error) {
  const msg = error?.message || '';
  if (msg.includes('task_automations') && (msg.includes('schema cache') || msg.includes('does not exist'))) {
    const err = new Error(
      'The task_automations table is missing in Supabase. Run server/supabase/migrations/004_task_automations.sql in your Supabase SQL Editor.'
    );
    err.statusCode = 503;
    err.code = 'AUTOMATION_TABLE_MISSING';
    return err;
  }
  return new Error(msg);
}

export async function listAutomations({ supabase, studentId }) {
  if (!supabase) {
    return Array.from(demoAutomationStore.values()).sort(
      (a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for)
    );
  }

  const { data, error } = await supabase
    .from('task_automations')
    .select('*')
    .eq('student_id', studentId)
    .order('scheduled_for', { ascending: true });

  if (error) throw mapMissingTableError(error);
  return data || [];
}

export async function createAutomation({ supabase, studentId, input, language = 'English' }) {
  const isDemo = Boolean(input.demo_mode) || !supabase;

  if (isDemo) {
    const id = crypto.randomUUID();
    const record = {
      id,
      student_id: studentId || 'demo-student',
      learning_goal_id: input.learning_goal_id || null,
      task_title: input.task_title,
      topic: input.topic || '',
      student_email: input.student_email,
      scheduled_for: new Date(input.scheduled_for).toISOString(),
      recurrence: input.recurrence || 'once',
      language,
      status: 'scheduled',
      last_sent_at: null,
      error_message: null,
      demo_mode: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    demoAutomationStore.set(id, record);
    return record;
  }

  // Ensure parent students row exists before inserting task_automations
  await supabase
    .from('students')
    .upsert({ id: studentId }, { onConflict: 'id', ignoreDuplicates: true });

  const { data, error } = await supabase
    .from('task_automations')
    .insert({
      student_id: studentId,
      learning_goal_id: input.learning_goal_id || null,
      task_title: input.task_title,
      topic: input.topic || '',
      student_email: input.student_email,
      scheduled_for: new Date(input.scheduled_for).toISOString(),
      recurrence: input.recurrence || 'once',
      status: 'scheduled',
    })
    .select()
    .single();

  if (error) throw mapMissingTableError(error);
  return data;
}

export async function cancelAutomation({ supabase, studentId, automationId }) {
  if (demoAutomationStore.has(automationId) || !supabase) {
    const item = demoAutomationStore.get(automationId);
    if (!item) {
      const err = new Error('Automation not found');
      err.statusCode = 404;
      throw err;
    }
    item.status = 'cancelled';
    item.updated_at = new Date().toISOString();
    demoAutomationStore.set(automationId, item);
    return item;
  }

  const { data, error } = await supabase
    .from('task_automations')
    .update({ status: 'cancelled' })
    .eq('id', automationId)
    .eq('student_id', studentId)
    .select()
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) {
    const err = new Error('Automation not found');
    err.statusCode = 404;
    throw err;
  }
  return data;
}

export async function deleteAutomation({ supabase, studentId, automationId }) {
  if (demoAutomationStore.has(automationId) || !supabase) {
    const existed = demoAutomationStore.delete(automationId);
    if (!existed) {
      const err = new Error('Automation not found');
      err.statusCode = 404;
      throw err;
    }
    return { deleted: true, id: automationId };
  }

  const { error } = await supabase
    .from('task_automations')
    .delete()
    .eq('id', automationId)
    .eq('student_id', studentId);

  if (error) throw new Error(error.message);
  return { deleted: true, id: automationId };
}

export async function sendAutomationNow({
  supabase,
  studentId,
  automationId,
  sendEmailImpl = sendReminderEmail,
}) {
  let item;
  const isDemo = demoAutomationStore.has(automationId) || !supabase;

  if (isDemo) {
    item = demoAutomationStore.get(automationId);
  } else {
    const { data, error } = await supabase
      .from('task_automations')
      .select('*')
      .eq('id', automationId)
      .eq('student_id', studentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    item = data;
  }

  if (!item) {
    const err = new Error('Automation not found');
    err.statusCode = 404;
    throw err;
  }

  const nowIso = new Date().toISOString();
  try {
    const emailRes = await sendEmailImpl({
      toEmail: item.student_email,
      taskTitle: item.task_title,
      topic: item.topic,
      scheduledFor: item.scheduled_for,
      language: item.language || 'English',
    });

    const nextSchedule =
      item.recurrence === 'daily'
        ? new Date(Math.max(Date.now(), new Date(item.scheduled_for).getTime()) + 86400000).toISOString()
        : item.scheduled_for;
    const nextStatus = item.recurrence === 'daily' ? 'scheduled' : 'sent';

    if (isDemo) {
      item.status = nextStatus;
      item.scheduled_for = nextSchedule;
      item.last_sent_at = nowIso;
      item.error_message = null;
      item.updated_at = nowIso;
      demoAutomationStore.set(item.id, item);
      return { automation: item, messageId: emailRes.messageId };
    }

    const { data: updated, error: updErr } = await supabase
      .from('task_automations')
      .update({
        status: nextStatus,
        scheduled_for: nextSchedule,
        last_sent_at: nowIso,
        error_message: null,
      })
      .eq('id', item.id)
      .eq('student_id', studentId)
      .select()
      .single();

    if (updErr) throw new Error(updErr.message);
    return { automation: updated, messageId: emailRes.messageId };
  } catch (err) {
    if (isDemo) {
      item.status = 'failed';
      item.error_message = err.message;
      item.updated_at = nowIso;
      demoAutomationStore.set(item.id, item);
    } else {
      await supabase
        .from('task_automations')
        .update({ status: 'failed', error_message: err.message })
        .eq('id', item.id)
        .eq('student_id', studentId);
    }
    throw err;
  }
}

/**
 * Checks all due scheduled tasks (scheduled_for <= now) and dispatches Brevo email reminders.
 */
export async function processDueAutomations({ sendEmailImpl = sendReminderEmail } = {}) {
  if (isTickRunning) return { processed: 0, skippedOverlap: true };
  isTickRunning = true;

  let processed = 0;
  let sent = 0;
  let failed = 0;

  try {
    const now = new Date();
    const nowIso = now.toISOString();

    // 1. Process Demo Mode scheduled tasks
    for (const item of demoAutomationStore.values()) {
      if (item.status !== 'scheduled') continue;
      if (new Date(item.scheduled_for) > now) continue;

      processed += 1;
      try {
        await sendEmailImpl({
          toEmail: item.student_email,
          taskTitle: item.task_title,
          topic: item.topic,
          scheduledFor: item.scheduled_for,
          language: item.language || 'English',
        });

        if (item.recurrence === 'daily') {
          item.scheduled_for = new Date(new Date(item.scheduled_for).getTime() + 86400000).toISOString();
          item.status = 'scheduled';
        } else {
          item.status = 'sent';
        }
        item.last_sent_at = nowIso;
        item.error_message = null;
        item.updated_at = nowIso;
        demoAutomationStore.set(item.id, item);
        sent += 1;
      } catch (err) {
        item.status = 'failed';
        item.error_message = err.message;
        item.updated_at = nowIso;
        demoAutomationStore.set(item.id, item);
        failed += 1;
      }
    }

    // 2. Process Supabase scheduled tasks using trusted admin client
    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const admin = getAdminClient();
        const { data: dueRows, error } = await admin
          .from('task_automations')
          .select('*, students(full_name, preferred_language)')
          .eq('status', 'scheduled')
          .lte('scheduled_for', nowIso)
          .limit(25);

        if (error) {
          // Table might not exist yet before SQL migration is run; log quietly
          if (!error.message.includes('schema cache') && !error.message.includes('does not exist')) {
            logger.warn('Scheduler Supabase query error', { error: error.message });
          }
        } else if (dueRows?.length) {
          for (const row of dueRows) {
            processed += 1;
            try {
              await sendEmailImpl({
                toEmail: row.student_email,
                toName: row.students?.full_name || 'Student',
                taskTitle: row.task_title,
                topic: row.topic,
                scheduledFor: row.scheduled_for,
                language: row.students?.preferred_language || 'English',
              });

              const nextSchedule =
                row.recurrence === 'daily'
                  ? new Date(new Date(row.scheduled_for).getTime() + 86400000).toISOString()
                  : row.scheduled_for;

              await admin
                .from('task_automations')
                .update({
                  status: row.recurrence === 'daily' ? 'scheduled' : 'sent',
                  scheduled_for: nextSchedule,
                  last_sent_at: nowIso,
                  error_message: null,
                })
                .eq('id', row.id);
              sent += 1;
            } catch (err) {
              await admin
                .from('task_automations')
                .update({ status: 'failed', error_message: err.message })
                .eq('id', row.id);
              failed += 1;
            }
          }
        }
      } catch (err) {
        logger.warn('Automation scheduler Supabase pass failed', { error: err.message });
      }
    }

    return { processed, sent, failed };
  } finally {
    isTickRunning = false;
  }
}

export function startAutomationScheduler(intervalMs = 15000) {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    if (!isBrevoConfigured()) return;
    processDueAutomations().catch((err) => {
      logger.error('Automation scheduler tick failed', { error: err.message });
    });
  }, intervalMs);
  schedulerTimer.unref?.();
  logger.info('Task automation Brevo scheduler started', { intervalMs });
}

export function stopAutomationScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
