import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import {
  demoStore,
  sanitizeQuestionsForClient,
  submitAssessmentAndRunPipeline,
} from '../agents/orchestrator.js';
import { submitQuizSchema } from '../utils/validation.js';

const router = Router();

router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const assessmentId = req.params.id;
    let assessment;
    let isDemo = false;

    if (demoStore.assessments.has(assessmentId)) {
      assessment = demoStore.assessments.get(assessmentId);
      isDemo = true;
    } else if (req.supabase) {
      const { data, error } = await req.supabase
        .from('assessments')
        .select('*')
        .eq('id', assessmentId)
        .eq('student_id', req.studentId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      assessment = data;
    }

    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    const alreadySubmitted = assessment.score !== null && assessment.score !== undefined;

    res.json({
      assessment: {
        id: assessment.id,
        learning_goal_id: assessment.learning_goal_id,
        assessment_type: assessment.assessment_type,
        score: assessment.score,
        weak_concepts: assessment.weak_concepts,
        feedback: assessment.feedback,
        // Never expose correct answers before submission
        questions: alreadySubmitted
          ? assessment.questions
          : sanitizeQuestionsForClient(assessment.questions),
        answers: assessment.answers,
        created_at: assessment.created_at,
      },
      demoMode: isDemo,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/submit', optionalAuth, async (req, res, next) => {
  try {
    const parsed = submitQuizSchema.parse(req.body);
    const assessmentId = req.params.id;

    if (!req.supabase && !demoStore.assessments.has(assessmentId) && !parsed.demo_mode) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const result = await submitAssessmentAndRunPipeline({
      supabase: req.supabase,
      studentId: req.studentId || 'demo-student',
      assessmentId,
      answers: parsed.answers,
      demoMode: parsed.demo_mode || demoStore.assessments.has(assessmentId),
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
