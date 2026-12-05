import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { demoStore } from '../agents/orchestrator.js';

const router = Router();

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    if (!req.supabase) {
      const progressEntries = Array.from(demoStore.progress.values()).flat();
      const assessments = Array.from(demoStore.assessments.values()).filter((a) => a.score !== null);
      const resources = Array.from(demoStore.resources.values()).flat();
      const goals = Array.from(demoStore.goals.values());

      return res.json({
        demoMode: true,
        progress: progressEntries,
        assessments: assessments.map((a) => ({
          id: a.id,
          learning_goal_id: a.learning_goal_id,
          assessment_type: a.assessment_type,
          score: a.score,
          weak_concepts: a.weak_concepts,
          feedback: a.feedback,
          created_at: a.created_at,
        })),
        metrics: {
          goalsCount: goals.length,
          completedGoals: goals.filter((g) => g.status === 'ready' || g.status === 'completed').length,
          resourcesDiscovered: resources.length,
          resourcesVerified: resources.filter((r) => r.verification_status === 'verified').length,
          latestProgressPct:
            progressEntries.length > 0
              ? progressEntries[progressEntries.length - 1].progress_percentage
              : 0,
        },
      });
    }

    const [progressRes, assessRes, resourcesRes, goalsRes] = await Promise.all([
      req.supabase
        .from('student_progress')
        .select('*')
        .eq('student_id', req.studentId)
        .order('created_at', { ascending: true }),
      req.supabase
        .from('assessments')
        .select('id, learning_goal_id, assessment_type, score, weak_concepts, feedback, created_at')
        .eq('student_id', req.studentId)
        .not('score', 'is', null)
        .order('created_at', { ascending: true }),
      req.supabase
        .from('resources')
        .select('id, verification_status')
        .eq('student_id', req.studentId),
      req.supabase
        .from('learning_goals')
        .select('id, status')
        .eq('student_id', req.studentId),
    ]);

    const progress = progressRes.data || [];
    const assessments = assessRes.data || [];
    const resources = resourcesRes.data || [];
    const goals = goalsRes.data || [];

    res.json({
      demoMode: false,
      progress,
      assessments,
      metrics: {
        goalsCount: goals.length,
        completedGoals: goals.filter((g) => g.status === 'ready' || g.status === 'completed').length,
        resourcesDiscovered: resources.length,
        resourcesVerified: resources.filter((r) => r.verification_status === 'verified').length,
        latestProgressPct:
          progress.length > 0 ? progress[progress.length - 1].progress_percentage : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
