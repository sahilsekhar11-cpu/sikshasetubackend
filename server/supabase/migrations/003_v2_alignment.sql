-- ShikshaSetu AI V2.0 Alignment Migration
-- Adds updated_at to learning_goals, expands workflow status states,
-- and adds granular verification statuses (timeout, verification_failed).

ALTER TABLE public.learning_goals
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP TRIGGER IF EXISTS trg_learning_goals_updated_at ON public.learning_goals;
CREATE TRIGGER trg_learning_goals_updated_at
  BEFORE UPDATE ON public.learning_goals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.learning_goals
  DROP CONSTRAINT IF EXISTS learning_goals_status_check;

ALTER TABLE public.learning_goals
  ADD CONSTRAINT learning_goals_status_check
  CHECK (status IN (
    'pending', 'assessing', 'awaiting_answers', 'evaluating',
    'researching', 'verifying', 'planning', 'completed', 'failed', 'cancelled',
    'active', 'diagnosing', 'awaiting_quiz', 'ready'
  ));

ALTER TABLE public.resources
  DROP CONSTRAINT IF EXISTS resources_verification_status_check;

ALTER TABLE public.resources
  ADD CONSTRAINT resources_verification_status_check
  CHECK (verification_status IN (
    'pending', 'verified', 'unavailable', 'blocked', 'timeout', 'verification_failed', 'skipped'
  ));
