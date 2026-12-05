import { generateStructuredJson, getConfiguredModel, isGeminiConfigured } from '../services/geminiService.js';
import { learningPlanResponseSchema } from '../utils/validation.js';
import { logger } from '../utils/logger.js';

const PLAN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    heuristicUsed: { type: 'string' },
    languageNote: { type: 'string' },
    days: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          day: { type: 'integer', minimum: 1, maximum: 3 },
          title: { type: 'string' },
          objective: { type: 'string' },
          estimatedMinutes: { type: 'integer', minimum: 10, maximum: 600 },
          tasks: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                durationMinutes: { type: 'integer', minimum: 5, maximum: 300 },
                completed: { type: 'boolean' },
                why: { type: 'string' },
                resourceUrl: { type: 'string' },
                resourceTitle: { type: 'string' },
              },
              required: ['id', 'title', 'durationMinutes', 'completed', 'why'],
            },
          },
          practiceExercise: { type: 'string' },
          revisionActivity: { type: 'string' },
        },
        required: ['day', 'title', 'objective', 'estimatedMinutes', 'tasks', 'practiceExercise', 'revisionActivity'],
      },
    },
  },
  required: ['summary', 'heuristicUsed', 'days'],
};

function buildFallbackPlan({ topic, dailyStudyMinutes, assessmentResult, verifiedResources }) {
  const mins = Number(dailyStudyMinutes) || 60;
  const half = Math.max(15, Math.round(mins * 0.4));
  const rest = Math.max(15, mins - half);
  const weakList = assessmentResult?.weakConcepts?.length
    ? assessmentResult.weakConcepts.join(', ')
    : topic;
  const topRes = verifiedResources?.[0] || {
    title: 'Free Educational Reference',
    url: 'https://www.khanacademy.org/',
  };

  return {
    isFallback: true,
    summary: `[FALLBACK PLAN] 3-Day Personalized Roadmap for ${topic} (${mins} mins/day)`,
    heuristicUsed:
      assessmentResult?.feedback ||
      'Adjustable learning rule: Below 60% -> foundational revision; 60-79% -> extra practice; 80%+ -> advance.',
    languageNote: 'Generated using deterministic fallback planner because Gemini API was unavailable or Demo Mode is active.',
    days: [
      {
        day: 1,
        title: `Build Foundations in ${topic}`,
        objective: `Understand core concepts and address: ${weakList}.`,
        estimatedMinutes: mins,
        tasks: [
          {
            id: 'day1-task1',
            title: `Study beginner explanation for ${topic}`,
            durationMinutes: half,
            completed: false,
            why: 'Establishes clear mental models before solving exercises.',
            resourceUrl: topRes.url,
            resourceTitle: topRes.title,
          },
          {
            id: 'day1-task2',
            title: 'Complete 5 foundational guided examples',
            durationMinutes: rest,
            completed: false,
            why: 'Immediate hands-on practice turns passive reading into recall.',
            resourceUrl: '',
            resourceTitle: '',
          },
        ],
        practiceExercise: `Write or solve 5 short problems focusing on ${weakList}.`,
        revisionActivity: 'Summarize the 3 key rules you learned today in your own words.',
      },
      {
        day: 2,
        title: `Guided Practice on ${weakList}`,
        objective: 'Strengthen weak areas with step-by-step problem solving.',
        estimatedMinutes: mins,
        tasks: [
          {
            id: 'day2-task1',
            title: `Review worked examples for ${weakList}`,
            durationMinutes: half,
            completed: false,
            why: 'Targets the specific concepts missed in your diagnostic check.',
            resourceUrl: verifiedResources?.[1]?.url || topRes.url,
            resourceTitle: verifiedResources?.[1]?.title || topRes.title,
          },
          {
            id: 'day2-task2',
            title: 'Solve 5 medium-difficulty practice problems',
            durationMinutes: rest,
            completed: false,
            why: 'Builds confidence and reduces common mistakes.',
            resourceUrl: '',
            resourceTitle: '',
          },
        ],
        practiceExercise: 'Trace through 3 examples step by step without looking at the solution.',
        revisionActivity: 'List any tricky edge cases you encountered.',
      },
      {
        day: 3,
        title: 'Consolidation, Revision & Progress Check',
        objective: 'Revise all concepts and measure improvement with a practice quiz.',
        estimatedMinutes: mins,
        tasks: [
          {
            id: 'day3-task1',
            title: 'Revise Day 1 & Day 2 notes and mistakes',
            durationMinutes: half,
            completed: false,
            why: 'Spaced revision improves long-term retention.',
            resourceUrl: '',
            resourceTitle: '',
          },
          {
            id: 'day3-task2',
            title: 'Complete a 5-question practice quiz in ShikshaSetu',
            durationMinutes: rest,
            completed: false,
            why: 'Checks your updated score so the planner can adapt your next steps.',
            resourceUrl: '',
            resourceTitle: '',
          },
        ],
        practiceExercise: 'Take the Practice Quiz in the Learning Roadmap tab.',
        revisionActivity: 'Review your quiz breakdown and celebrate progress!',
      },
    ],
  };
}

