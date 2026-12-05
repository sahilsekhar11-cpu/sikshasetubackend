import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getAdminClient, isSupabaseConfigured } from '../services/supabaseService.js';
import { registerSchema } from '../utils/validation.js';
import { logger } from '../utils/logger.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Please try again in a few minutes.' },
});

/**
 * Registers a student via Supabase Admin Auth (email_confirm: true) so
 * students are not blocked by Supabase's free-tier 2-emails/hour confirmation limit.
 */
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(503).json({
        error: 'Server authentication admin configuration is incomplete.',
      });
    }

    const input = registerSchema.parse(req.body);
    const admin = getAdminClient();

    const { data, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.full_name,
        education_level: input.education_level,
        preferred_language: input.preferred_language,
      },
    });

    if (error) {
      const msg = (error.message || '').toLowerCase();
      if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please log in instead.',
        });
      }
      logger.warn('Admin user creation failed', { error: error.message });
      return res.status(400).json({ error: error.message || 'Registration failed' });
    }

    if (data?.user?.id) {
      await admin
        .from('students')
        .upsert(
          {
            id: data.user.id,
            full_name: input.full_name,
            education_level: input.education_level,
            preferred_language: input.preferred_language,
          },
          { onConflict: 'id' }
        );
    }

    res.status(201).json({
      ok: true,
      user: {
        id: data.user.id,
        email: data.user.email,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
