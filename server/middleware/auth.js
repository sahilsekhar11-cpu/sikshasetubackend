import { createUserClient, isSupabaseConfigured, verifyAccessToken } from '../services/supabaseService.js';

/**
 * Verifies the Bearer JWT via Supabase Auth, attaches `req.user`, `req.studentId`,
 * `req.accessToken`, and a user-scoped `req.supabase` client (enforcing RLS).
 * Never trusts a student_id supplied by the browser.
 */
export async function requireAuth(req, res, next) {
  try {
    if (!isSupabaseConfigured()) {
      return res.status(503).json({
        error: 'Supabase is not configured on the server. Use Hackathon Demo Mode or configure SUPABASE_URL and SUPABASE_ANON_KEY.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const user = await verifyAccessToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session token. Please log in again.' });
    }

    req.user = user;
    req.studentId = user.id;
    req.accessToken = token;
    req.supabase = createUserClient(token);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Optional auth middleware for endpoints that also support unauthenticated Hackathon Demo Mode.
 */
export async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (token && isSupabaseConfigured()) {
      const user = await verifyAccessToken(token);
      if (user) {
        req.user = user;
        req.studentId = user.id;
        req.accessToken = token;
        req.supabase = createUserClient(token);
      }
    }
    next();
  } catch {
    next();
  }
}
