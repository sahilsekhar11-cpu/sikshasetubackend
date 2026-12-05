-- ShikshaSetu AI - Clearly Labelled Demo Seed Data
-- Note: Because `students.id` references `auth.users(id)`, you should create a demo user
-- in Supabase Authentication first (e.g. demo@shikshasetu.ai), or pass their UUID below.
-- This script provides a helper function `seed_demo_data_for_user(target_user_id UUID)`
-- that safely inserts a clearly labelled demo learning goal, assessment, resources,
-- 3-day roadmap, agent logs, and progress records for testing.

CREATE OR REPLACE FUNCTION public.seed_demo_data_for_user(target_user_id UUID)
RETURNS VOID AS $$
DECLARE
  v_goal_id UUID := gen_random_uuid();
  v_assessment_id UUID := gen_random_uuid();
BEGIN
  -- Ensure student profile exists
  INSERT INTO public.students (id, full_name, education_level, preferred_language)
  VALUES (target_user_id, 'Aarav (Demo Student)', 'Class 10 / Beginner Python', 'English')
  ON CONFLICT (id) DO NOTHING;

  -- Demo learning goal
  INSERT INTO public.learning_goals (id, student_id, subject, topic, learning_goal, weak_areas, daily_study_minutes, status)
  VALUES (
    v_goal_id,
    target_user_id,
    'Computer Science',
    'Python loops',
    '[DEMO] I want to learn Python loops. I can study for 60 minutes daily. I find for-loops difficult.',
    'For-loop iteration and range() boundaries',
    60,
    'ready'
  );

  -- Demo diagnostic assessment
  INSERT INTO public.assessments (id, student_id, learning_goal_id, assessment_type, questions, answers, score, weak_concepts, feedback)
  VALUES (
    v_assessment_id,
    target_user_id,
    v_goal_id,
    'diagnostic',
    '[
      {"id": "q1", "concept": "for-loop syntax", "question": "What does range(3) produce in Python?", "options": ["0, 1, 2", "1, 2, 3", "0, 1, 2, 3", "1, 2"], "correctIndex": 0},
      {"id": "q2", "concept": "while-loop condition", "question": "When does a while loop stop?", "options": ["After 10 runs", "When its condition becomes False", "Never", "At the end of a file"], "correctIndex": 1}
    ]'::jsonb,
    '{"q1": 1, "q2": 1}'::jsonb,
    40.00,
    '["For-loop iteration", "range() boundaries"]'::jsonb,
    '[DEMO] Score: 40%. Adjustable heuristic: below 60% recommends foundational revision before advancing.'
  );

  -- Demo resources
  INSERT INTO public.resources (student_id, learning_goal_id, title, url, description, source_domain, verification_status, relevance_score)
  VALUES
    (target_user_id, v_goal_id, '[DEMO] Khan Academy: Repetition and Loops', 'https://www.khanacademy.org/computing/intro-to-python-fundamentals', 'Free beginner-friendly introduction to Python loops and iteration.', 'khanacademy.org', 'verified', 0.95),
    (target_user_id, v_goal_id, '[DEMO] Python Official Tutorial: for Statements', 'https://docs.python.org/3/tutorial/controlflow.html#for-statements', 'Official documentation on Python for-loops and range().', 'docs.python.org', 'verified', 0.90);

  -- Demo 3-day roadmap
  INSERT INTO public.learning_plans (student_id, learning_goal_id, plan, status)
  VALUES (
    target_user_id,
    v_goal_id,
    '{
      "summary": "[DEMO] 3-Day Python Loops Foundation Plan (60 mins/day)",
      "heuristicUsed": "Below 60%: Foundational revision recommended (adjustable product heuristic, not a clinical threshold).",
      "days": [
        {
          "day": 1,
          "title": "Understand Basic Python Loops",
          "objective": "Grasp why loops exist and how while/for loops repeat actions.",
          "estimatedMinutes": 60,
          "tasks": [
            {"id": "d1-t1", "title": "Read beginner loop explanation", "durationMinutes": 20, "completed": true, "why": "Builds intuition before syntax."},
            {"id": "d1-t2", "title": "Complete 5 basic print-loop exercises", "durationMinutes": 40, "completed": false, "why": "Reinforces syntax through practice."}
          ]
        },
        {
          "day": 2,
          "title": "Master For-Loop Iteration & range()",
          "objective": "Iterate over lists and number ranges without off-by-one errors.",
          "estimatedMinutes": 60,
          "tasks": [
            {"id": "d2-t1", "title": "Study range(start, stop, step) examples", "durationMinutes": 25, "completed": false, "why": "Addresses your weak concept directly."},
            {"id": "d2-t2", "title": "Guided practice: sum of numbers 1 to 10", "durationMinutes": 35, "completed": false, "why": "Applies accumulator pattern."}
          ]
        },
        {
          "day": 3,
          "title": "Revision & Practice Check",
          "objective": "Consolidate loop patterns and verify improvement.",
          "estimatedMinutes": 60,
          "tasks": [
            {"id": "d3-t1", "title": "Revise Day 1 & Day 2 notes", "durationMinutes": 25, "completed": false, "why": "Spaced repetition improves recall."},
            {"id": "d3-t2", "title": "Complete 5-question practice quiz", "durationMinutes": 35, "completed": false, "why": "Measures readiness for next topic."}
          ]
        }
      ]
    }'::jsonb,
    'active'
  );

  -- Demo agent logs
  INSERT INTO public.agent_logs (student_id, learning_goal_id, agent_name, action, tool_name, input_summary, output_summary, status, duration_ms)
  VALUES
    (target_user_id, v_goal_id, 'Orchestrator', 'Receive learning goal', 'zod_validator', 'Topic: Python loops, 60 mins/day', 'Validated input', 'success', 12),
    (target_user_id, v_goal_id, 'Assessment Agent', 'Evaluate diagnostic quiz', 'quizEvaluator', '5 questions submitted', 'Score: 40%, Weak: For-loop iteration', 'success', 420);

  -- Demo progress
  INSERT INTO public.student_progress (student_id, learning_goal_id, assessment_id, score, completed_tasks, total_tasks, progress_percentage)
  VALUES (target_user_id, v_goal_id, v_assessment_id, 40.00, 1, 6, 16.67);
END;
$$ LANGUAGE plpgsql;
