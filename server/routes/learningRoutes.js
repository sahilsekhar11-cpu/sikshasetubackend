import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import {
  buildExecutionPlan,
  cancelWorkflow,
  createPracticeQuizForGoal,
  demoStore,
  sanitizeQuestionsForClient,
  startLearningWorkflow,
} from '../agents/orchestrator.js';
import { evaluateDiagnosticQuiz } from '../agents/assessmentAgent.js';
import { roadmapTaskToggleSchema, startLearningSchema } from '../utils/validation.js';

const router = Router();

function isDemoGoal(req, goalId) {
  return demoStore.goals.has(goalId) || !req.supabase;
}

async function fetchOwnedGoal(req, goalId) {
  if (demoStore.goals.has(goalId)) {
    return { goal: demoStore.goals.get(goalId), isDemo: true };
  }
  if (!req.supabase) {
    return { goal: null, isDemo: true };
  }
  const { data, error } = await req.supabase
    .from('learning_goals')
    .select('*')
    .eq('id', goalId)
    .eq('student_id', req.studentId)
    .maybeSingle();

  if (error || !data) return { goal: null, isDemo: false };
  return { goal: data, isDemo: false };
}

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    if (!req.supabase) {
      const goals = Array.from(demoStore.goals.values()).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
      return res.json({ goals, demoMode: true });
    }

    const { data, error } = await req.supabase
      .from('learning_goals')
      .select('*')
      .eq('student_id', req.studentId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    res.json({ goals: data || [], demoMode: false });
  } catch (err) {
    next(err);
  }
});

