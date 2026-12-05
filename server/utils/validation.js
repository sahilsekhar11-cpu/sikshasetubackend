import { z } from 'zod';

export const ALLOWED_LANGUAGES = ['English', 'Hindi', 'Odia'];

export const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  full_name: z.string().trim().min(1, 'Full name is required').max(120),
  education_level: z.string().trim().min(1).max(120).default('High School'),
  preferred_language: z.enum(['English', 'Hindi', 'Odia']).default('English'),
});

export const studentProfileUpdateSchema = z.object({
  full_name: z.string().trim().min(1, 'Name is required').max(120),
  education_level: z.string().trim().min(1, 'Education level is required').max(120),
  preferred_language: z.enum(['English', 'Hindi', 'Odia']).default('English'),
});

export const startLearningSchema = z.object({
  subject: z.string().trim().min(2, 'Subject must be at least 2 characters').max(100),
  topic: z.string().trim().min(2, 'Topic must be at least 2 characters').max(150),
  learning_goal: z.string().trim().min(5, 'Please describe your learning goal').max(500),
  weak_areas: z.string().trim().max(300).optional().default(''),
  daily_study_minutes: z.coerce
    .number()
    .int()
    .min(10, 'Minimum 10 minutes per day')
    .max(600, 'Maximum 600 minutes per day')
    .default(60),
  preferred_language: z.enum(['English', 'Hindi', 'Odia']).optional(),
  education_level: z.string().trim().max(120).optional(),
  full_name: z.string().trim().max(120).optional(),
  demo_mode: z.boolean().optional().default(false),
});

export const submitQuizSchema = z.object({
  answers: z.record(z.string(), z.coerce.number().int().min(0).max(3)),
  demo_mode: z.boolean().optional().default(false),
});

export const roadmapTaskToggleSchema = z.object({
  taskId: z.string().min(1),
  completed: z.boolean(),
});

export const createAutomationSchema = z.object({
  task_title: z.string().trim().min(2, 'Task title is required').max(200),
  topic: z.string().trim().max(150).optional().default(''),
  learning_goal_id: z.string().uuid().optional().nullable(),
  student_email: z.string().trim().email('Valid email address is required'),
  scheduled_for: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Valid scheduled date/time is required',
  }),
  recurrence: z.enum(['once', 'daily']).default('once'),
  language: z.enum(['English', 'Hindi', 'Odia']).optional().default('English'),
  demo_mode: z.boolean().optional().default(false),
});

// Structured AI Response Schemas
export const quizQuestionSchema = z.object({
  id: z.string().min(1),
  concept: z.string().min(1),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(1),
});

export const assessmentQuestionsResponseSchema = z.object({
  disclaimer: z.string().optional(),
  questions: z.array(quizQuestionSchema).length(5),
});

export const roadmapTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  durationMinutes: z.number().int().min(5).max(300),
  completed: z.boolean().default(false),
  why: z.string().min(1),
  resourceUrl: z.string().optional().default(''),
  resourceTitle: z.string().optional().default(''),
});

export const roadmapDaySchema = z.object({
  day: z.number().int().min(1).max(3),
  title: z.string().min(1),
  objective: z.string().min(1),
  estimatedMinutes: z.number().int().min(10).max(600),
  tasks: z.array(roadmapTaskSchema).min(1),
  practiceExercise: z.string().min(1),
  revisionActivity: z.string().min(1),
});

export const learningPlanResponseSchema = z.object({
  summary: z.string().min(1),
  heuristicUsed: z.string().min(1),
  languageNote: z.string().optional().default(''),
  days: z.array(roadmapDaySchema).length(3),
});
