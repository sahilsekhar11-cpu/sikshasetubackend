import { logger } from '../utils/logger.js';

const BREVO_API_BASE = 'https://api.brevo.com/v3';
let cachedSender = null;

export function isBrevoConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim().length > 0);
}

export function clearCachedSender() {
  cachedSender = null;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function resolveBrevoSender(fetchImpl = fetch) {
  const envEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const envName = process.env.BREVO_SENDER_NAME?.trim() || 'ShikshaSetu AI';
  if (envEmail) {
    return { email: envEmail, name: envName };
  }

  if (cachedSender) return cachedSender;

  const res = await fetchImpl(`${BREVO_API_BASE}/senders`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY,
    },
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Failed to resolve Brevo sender (${res.status}): ${txt.slice(0, 120)}`);
  }

  const data = await res.json();
  const activeSender = (data?.senders || []).find((s) => s.active) || data?.senders?.[0];
  if (!activeSender?.email) {
    throw new Error('No verified sender found in Brevo account. Set BREVO_SENDER_EMAIL.');
  }

  cachedSender = { email: activeSender.email, name: envName };
  return cachedSender;
}

function buildEmailCopy({ toName, taskTitle, topic, scheduledFor, language = 'English' }) {
  const formattedTime = new Date(scheduledFor).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  if (language === 'Hindi') {
    return {
      subject: `ShikshaSetu AI रिमाइंडर: ${taskTitle}`,
      greeting: `नमस्ते ${toName || 'विद्यार्थी'},`,
      bodyLine: `यह आपके निर्धारित अध्ययन कार्य को शुरू करने का समय है:`,
      timeLabel: `निर्धारित समय: ${formattedTime}`,
      closing: 'नियमित अभ्यास से आपकी प्रगति और मजबूत होगी — ShikshaSetu AI',
    };
  }

  if (language === 'Odia') {
    return {
      subject: `ShikshaSetu AI ସ୍ମାରକ: ${taskTitle}`,
      greeting: `ନମସ୍କାର ${toName || 'ଛାତ୍ର'},`,
      bodyLine: `ଆପଣଙ୍କ ନିର୍ଦ୍ଧାରିତ ଅଧ୍ୟୟନ କାର୍ଯ୍ୟ ଆରମ୍ଭ କରିବାର ସମୟ ହୋଇଛି:`,
      timeLabel: `ନିର୍ଦ୍ଧାରିତ ସମୟ: ${formattedTime}`,
      closing: 'ନିୟମିତ ଅଭ୍ୟାସ ଆପଣଙ୍କ ପ୍ରଗତିକୁ ମଜବୁତ କରେ — ShikshaSetu AI',
    };
  }

  return {
    subject: `ShikshaSetu AI Study Reminder: ${taskTitle}`,
    greeting: `Hi ${toName || 'Student'},`,
    bodyLine: `It's time for your scheduled study task:`,
    timeLabel: `Scheduled time: ${formattedTime}`,
    closing: 'Consistent daily practice builds lasting mastery — ShikshaSetu AI',
  };
}

/**
 * Sends a transactional reminder email via Brevo API (/v3/smtp/email).
 * Retries once on transient 5xx/network errors. Never fabricates delivery.
 */
export async function sendReminderEmail(
  { toEmail, toName = 'Student', taskTitle, topic = '', scheduledFor, language = 'English' },
  fetchImpl = fetch
) {
  if (!isBrevoConfigured()) {
    const err = new Error('BREVO_API_KEY is not configured');
    err.code = 'MISSING_BREVO_KEY';
    throw err;
  }

  const sender = await resolveBrevoSender(fetchImpl);
  const copy = buildEmailCopy({ toName, taskTitle, topic, scheduledFor, language });

  const htmlContent = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="font-size: 13px; font-weight: 700; color: #4f46e5; text-transform: uppercase; letter-spacing: 0.05em;">
        ShikshaSetu AI • Automated Study Reminder
      </div>
      <p style="margin-top: 16px; font-size: 15px; color: #0f172a;">${escapeHtml(copy.greeting)}</p>
      <p style="font-size: 14px; color: #334155;">${escapeHtml(copy.bodyLine)}</p>
      <div style="margin: 16px 0; padding: 14px 16px; border-radius: 8px; background: #eef2ff; border-left: 4px solid #4f46e5;">
        <div style="font-size: 16px; font-weight: 700; color: #1e1b4b;">${escapeHtml(taskTitle)}</div>
        ${topic ? `<div style="margin-top: 4px; font-size: 13px; color: #4338ca;">Topic: ${escapeHtml(topic)}</div>` : ''}
        <div style="margin-top: 6px; font-size: 12px; color: #475569;">${escapeHtml(copy.timeLabel)}</div>
      </div>
      <p style="font-size: 12px; color: #64748b; margin-top: 20px;">${escapeHtml(copy.closing)}</p>
    </div>
  `;

  const payload = {
    sender,
    to: [{ email: toEmail, name: toName || 'Student' }],
    subject: copy.subject,
    htmlContent,
  };

  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const res = await fetchImpl(`${BREVO_API_BASE}/smtp/email`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'api-key': process.env.BREVO_API_KEY,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(`Brevo HTTP ${res.status}: ${text.slice(0, 180)}`);
        err.status = res.status;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          throw err;
        }
        throw err;
      }

      const data = await res.json();
      logger.info('Brevo reminder email sent', {
        messageId: data?.messageId || null,
        taskTitle,
      });
      return { ok: true, messageId: data?.messageId || null };
    } catch (err) {
      lastError = err;
      logger.warn('Brevo email attempt failed', { attempt, error: err.message });
      if (attempt === 2 || (err.status >= 400 && err.status < 500 && err.status !== 429)) {
        break;
      }
    }
  }

  throw lastError;
}