router.post('/start', optionalAuth, async (req, res, next) => {
  try {
    const input = startLearningSchema.parse(req.body);

    if (!req.supabase && !input.demo_mode) {
      return res.status(401).json({
        error: 'Authentication required for live mode. Please log in or enable Hackathon Demo Mode.',
      });
    }

    const result = await startLearningWorkflow({
      supabase: input.demo_mode ? null : req.supabase,
      studentId: req.studentId || 'demo-student',
      input,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }

    let rawAssessment = null;
    if (isDemo) {
      const list = Array.from(demoStore.assessments.values())
        .filter((a) => a.learning_goal_id === goal.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      rawAssessment = list[0] || null;
    } else {
      const { data } = await req.supabase
        .from('assessments')
        .select('*')
        .eq('learning_goal_id', goal.id)
        .eq('student_id', req.studentId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      rawAssessment = data || null;
    }

    let latestAssessment = null;
    let latestEvaluation = null;
    if (rawAssessment) {
      const submitted = rawAssessment.score !== null && rawAssessment.score !== undefined;
      latestAssessment = {
        id: rawAssessment.id,
        assessment_type: rawAssessment.assessment_type,
        disclaimer: rawAssessment.feedback,
        score: rawAssessment.score,
        questions: submitted
          ? rawAssessment.questions
          : sanitizeQuestionsForClient(rawAssessment.questions),
      };
      if (submitted) {
        latestEvaluation = {
          assessmentId: rawAssessment.id,
          learningGoalId: goal.id,
          assessmentType: rawAssessment.assessment_type,
          evaluation: evaluateDiagnosticQuiz({
            questions: rawAssessment.questions,
            answers: rawAssessment.answers || {},
            subject: goal.subject,
            topic: goal.topic,
          }),
        };
      }
    }

    res.json({
      goal,
      demoMode: isDemo,
      executionPlan: buildExecutionPlan(goal.status),
      latestAssessment,
      latestEvaluation,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/status', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }
    res.json({
      id: goal.id,
      status: goal.status,
      demoMode: isDemo,
      executionPlan: buildExecutionPlan(goal.status),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/logs', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }

    if (isDemo) {
      return res.json({
        logs: demoStore.logs.get(goal.id) || [],
        executionPlan: buildExecutionPlan(goal.status),
        status: goal.status,
        demoMode: true,
      });
    }

    const { data, error } = await req.supabase
      .from('agent_logs')
      .select('*')
      .eq('learning_goal_id', goal.id)
      .eq('student_id', req.studentId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);

    res.json({
      logs: data || [],
      executionPlan: buildExecutionPlan(goal.status),
      status: goal.status,
      demoMode: false,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/resources', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }

    if (isDemo) {
      return res.json({
        resources: demoStore.resources.get(goal.id) || [],
        demoMode: true,
      });
    }

    const { data, error } = await req.supabase
      .from('resources')
      .select('*')
      .eq('learning_goal_id', goal.id)
      .eq('student_id', req.studentId)
      .order('relevance_score', { ascending: false });

    if (error) throw new Error(error.message);
    res.json({ resources: data || [], demoMode: false });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/roadmap', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }

    if (isDemo) {
      const plan = demoStore.plans.get(goal.id) || null;
      return res.json({ roadmap: plan, demoMode: true });
    }

    const { data, error } = await req.supabase
      .from('learning_plans')
      .select('*')
      .eq('learning_goal_id', goal.id)
      .eq('student_id', req.studentId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    res.json({ roadmap: data, demoMode: false });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/roadmap/task', optionalAuth, async (req, res, next) => {
  try {
    const { taskId, completed } = roadmapTaskToggleSchema.parse(req.body);
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }

    let planRecord;
    if (isDemo) {
      planRecord = demoStore.plans.get(goal.id);
    } else {
      const { data } = await req.supabase
        .from('learning_plans')
        .select('*')
        .eq('learning_goal_id', goal.id)
        .eq('student_id', req.studentId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      planRecord = data;
    }

    if (!planRecord) {
      return res.status(404).json({ error: 'Roadmap not found' });
    }

    let totalTasks = 0;
    let completedTasks = 0;
    const updatedDays = (planRecord.plan?.days || []).map((day) => {
      const tasks = (day.tasks || []).map((t) => {
        const nextTask = t.id === taskId ? { ...t, completed } : t;
        totalTasks += 1;
        if (nextTask.completed) completedTasks += 1;
        return nextTask;
      });
      return { ...day, tasks };
    });

    const updatedPlan = { ...planRecord.plan, days: updatedDays };
    const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    if (isDemo) {
      planRecord.plan = updatedPlan;
      planRecord.updated_at = new Date().toISOString();
      demoStore.plans.set(goal.id, planRecord);

      const progList = demoStore.progress.get(goal.id) || [];
      const latestScore = progList.length > 0 ? progList[progList.length - 1].score : null;
      progList.push({
        id: `${Date.now()}`,
        student_id: req.studentId || 'demo-student',
        learning_goal_id: goal.id,
        score: latestScore,
        completed_tasks: completedTasks,
        total_tasks: totalTasks,
        progress_percentage: progressPct,
        created_at: new Date().toISOString(),
      });
      demoStore.progress.set(goal.id, progList);
    } else {
      await req.supabase
        .from('learning_plans')
        .update({ plan: updatedPlan })
        .eq('id', planRecord.id)
        .eq('student_id', req.studentId);

      const { data: lastProg } = await req.supabase
        .from('student_progress')
        .select('score')
        .eq('learning_goal_id', goal.id)
        .eq('student_id', req.studentId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      await req.supabase.from('student_progress').insert({
        student_id: req.studentId,
        learning_goal_id: goal.id,
        score: lastProg?.score ?? null,
        completed_tasks: completedTasks,
        total_tasks: totalTasks,
        progress_percentage: progressPct,
      });
    }

    res.json({
      roadmap: { ...planRecord, plan: updatedPlan },
      completed_tasks: completedTasks,
      total_tasks: totalTasks,
      progress_percentage: progressPct,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/practice-quiz', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }
    const quiz = await createPracticeQuizForGoal({
      supabase: isDemo ? null : req.supabase,
      studentId: req.studentId || 'demo-student',
      goalId: goal.id,
    });
    res.status(201).json({ assessment: quiz, demoMode: isDemo });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', optionalAuth, async (req, res, next) => {
  try {
    const { goal, isDemo } = await fetchOwnedGoal(req, req.params.id);
    if (!goal) {
      return res.status(404).json({ error: 'Learning goal not found' });
    }
    const result = await cancelWorkflow({
      supabase: isDemo ? null : req.supabase,
      studentId: req.studentId || 'demo-student',
      goalId: goal.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
