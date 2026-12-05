const SENSITIVE_KEYS = ['apiKey', 'api_key', 'token', 'authorization', 'password', 'service_role', 'key'];

function redact(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redact);
  const copy = {};
  for (const [k, v] of Object.entries(obj)) {
    const lower = k.toLowerCase();
    if (SENSITIVE_KEYS.some((s) => lower.includes(s))) {
      copy[k] = '[REDACTED]';
    } else if (typeof v === 'object' && v !== null) {
      copy[k] = redact(v);
    } else {
      copy[k] = v;
    }
  }
  return copy;
}

export const logger = {
  info(message, meta = {}) {
    console.log(JSON.stringify({ level: 'info', ts: new Date().toISOString(), message, ...redact(meta) }));
  },
  warn(message, meta = {}) {
    console.warn(JSON.stringify({ level: 'warn', ts: new Date().toISOString(), message, ...redact(meta) }));
  },
  error(message, meta = {}) {
    console.error(JSON.stringify({ level: 'error', ts: new Date().toISOString(), message, ...redact(meta) }));
  },
};
