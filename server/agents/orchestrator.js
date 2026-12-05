import crypto from 'node:crypto';
import { evaluateDiagnosticQuiz, generateDiagnosticQuiz } from './assessmentAgent.js';
import { discoverResources } from './researchAgent.js';
import { verifyCandidateResources } from './verificationAgent.js';
import { createLearningRoadmap } from './plannerAgent.js';
import { logger } from '../utils/logger.js';

// Active workflow abort controllers for cancellation support
const activeControllers = new Map();

// In-memory store strictly for unauthenticated Hackathon Demo Mode
// Clearly separated from Supabase persistent storage
const demoStore = {
  goals: new Map(),
  assessments: new Map(),
  resources: new Map(),
  plans: new Map(),
  logs: new Map(),
  progress: new Map(),
};

function sanitizeQuestionsForClient(questions) {
  return (questions || []).map(({ id, concept, question, options }) => ({
    id,
    concept,
    question,
    options,
  }));
}

function buildExecutionPlan(goalStatus) {
  const steps = [
    { key: 'goal', label: 'Receive & validate learning goal', agent: 'Orchestrator' },
    { key: 'assess_gen', label: 'Generate 5-question diagnostic quiz', agent: 'Assessment Agent' },
    { key: 'assess_eval', label: 'Evaluate answers & identify weak concepts', agent: 'Assessment Agent' },
    { key: 'research', label: 'Search free educational resources (Brave Search)', agent: 'Research Agent' },
    { key: 'verify', label: 'Verify resource accessibility (Playwright)', agent: 'Verification Agent' },
    { key: 'plan', label: 'Create personalized 3-day roadmap', agent: 'Learning Planner Agent' },
    { key: 'save', label: 'Save roadmap & progress to database', agent: 'Orchestrator' },
  ];

  const statusOrder = {
    pending: 0,
    assessing: 1,
    awaiting_answers: 2,
    evaluating: 2,
    researching: 3,
    verifying: 4,
    planning: 5,
    completed: 7,
    cancelled: -1,
    failed: -1,
  };

  const currentIdx = statusOrder[goalStatus] ?? 0;
  return steps.map((s, idx) => ({
    ...s,
    state:
      goalStatus === 'cancelled'
        ? 'cancelled'
        : goalStatus === 'failed'
        ? idx <= currentIdx
          ? 'failed'
          : 'pending'
        : idx < currentIdx
        ? 'completed'
        : idx === currentIdx
        ? 'in_progress'
        : 'pending',
  }));
}

async function logAgentEvent({ supabase, demoMode, studentId, goalId, entry }) {
  const durationMs = entry.duration_ms || 0;
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - durationMs);

  const record = {
    id: crypto.randomUUID(),
    student_id: studentId || 'demo-student',
    learning_goal_id: goalId,
    agent_name: entry.agent_name,
    action: entry.action,
    tool_name: entry.tool_name || null,
    input_summary: (entry.input_summary || '').slice(0, 500),
    output_summary: (entry.output_summary || '').slice(0, 500),
    status: entry.status,
    duration_ms: durationMs,
    start_time: startTime.toISOString(),
    end_time: endTime.toISOString(),
    error_message: entry.error_message || null,
    created_at: endTime.toISOString(),
  };

  if (demoMode || !supabase) {
    const existing = demoStore.logs.get(goalId) || [];
    existing.push(record);
    demoStore.logs.set(goalId, existing);
    return record;
  }

  const { error } = await supabase.from('agent_logs').insert({
    student_id: studentId,
    learning_goal_id: goalId,
    agent_name: record.agent_name,
    action: record.action,
    tool_name: record.tool_name,
    input_summary: record.input_summary,
    output_summary: record.output_summary,
    status: record.status,
    duration_ms: record.duration_ms,
    error_message: record.error_message,
  });

  if (error) {
    logger.warn('Failed to write agent_log to Supabase', { error: error.message });
  }
  return record;
}

async function updateGoalStatus({ supabase, demoMode, goalId, studentId, status }) {
  if (demoMode || !supabase) {
    const goal = demoStore.goals.get(goalId);
    if (goal) {
      goal.status = status;
      demoStore.goals.set(goalId, goal);
    }
    return;
  }

  await supabase
    .from('learning_goals')
    .update({ status })
    .eq('id', goalId)
    .eq('student_id', studentId);
}

/**
 * STEP 1 - STEP 3: Start a learning goal, validate, and ask Assessment Agent
 * to generate a 5-question diagnostic quiz.
 */
