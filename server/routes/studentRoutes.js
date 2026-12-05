import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { studentProfileUpdateSchema } from '../utils/validation.js';

const router = Router();

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { data, error } = await req.supabase
      .from('students')
      .select('*')
      .eq('id', req.studentId)
      .maybeSingle();

    if (error) throw new Error(error.message);

    res.json({
      student: data || {
        id: req.studentId,
        full_name: req.user?.user_metadata?.full_name || 'Student',
        education_level: req.user?.user_metadata?.education_level || 'High School',
        preferred_language: req.user?.user_metadata?.preferred_language || 'English',
      },
      email: req.user?.email || null,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/me', requireAuth, async (req, res, next) => {
  try {
    const parsed = studentProfileUpdateSchema.parse(req.body);
    const { data, error } = await req.supabase
      .from('students')
      .upsert(
        {
          id: req.studentId,
          full_name: parsed.full_name,
          education_level: parsed.education_level,
          preferred_language: parsed.preferred_language,
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (error) throw new Error(error.message);
    res.json({ student: data });
  } catch (err) {
    next(err);
  }
});

export default router;
