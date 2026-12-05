-- ShikshaSetu AI - Task Automation & Brevo Email Reminders
-- Run this migration in Supabase SQL Editor after 001_initial_schema.sql.

CREATE TABLE IF NOT EXISTS public.task_automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  learning_goal_id UUID REFERENCES public.learning_goals(id) ON DELETE SET NULL,
  task_title TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  student_email TEXT NOT NULL,
  scheduled_for TIMESTAMPTZ NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'once'
    CHECK (recurrence IN ('once', 'daily')),
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'sent', 'failed', 'cancelled')),
  last_sent_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_automations_student_id ON public.task_automations(student_id);
CREATE INDEX IF NOT EXISTS idx_task_automations_due
  ON public.task_automations(status, scheduled_for);

DROP TRIGGER IF EXISTS trg_task_automations_updated_at ON public.task_automations;
CREATE TRIGGER trg_task_automations_updated_at
  BEFORE UPDATE ON public.task_automations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.task_automations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can manage own task automations"
  ON public.task_automations FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);