export async function startLearningWorkflow({ supabase, studentId, input }) {
  const demoMode = Boolean(input.demo_mode) || !supabase;
  const startTotal = Date.now();

  // Upsert student profile preferences if authenticated (always ensure students row exists)
  if (!demoMode && supabase && studentId) {
    const profilePatch = { id: studentId };
    if (input.full_name) profilePatch.full_name = input.full_name;
    if (input.education_level) profilePatch.education_level = input.education_level;
    if (input.preferred_language) profilePatch.preferred_language = input.preferred_language;

    await supabase
      .from('students')
      .upsert(profilePatch, { onConflict: 'id' });
  }

  let goalRecord;
  if (demoMode) {
    const id = crypto.randomUUID();
    goalRecord = {
      id,
      student_id: studentId || 'demo-student',
      subject: input.subject,
      topic: input.topic,
      learning_goal: input.learning_goal,
      weak_areas: input.weak_areas || '',
      daily_study_minutes: input.daily_study_minutes,
      preferred_language: input.preferred_language || 'English',
      education_level: input.education_level || 'High School',
      status: 'assessing',
      demo_mode: true,
      created_at: new Date().toISOString(),
    };
    demoStore.goals.set(id, goalRecord);
  } else {
    const { data, error } = await supabase
      .from('learning_goals')
      .insert({
        student_id: studentId,
        subject: input.subject,
        topic: input.topic,
        learning_goal: input.learning_goal,
        weak_areas: input.weak_areas || '',
        daily_study_minutes: input.daily_study_minutes,
        status: 'assessing',
      })
      .select()
      .single();

    if (error) throw new Error(`Failed to create learning goal: ${error.message}`);
    goalRecord = data;
  }

  await logAgentEvent({
    supabase,
    demoMode,
    studentId,
    goalId: goalRecord.id,
    entry: {
      agent_name: 'Orchestrator',
      action: 'Validate and register learning goal',
      tool_name: 'zod_validator',
      input_summary: `${input.subject}: ${input.topic} (${input.daily_study_minutes} mins/day)`,
      output_summary: demoMode
        ? 'Goal accepted in Hackathon Demo Mode'
        : 'Goal persisted to Supabase',
      status: 'success',
      duration_ms: Date.now() - startTotal,
    },
  });

  // STEP 3: Assessment Agent generates 5-question diagnostic quiz
  const quizStart = Date.now();
  let quizPayload;
  try {
    quizPayload = await generateDiagnosticQuiz({
      subject: input.subject,
      topic: input.topic,
      learningGoal: input.learning_goal,
      weakAreas: input.weak_areas,
      educationLevel: input.education_level || 'High School',
      language: input.preferred_language || 'English',
      demoMode,
    });

    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goalRecord.id,
      entry: {
        agent_name: 'Assessment Agent',
        action: 'Generate 5-question diagnostic quiz',
        tool_name: quizPayload.isFallback ? 'topic_quiz_fallback' : quizPayload.modelUsed || 'gemini',
        input_summary: `Topic: ${input.topic}, Language: ${input.preferred_language || 'English'}`,
        output_summary: quizPayload.isFallback
          ? `Used topic fallback quiz (${quizPayload.fallbackReason})`
          : `Generated 5 AI diagnostic questions via Gemini (${quizPayload.modelUsed})`,
        status: quizPayload.isFallback && !demoMode ? 'skipped' : 'success',
        duration_ms: Date.now() - quizStart,
        error_message: quizPayload.isFallback && !demoMode ? quizPayload.fallbackReason : null,
      },
    });
  } catch (err) {
    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goalRecord.id,
      entry: {
        agent_name: 'Assessment Agent',
        action: 'Generate 5-question diagnostic quiz',
        tool_name: 'gemini-3.8-flash',
        input_summary: `Topic: ${input.topic}`,
        output_summary: 'Failed to generate diagnostic quiz',
        status: 'failed',
        duration_ms: Date.now() - quizStart,
        error_message: err.message,
      },
    });
    await updateGoalStatus({ supabase, demoMode, goalId: goalRecord.id, studentId, status: 'failed' });
    throw err;
  }

  let assessmentRecord;
  if (demoMode) {
    const aId = crypto.randomUUID();
    assessmentRecord = {
      id: aId,
      student_id: studentId || 'demo-student',
      learning_goal_id: goalRecord.id,
      assessment_type: 'diagnostic',
      questions: quizPayload.questions,
      answers: null,
      score: null,
      weak_concepts: [],
      feedback: quizPayload.disclaimer,
      created_at: new Date().toISOString(),
    };
    demoStore.assessments.set(aId, assessmentRecord);
  } else {
    const { data, error } = await supabase
      .from('assessments')
      .insert({
        student_id: studentId,
        learning_goal_id: goalRecord.id,
        assessment_type: 'diagnostic',
        questions: quizPayload.questions,
        feedback: quizPayload.disclaimer,
      })
      .select()
      .single();

    if (error) throw new Error(`Failed to save assessment: ${error.message}`);
    assessmentRecord = data;
  }

  await updateGoalStatus({ supabase, demoMode, goalId: goalRecord.id, studentId, status: 'awaiting_answers' });

  return {
    goal: { ...goalRecord, status: 'awaiting_answers' },
    assessment: {
      id: assessmentRecord.id,
      assessment_type: assessmentRecord.assessment_type,
      disclaimer: quizPayload.disclaimer,
      questions: sanitizeQuestionsForClient(assessmentRecord.questions),
    },
    demoMode,
  };
}

