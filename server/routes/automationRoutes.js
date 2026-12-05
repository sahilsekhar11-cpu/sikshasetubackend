import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import {
  cancelAutomation,
  createAutomation,
  deleteAutomation,
  listAutomations,
  processDueAutomations,
  sendAutomationNow,
} from '../services/automationScheduler.js';
import { isBrevoConfigured } from '../services/brevoService.js';
import { createAutomationSchema } from '../utils/validation.js';

const router = Router();

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const automations = await listAutomations({
      supabase: req.supabase,
      studentId: req.studentId || 'demo-student',
    });
    res.json({
      automations,
      brevoConfigured: isBrevoConfigured(),
      demoMode: !req.supabase,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', optionalAuth, async (req, res, next) => {
  try {
    const input = createAutomationSchema.parse(req.body);
    if (!req.supabase && !input.demo_mode) {
      return res.status(401).json({
        error: 'Authentication required to save task automations. Log in or enable Demo Mode.',
      });
    }

    const automation = await createAutomation({
      supabase: input.demo_mode ? null : req.supabase,
      studentId: req.studentId || 'demo-student',
      input,
      language: input.language,
    });

    res.status(201).json({ automation });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/send-now', optionalAuth, async (req, res, next) => {
  try {
    const result = await sendAutomationNow({
      supabase: req.supabase,
      studentId: req.studentId || 'demo-student',
      automationId: req.params.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/process-due', optionalAuth, async (_req, res, next) => {
  try {
    const summary = await processDueAutomations();
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/cancel', optionalAuth, async (req, res, next) => {
  try {
    const automation = await cancelAutomation({
      supabase: req.supabase,
      studentId: req.studentId || 'demo-student',
      automationId: req.params.id,
    });
    res.json({ automation });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', optionalAuth, async (req, res, next) => {
  try {
    const result = await deleteAutomation({
      supabase: req.supabase,
      studentId: req.studentId || 'demo-student',
      automationId: req.params.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