export async function createLearningRoadmap({
  studentProfile,
  learningGoal,
  topic,
  subject,
  assessmentResult,
  verifiedResources = [],
  dailyStudyMinutes = 60,
  language = 'English',
  demoMode = false,
}) {
  if (demoMode || !isGeminiConfigured()) {
    return buildFallbackPlan({
      topic,
      dailyStudyMinutes,
      assessmentResult,
      verifiedResources,
    });
  }

  const systemInstruction = [
    'You are the Learning Planner Agent for ShikshaSetu AI.',
    'Create a practical, encouraging 3-day personalized learning roadmap.',
    `Write explanations and task descriptions in ${language}, keeping technical terms, resource titles, and URLs unchanged.`,
    'If a translation is uncertain, keep the English technical term in parentheses.',
    'Apply these transparent adjustable heuristics: Below 60% -> foundational revision; 60-79% -> additional practice; 80%+ -> progress to next concept.',
    'Clearly note that these are adjustable product heuristics, not scientifically validated thresholds.',
  ].join(' ');

  const resourceLines =
    verifiedResources.length > 0
      ? verifiedResources
          .slice(0, 4)
          .map((r) => `- ${r.title} (${r.url})`)
          .join('\n')
      : 'No live verified URLs were available; recommend self-contained exercises.';

  const prompt = [
    `Student: ${studentProfile?.full_name || 'Student'} (${studentProfile?.education_level || 'High School'})`,
    `Subject: ${subject} | Topic: ${topic}`,
    `Learning Goal: ${learningGoal}`,
    `Daily Study Time: ${dailyStudyMinutes} minutes`,
    `Diagnostic Score: ${assessmentResult?.score ?? 0}%`,
    `Weak Concepts: ${(assessmentResult?.weakConcepts || []).join(', ') || 'None identified'}`,
    `Strong Concepts: ${(assessmentResult?.strongConcepts || []).join(', ') || 'None identified yet'}`,
    `Heuristic Band: ${assessmentResult?.heuristicBand || 'foundation'}`,
    `Verified Free Resources:\n${resourceLines}`,
    'Generate a 3-day roadmap (day 1, 2, 3), each with 2-3 concrete tasks (completed: false), durationMinutes summing roughly to dailyStudyMinutes, why each task is recommended, a practiceExercise, and a revisionActivity.',
  ].join('\n\n');

  try {
    const plan = await generateStructuredJson({
      systemInstruction,
      prompt,
      jsonSchema: PLAN_JSON_SCHEMA,
      zodSchema: learningPlanResponseSchema,
    });

    return {
      isFallback: false,
      modelUsed: getConfiguredModel(),
      ...plan,
    };
  } catch (err) {
    logger.warn('Planner Agent falling back after Gemini error', { error: err.message });
    const fallback = buildFallbackPlan({
      topic,
      dailyStudyMinutes,
      assessmentResult,
      verifiedResources,
    });
    return {
      ...fallback,
      fallbackReason: err.message,
    };
  }
}