/**
 * STEP 4 - STEP 12: Evaluate submitted quiz, then asynchronously run
 * Research Agent -> Verification Agent -> Learning Planner Agent -> Save.
 */
export async function submitAssessmentAndRunPipeline({
  supabase,
  studentId,
  assessmentId,
  answers,
  demoMode = false,
}) {
  let assessment;
  let goal;

  const isDemo = demoMode || !supabase || demoStore.assessments.has(assessmentId);

  if (isDemo) {
    assessment = demoStore.assessments.get(assessmentId);
    if (!assessment) {
      const err = new Error('Demo assessment not found');
      err.statusCode = 404;
      throw err;
    }
    goal = demoStore.goals.get(assessment.learning_goal_id);
  } else {
    const { data: aData, error: aErr } = await supabase
      .from('assessments')
      .select('*')
      .eq('id', assessmentId)
      .eq('student_id', studentId)
      .single();

    if (aErr || !aData) {
      const err = new Error('Assessment not found');
      err.statusCode = 404;
      throw err;
    }
    assessment = aData;

    const { data: gData, error: gErr } = await supabase
      .from('learning_goals')
      .select('*')
      .eq('id', assessment.learning_goal_id)
      .eq('student_id', studentId)
      .single();

    if (gErr || !gData) {
      const err = new Error('Learning goal not found');
      err.statusCode = 404;
      throw err;
    }
    goal = gData;
  }

  // Idempotency / duplicate submission guard
  if (assessment.score !== null && assessment.score !== undefined) {
    const existingEval = evaluateDiagnosticQuiz({
      questions: assessment.questions,
      answers: assessment.answers || answers,
      subject: goal?.subject,
      topic: goal?.topic,
    });
    return {
      assessmentId: assessment.id,
      learningGoalId: goal.id,
      assessmentType: assessment.assessment_type,
      evaluation: existingEval,
      alreadySubmitted: true,
      pipelineStarted: false,
    };
  }

  // STEP 4: Evaluate quiz deterministically
  await updateGoalStatus({
    supabase: isDemo ? null : supabase,
    demoMode: isDemo,
    goalId: goal.id,
    studentId,
    status: 'evaluating',
  });
  const evalStart = Date.now();
  const evaluation = evaluateDiagnosticQuiz({
    questions: assessment.questions,
    answers,
    subject: goal?.subject,
    topic: goal?.topic,
  });

  if (isDemo) {
    assessment.answers = answers;
    assessment.score = evaluation.score;
    assessment.weak_concepts = evaluation.weakConcepts;
    assessment.feedback = evaluation.feedback;
    demoStore.assessments.set(assessment.id, assessment);
  } else {
    await supabase
      .from('assessments')
      .update({
        answers,
        score: evaluation.score,
        weak_concepts: evaluation.weakConcepts,
        feedback: evaluation.feedback,
      })
      .eq('id', assessment.id)
      .eq('student_id', studentId);
  }

  await logAgentEvent({
    supabase: isDemo ? null : supabase,
    demoMode: isDemo,
    studentId,
    goalId: goal.id,
    entry: {
      agent_name: 'Assessment Agent',
      action: `Evaluate ${assessment.assessment_type} quiz`,
      tool_name: 'quizEvaluator',
      input_summary: `${Object.keys(answers).length} answers submitted`,
      output_summary: `Score: ${evaluation.score}% (${evaluation.correctCount}/${evaluation.totalQuestions}). Weak: ${
        evaluation.weakConcepts.join(', ') || 'None'
      }`,
      status: 'success',
      duration_ms: Date.now() - evalStart,
    },
  });

  // If this is a follow-up practice quiz (STEP 13), record progress & adaptive recommendation
  if (assessment.assessment_type === 'practice') {
    const existingPlan = isDemo
      ? demoStore.plans.get(goal.id)
      : (
          await supabase
            .from('learning_plans')
            .select('*')
            .eq('learning_goal_id', goal.id)
            .eq('student_id', studentId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        ).data;

    const tasks = existingPlan?.plan?.days?.flatMap((d) => d.tasks || []) || [];
    const completedCount = tasks.filter((t) => t.completed).length;
    const totalTasks = tasks.length;
    const pct = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

    if (isDemo) {
      const list = demoStore.progress.get(goal.id) || [];
      list.push({
        id: crypto.randomUUID(),
        student_id: studentId || 'demo-student',
        learning_goal_id: goal.id,
        assessment_id: assessment.id,
        score: evaluation.score,
        completed_tasks: completedCount,
        total_tasks: totalTasks,
        progress_percentage: pct,
        created_at: new Date().toISOString(),
      });
      demoStore.progress.set(goal.id, list);
    } else {
      await supabase.from('student_progress').insert({
        student_id: studentId,
        learning_goal_id: goal.id,
        assessment_id: assessment.id,
        score: evaluation.score,
        completed_tasks: completedCount,
        total_tasks: totalTasks,
        progress_percentage: pct,
      });
    }

    return {
      assessmentId: assessment.id,
      learningGoalId: goal.id,
      assessmentType: 'practice',
      evaluation,
      pipelineStarted: false,
    };
  }

  // Launch background agent pipeline for diagnostic quiz
  const controller = new AbortController();
  activeControllers.set(goal.id, controller);

  runDownstreamAgents({
    supabase: isDemo ? null : supabase,
    demoMode: isDemo,
    studentId,
    goal,
    assessmentId: assessment.id,
    evaluation,
    signal: controller.signal,
  }).catch((err) => {
    logger.error('Background agent pipeline error', { goalId: goal.id, error: err.message });
  });

  return {
    assessmentId: assessment.id,
    learningGoalId: goal.id,
    assessmentType: 'diagnostic',
    evaluation,
    pipelineStarted: true,
  };
}

async function runDownstreamAgents({
  supabase,
  demoMode,
  studentId,
  goal,
  assessmentId,
  evaluation,
  signal,
}) {
  try {
    if (signal.aborted) return;

    // STEP 5 & 6: Research Agent
    await updateGoalStatus({ supabase, demoMode, goalId: goal.id, studentId, status: 'researching' });
    const researchStart = Date.now();
    const researchRes = await discoverResources({
      subject: goal.subject,
      topic: goal.topic,
      weakConcepts: evaluation.weakConcepts,
      demoMode,
    });

    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goal.id,
      entry: {
        agent_name: 'Research Agent',
        action: 'Discover free educational resources',
        tool_name: researchRes.isDemo ? 'demo_resource_fallback' : 'brave_search_api',
        input_summary: `Query: "${researchRes.query}"`,
        output_summary:
          researchRes.apiStatus === 'success'
            ? `Discovered ${researchRes.resources.length} candidate resources via Brave Search`
            : `Fallback used (${researchRes.apiStatus}): ${researchRes.error || 'Demo mode'}`,
        status:
          researchRes.apiStatus === 'success' || researchRes.apiStatus === 'demo'
            ? 'success'
            : 'skipped',
        duration_ms: Date.now() - researchStart,
        error_message: researchRes.error,
      },
    });

    if (signal.aborted) {
      await handleCancelled({ supabase, demoMode, studentId, goalId: goal.id });
      return;
    }

    // STEP 7 & 8: Verification Agent
    await updateGoalStatus({ supabase, demoMode, goalId: goal.id, studentId, status: 'verifying' });
    const verifyStart = Date.now();
    const verifyRes = await verifyCandidateResources({
      resources: researchRes.resources,
      demoMode,
      signal,
    });

    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goal.id,
      entry: {
        agent_name: 'Verification Agent',
        action: 'Verify educational resource URLs',
        tool_name: verifyRes.isDemo ? 'demo_verification_simulated' : 'playwright_chromium',
        input_summary: `Checking ${researchRes.resources.length} candidate URLs`,
        output_summary: verifyRes.error
          ? verifyRes.error
          : `Verified: ${verifyRes.verified.length}, Unavailable/Blocked/Skipped: ${verifyRes.unavailable.length}`,
        status: verifyRes.error ? 'failed' : 'success',
        duration_ms: Date.now() - verifyStart,
        error_message: verifyRes.error || null,
      },
    });

    // Save resources to DB
    const allResources = verifyRes.all || [];
    if (allResources.length > 0) {
      if (demoMode || !supabase) {
        demoStore.resources.set(
          goal.id,
          allResources.map((r) => ({
            id: crypto.randomUUID(),
            student_id: studentId || 'demo-student',
            learning_goal_id: goal.id,
            title: r.title,
            url: r.url,
            description: r.description || '',
            source_domain: r.source_domain,
            verification_status: r.verification_status || 'pending',
            relevance_score: r.relevance_score || 0.5,
            verification_note: r.verification_note || '',
            created_at: new Date().toISOString(),
          }))
        );
      } else {
        await supabase.from('resources').insert(
          allResources.map((r) => ({
            student_id: studentId,
            learning_goal_id: goal.id,
            title: r.title,
            url: r.url,
            description: r.description || '',
            source_domain: r.source_domain,
            verification_status: r.verification_status || 'pending',
            relevance_score: r.relevance_score || 0.5,
          }))
        );
      }
    }

    if (signal.aborted) {
      await handleCancelled({ supabase, demoMode, studentId, goalId: goal.id });
      return;
    }

    // STEP 9 & 10: Learning Planner Agent
    await updateGoalStatus({ supabase, demoMode, goalId: goal.id, studentId, status: 'planning' });
    const planStart = Date.now();

    let studentProfile = {
      full_name: 'Student',
      education_level: goal.education_level || 'High School',
      preferred_language: goal.preferred_language || 'English',
    };
    if (!demoMode && supabase && studentId) {
      const { data: sData } = await supabase
        .from('students')
        .select('*')
        .eq('id', studentId)
        .maybeSingle();
      if (sData) studentProfile = sData;
    }

    const planPayload = await createLearningRoadmap({
      studentProfile,
      learningGoal: goal.learning_goal,
      topic: goal.topic,
      subject: goal.subject,
      assessmentResult: evaluation,
      verifiedResources: verifyRes.verified,
      dailyStudyMinutes: goal.daily_study_minutes,
      language: studentProfile.preferred_language || 'English',
      demoMode,
    });

    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goal.id,
      entry: {
        agent_name: 'Learning Planner Agent',
        action: 'Generate 3-day personalized roadmap',
        tool_name: planPayload.isFallback
          ? 'deterministic_fallback_planner'
          : planPayload.modelUsed || 'gemini',
        input_summary: `Score: ${evaluation.score}%, ${goal.daily_study_minutes} mins/day, ${verifyRes.verified.length} verified resources`,
        output_summary: planPayload.isFallback
          ? `Created 3-day roadmap using deterministic fallback (${planPayload.fallbackReason || 'Demo mode'})`
          : `Created 3-day AI personalized roadmap via Gemini (${planPayload.modelUsed})`,
        status: planPayload.isFallback && !demoMode ? 'skipped' : 'success',
        duration_ms: Date.now() - planStart,
        error_message: planPayload.isFallback && !demoMode ? planPayload.fallbackReason || null : null,
      },
    });

    // STEP 11: Save learning_plans and initial student_progress
    const saveStart = Date.now();
    const totalTasks = planPayload.days.reduce((acc, d) => acc + (d.tasks?.length || 0), 0);

    if (demoMode || !supabase) {
      demoStore.plans.set(goal.id, {
        id: crypto.randomUUID(),
        student_id: studentId || 'demo-student',
        learning_goal_id: goal.id,
        plan: planPayload,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      demoStore.progress.set(goal.id, [
        {
          id: crypto.randomUUID(),
          student_id: studentId || 'demo-student',
          learning_goal_id: goal.id,
          assessment_id: assessmentId,
          score: evaluation.score,
          completed_tasks: 0,
          total_tasks: totalTasks,
          progress_percentage: 0,
          created_at: new Date().toISOString(),
        },
      ]);
    } else {
      await supabase.from('learning_plans').insert({
        student_id: studentId,
        learning_goal_id: goal.id,
        plan: planPayload,
        status: 'active',
      });
      await supabase.from('student_progress').insert({
        student_id: studentId,
        learning_goal_id: goal.id,
        assessment_id: assessmentId,
        score: evaluation.score,
        completed_tasks: 0,
        total_tasks: totalTasks,
        progress_percentage: 0,
      });
    }

    await updateGoalStatus({ supabase, demoMode, goalId: goal.id, studentId, status: 'completed' });
    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goal.id,
      entry: {
        agent_name: 'Orchestrator',
        action: 'Persist roadmap and initial progress',
        tool_name: demoMode ? 'demo_memory_store' : 'supabase_postgres',
        input_summary: `${totalTasks} roadmap tasks`,
        output_summary: 'Roadmap ready for student',
        status: 'success',
        duration_ms: Date.now() - saveStart,
      },
    });
  } catch (err) {
    logger.error('Downstream agent pipeline failed', { goalId: goal.id, error: err.message });
    await updateGoalStatus({ supabase, demoMode, goalId: goal.id, studentId, status: 'failed' });
    await logAgentEvent({
      supabase,
      demoMode,
      studentId,
      goalId: goal.id,
      entry: {
        agent_name: 'Orchestrator',
        action: 'Pipeline execution',
        tool_name: 'orchestrator',
        input_summary: `Goal ${goal.id}`,
        output_summary: 'Workflow failed',
        status: 'failed',
        duration_ms: 0,
        error_message: err.message,
      },
    });
  } finally {
    activeControllers.delete(goal.id);
  }
}

