-- ShikshaSetu AI - Initial PostgreSQL Schema & Row Level Security (RLS)
-- Run this migration in Supabase SQL Editor or via Supabase CLI.

-- Enable pgcrypto for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger function for updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Table 1: students
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Student',
  education_level TEXT NOT NULL DEFAULT 'High School',
  preferred_language TEXT NOT NULL DEFAULT 'English'
    CHECK (preferred_language IN ('English', 'Hindi', 'Odia')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create a student profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.students (id, full_name, education_level, preferred_language)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Student'),
    COALESCE(NEW.raw_user_meta_data->>'education_level', 'High School'),
    COALESCE(NEW.raw_user_meta_data->>'preferred_language', 'English')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- Table 2: learning_goals
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.learning_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  learning_goal TEXT NOT NULL,
  weak_areas TEXT DEFAULT '',
  daily_study_minutes INTEGER NOT NULL DEFAULT 60
    CHECK (daily_study_minutes >= 10 AND daily_study_minutes <= 600),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'diagnosing', 'awaiting_quiz', 'researching', 'verifying', 'planning', 'ready', 'completed', 'cancelled', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_goals_student_id ON public.learning_goals(student_id);
CREATE INDEX IF NOT EXISTS idx_learning_goals_created_at ON public.learning_goals(created_at DESC);

-- ============================================================================
-- Table 3: assessments
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  learning_goal_id UUID NOT NULL REFERENCES public.learning_goals(id) ON DELETE CASCADE,
  assessment_type TEXT NOT NULL DEFAULT 'diagnostic'
    CHECK (assessment_type IN ('diagnostic', 'practice')),
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB,
  score NUMERIC(5,2) CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  weak_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  feedback TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessments_student_id ON public.assessments(student_id);
CREATE INDEX IF NOT EXISTS idx_assessments_goal_id ON public.assessments(learning_goal_id);

-- ============================================================================
-- Table 4: resources
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  learning_goal_id UUID NOT NULL REFERENCES public.learning_goals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT DEFAULT '',
  source_domain TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'unavailable', 'blocked', 'skipped')),
  relevance_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resources_student_id ON public.resources(student_id);
CREATE INDEX IF NOT EXISTS idx_resources_goal_id ON public.resources(learning_goal_id);

-- ============================================================================
-- Table 5: learning_plans
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.learning_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  learning_goal_id UUID NOT NULL REFERENCES public.learning_goals(id) ON DELETE CASCADE,
  plan JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_plans_student_id ON public.learning_plans(student_id);
CREATE INDEX IF NOT EXISTS idx_learning_plans_goal_id ON public.learning_plans(learning_goal_id);

CREATE TRIGGER trg_learning_plans_updated_at
  BEFORE UPDATE ON public.learning_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- Table 6: agent_logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  learning_goal_id UUID NOT NULL REFERENCES public.learning_goals(id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL,
  action TEXT NOT NULL,
  tool_name TEXT,
  input_summary TEXT DEFAULT '',
  output_summary TEXT DEFAULT '',
  status TEXT NOT NULL
    CHECK (status IN ('started', 'success', 'failed', 'skipped', 'cancelled')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_logs_student_id ON public.agent_logs(student_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_goal_id ON public.agent_logs(learning_goal_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_created_at ON public.agent_logs(created_at ASC);

-- ============================================================================
-- Table 7: student_progress
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.student_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  learning_goal_id UUID NOT NULL REFERENCES public.learning_goals(id) ON DELETE CASCADE,
  assessment_id UUID REFERENCES public.assessments(id) ON DELETE SET NULL,
  score NUMERIC(5,2),
  completed_tasks INTEGER NOT NULL DEFAULT 0 CHECK (completed_tasks >= 0),
  total_tasks INTEGER NOT NULL DEFAULT 0 CHECK (total_tasks >= 0),
  progress_percentage NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_progress_student_id ON public.student_progress(student_id);
CREATE INDEX IF NOT EXISTS idx_student_progress_goal_id ON public.student_progress(learning_goal_id);

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_progress ENABLE ROW LEVEL SECURITY;

-- students: users can only view/insert/update their own profile
CREATE POLICY "Students can view own profile"
  ON public.students FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Students can insert own profile"
  ON public.students FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Students can update own profile"
  ON public.students FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- learning_goals
CREATE POLICY "Students can manage own learning goals"
  ON public.learning_goals FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

-- assessments
CREATE POLICY "Students can manage own assessments"
  ON public.assessments FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

-- resources
CREATE POLICY "Students can manage own resources"
  ON public.resources FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

-- learning_plans
CREATE POLICY "Students can manage own learning plans"
  ON public.learning_plans FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

-- agent_logs
CREATE POLICY "Students can manage own agent logs"
  ON public.agent_logs FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

-- student_progress
CREATE POLICY "Students can manage own progress"
  ON public.student_progress FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);
