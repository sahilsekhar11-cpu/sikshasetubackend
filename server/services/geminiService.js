import { GoogleGenAI } from '@google/genai';
import { logger } from '../utils/logger.js';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 60000;

let verifiedModelCache = null;

export function getConfiguredModel() {
  const envModel = process.env.GEMINI_MODEL?.trim();
  return envModel || DEFAULT_GEMINI_MODEL;
}

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function clearVerifiedModelCache() {
  verifiedModelCache = null;
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${ms}ms`);
      err.code = 'GEMINI_TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function isPermanentModelError(err) {
  const status = err?.status || err?.statusCode;
  const msg = (err?.message || '').toLowerCase();
  if (status === 404 || status === 400 || status === 401 || status === 403 || status === 429) return true;
  if (msg.includes('not found') || msg.includes('invalid api key') || msg.includes('permission') || msg.includes('rate limit') || msg.includes('quota')) {
    return true;
  }
  return false;
}

/**
 * Verifies the configured Gemini model via ai.models.get({ model }).
 * Never silently switches to another model. Reports the actual error if unavailable.
 */
export async function verifyConfiguredModel(clientOverride = null) {
  if (!isGeminiConfigured() && !clientOverride) {
    const err = new Error('GEMINI_API_KEY is not configured');
    err.code = 'MISSING_GEMINI_KEY';
    throw err;
  }

  const modelName = getConfiguredModel();
  if (verifiedModelCache === modelName && !clientOverride) {
    return { model: modelName, verified: true };
  }

  const ai = clientOverride || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  try {
    const info = await withTimeout(
      ai.models.get({ model: modelName }),
      15000,
      `Model verification (${modelName})`
    );
    if (!info) {
      throw new Error(`Model "${modelName}" returned empty metadata`);
    }
    if (!clientOverride) {
      verifiedModelCache = modelName;
    }
    return { model: modelName, verified: true, info };
  } catch (err) {
    const wrapped = new Error(`Configured Gemini model "${modelName}" is unavailable: ${err.message}`);
    wrapped.code = err.code || 'GEMINI_MODEL_UNAVAILABLE';
    wrapped.status = err.status || err.statusCode;
    throw wrapped;
  }
}

/**
 * Calls Google Gemini API via the official @google/genai SDK (Interactions API)
 * with structured JSON output and Zod validation.
 * Verifies the configured model first, enforces timeouts, and attempts at most one
 * controlled repair/regeneration on malformed AI output or transient failure.
 */
export async function generateStructuredJson({
  systemInstruction,
  prompt,
  jsonSchema,
  zodSchema,
  clientOverride = null,
}) {
  if (!isGeminiConfigured() && !clientOverride) {
    const err = new Error('GEMINI_API_KEY is not configured');
    err.code = 'MISSING_GEMINI_KEY';
    throw err;
  }

  const ai = clientOverride || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const modelName = getConfiguredModel();

  await verifyConfiguredModel(ai);

  let lastError = null;
  let currentPrompt = prompt;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await withTimeout(
        ai.interactions.create({
          model: modelName,
          input: currentPrompt,
          system_instruction: systemInstruction,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: jsonSchema,
          },
        }),
        REQUEST_TIMEOUT_MS,
        `Gemini interaction (${modelName})`
      );

      const rawText = response?.output_text;
      if (!rawText) {
        throw new Error('Gemini returned empty output_text');
      }

      const parsed = JSON.parse(rawText);
      const validated = zodSchema.parse(parsed);
      return validated;
    } catch (err) {
      lastError = err;
      logger.warn('Gemini structured generation attempt failed', {
        attempt,
        model: modelName,
        error: err.message,
      });

      if (isPermanentModelError(err) || attempt === 2) {
        break;
      }

      // Controlled repair prompt for malformed JSON or schema validation failure
      if (err instanceof SyntaxError || err?.name === 'ZodError') {
        currentPrompt = `${prompt}\n\nIMPORTANT: Your previous response was invalid JSON or failed schema validation (${err.message}). Return ONLY valid JSON matching the exact required schema.`;
      }
    }
  }

  const status = lastError?.status || lastError?.statusCode;
  const finalErr = new Error(
    status === 429
      ? `Gemini rate limit exceeded for model "${modelName}": ${lastError?.message}`
      : `Gemini generation failed for model "${modelName}": ${lastError?.message}`
  );
  finalErr.code = status === 429 ? 'GEMINI_RATE_LIMIT' : lastError?.code || 'GEMINI_GENERATION_FAILED';
  throw finalErr;
}