async function handleCancelled({ supabase, demoMode, studentId, goalId }) {
  await updateGoalStatus({ supabase, demoMode, goalId, studentId, status: 'cancelled' });
  await logAgentEvent({
    supabase,
    demoMode,
    studentId,
    goalId,
    entry: {
      agent_name: 'Orchestrator',
      action: 'Workflow cancelled by student',
      tool_name: 'abort_controller',
      input_summary: `Goal ${goalId}`,
      output_summary: 'Stopped remaining agents',
      status: 'cancelled',
      duration_ms: 0,
    },
  });
}

export async function cancelWorkflow({ supabase, studentId, goalId }) {
  const controller = activeControllers.get(goalId);
  if (controller) {
    controller.abort();
  }
  const isDemo = !supabase || demoStore.goals.has(goalId);
  await handleCancelled({ supabase: isDemo ? null : supabase, demoMode: isDemo, studentId, goalId });
  return { cancelled: true, goalId };
}

export async function createPracticeQuizForGoal({ supabase, studentId, goalId }) {
  const isDemo = !supabase || demoStore.goals.has(goalId);
  let goal;
  if (isDemo) {
    goal = demoStore.goals.get(goalId);
  } else {
    const { data } = await supabase
      .from('learning_goals')
      .select('*')
      .eq('id', goalId)
      .eq('student_id', studentId)
      .single();
    goal = data;
  }

  if (!goal) {
    const err = new Error('Learning goal not found');
    err.statusCode = 404;
    throw err;
  }

  const quizPayload = await generateDiagnosticQuiz({
    subject: goal.subject,
    topic: goal.topic,
    learningGoal: `${goal.learning_goal} (Follow-up practice check)`,
    weakAreas: goal.weak_areas,
    educationLevel: goal.education_level || 'High School',
    language: goal.preferred_language || 'English',
    demoMode: isDemo,
  });

  if (isDemo) {
    const id = crypto.randomUUID();
    const record = {
      id,
      student_id: studentId || 'demo-student',
      learning_goal_id: goal.id,
      assessment_type: 'practice',
      questions: quizPayload.questions,
      answers: null,
      score: null,
      weak_concepts: [],
      feedback: quizPayload.disclaimer,
      created_at: new Date().toISOString(),
    };
    demoStore.assessments.set(id, record);
    return {
      id: record.id,
      assessment_type: 'practice',
      disclaimer: quizPayload.disclaimer,
      questions: sanitizeQuestionsForClient(record.questions),
    };
  }

  const { data, error } = await supabase
    .from('assessments')
    .insert({
      student_id: studentId,
      learning_goal_id: goal.id,
      assessment_type: 'practice',
      questions: quizPayload.questions,
      feedback: quizPayload.disclaimer,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return {
    id: data.id,
    assessment_type: 'practice',
    disclaimer: quizPayload.disclaimer,
    questions: sanitizeQuestionsForClient(data.questions),
  };
}

export { demoStore, buildExecutionPlan, sanitizeQuestionsForClient };
