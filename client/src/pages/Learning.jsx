import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Calendar,
  Compass,
  HelpCircle,
  Loader2,
  PlusCircle,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Quiz from '../components/Quiz';
import AgentActivity from '../components/AgentActivity';
import Roadmap from '../components/Roadmap';
import { useApp } from '../context/AppContext';
import { apiService } from '../services/api';

export default function Learning() {
  const { language, activeGoalId, selectActiveGoal, user } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState('onboarding'); // onboarding | quiz | activity | roadmap
  const [goal, setGoal] = useState(null);
  const [assessment, setAssessment] = useState(null);
  const [quizResult, setQuizResult] = useState(null);
  const [logs, setLogs] = useState([]);
  const [executionPlan, setExecutionPlan] = useState([]);
  const [roadmap, setRoadmap] = useState(null);

  const [submittingStart, setSubmittingStart] = useState(false);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [startingPractice, setStartingPractice] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  // Onboarding form state
  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || '');
  const [educationLevel, setEducationLevel] = useState(
    user?.user_metadata?.education_level || 'High School'
  );
  const [subject, setSubject] = useState('Computer Science');
  const [topic, setTopic] = useState('');
  const [learningGoal, setLearningGoal] = useState('');
  const [weakAreas, setWeakAreas] = useState('');
  const [dailyMinutes, setDailyMinutes] = useState(60);

  const pollRef = useRef(null);

  // Load existing active goal (or most recent goal) if not ?new=1
  useEffect(() => {
    const isNew = searchParams.get('new') === '1';
    if (isNew) {
      setTab('onboarding');
      return;
    }

    let mounted = true;
    async function loadGoalData() {
      try {
        let targetId = activeGoalId;
        if (!targetId) {
          const listRes = await apiService.listGoals();
          targetId = listRes.goals?.[0]?.id || null;
          if (targetId && mounted) {
            selectActiveGoal(targetId);
          }
        }
        if (!targetId) return;

        const [goalRes, logsRes, roadmapRes] = await Promise.all([
          apiService.getGoal(targetId),
          apiService.getGoalLogs(targetId),
          apiService.getGoalRoadmap(targetId),
        ]);
        if (!mounted) return;
        setGoal(goalRes.goal);
        setExecutionPlan(logsRes.executionPlan || []);
        setLogs(logsRes.logs || []);
        setRoadmap(roadmapRes.roadmap || null);

        if (goalRes.latestAssessment) {
          setAssessment(goalRes.latestAssessment);
        }
        if (goalRes.latestEvaluation) {
          setQuizResult(goalRes.latestEvaluation);
        }

        if (roadmapRes.roadmap) {
          setTab('roadmap');
        } else if (goalRes.goal?.status === 'awaiting_answers' && goalRes.latestAssessment) {
          setTab('quiz');
        } else if (logsRes.logs?.length) {
          setTab('activity');
        }
      } catch {
        // Ignore stale localStorage goal ID
      }
    }
    loadGoalData();
    return () => {
      mounted = false;
    };
  }, [activeGoalId, searchParams]);

  // Poll backend logs & status while agents are running
  useEffect(() => {
    if (!goal?.id) return;
    const activeStatuses = ['assessing', 'evaluating', 'researching', 'verifying', 'planning'];
    if (!activeStatuses.includes(goal.status)) {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }

    pollRef.current = setInterval(async () => {
      try {
        const logsRes = await apiService.getGoalLogs(goal.id);
        setLogs(logsRes.logs || []);
        setExecutionPlan(logsRes.executionPlan || []);
        setGoal((prev) => (prev ? { ...prev, status: logsRes.status } : prev));

        if (!activeStatuses.includes(logsRes.status)) {
          clearInterval(pollRef.current);
          if (logsRes.status === 'completed' || logsRes.status === 'ready') {
            const rRes = await apiService.getGoalRoadmap(goal.id);
            setRoadmap(rRes.roadmap || null);
          }
        }
      } catch {
        // Retry on next tick
      }
    }, 1500);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [goal?.id, goal?.status]);

  const handleStartGoal = async (e) => {
    e.preventDefault();
    setError('');
    setSubmittingStart(true);
    setQuizResult(null);
    setRoadmap(null);

    try {
      const res = await apiService.startLearning({
        full_name: fullName || 'Student',
        education_level: educationLevel,
        subject,
        topic,
        learning_goal: learningGoal,
        weak_areas: weakAreas,
        daily_study_minutes: Number(dailyMinutes),
        preferred_language: language,
      });

      setGoal(res.goal);
      selectActiveGoal(res.goal.id);
      setAssessment(res.assessment);
      setSearchParams({});

      const logsRes = await apiService.getGoalLogs(res.goal.id);
      setLogs(logsRes.logs || []);
      setExecutionPlan(logsRes.executionPlan || []);
      setTab('quiz');
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to start learning workflow');
    } finally {
      setSubmittingStart(false);
    }
  };

  const handleSubmitQuiz = async (answers) => {
    if (!assessment?.id) return;
    setError('');
    setSubmittingQuiz(true);
    try {
      const res = await apiService.submitAssessment(assessment.id, {
        answers,
      });
      setQuizResult(res);

      if (res.pipelineStarted && goal?.id) {
        setGoal((prev) => (prev ? { ...prev, status: 'researching' } : prev));
        const logsRes = await apiService.getGoalLogs(goal.id);
        setLogs(logsRes.logs || []);
        setExecutionPlan(logsRes.executionPlan || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to submit quiz');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleToggleTask = async (taskId, completed) => {
    if (!goal?.id) return;
    try {
      const res = await apiService.toggleRoadmapTask(goal.id, { taskId, completed });
      setRoadmap(res.roadmap);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const handleStartPracticeQuiz = async () => {
    if (!goal?.id) return;
    setStartingPractice(true);
    setError('');
    try {
      const res = await apiService.createPracticeQuiz(goal.id);
      setAssessment(res.assessment);
      setQuizResult(null);
      setTab('quiz');
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setStartingPractice(false);
    }
  };

  const handleCancelWorkflow = async () => {
    if (!goal?.id) return;
    setCancelling(true);
    try {
      await apiService.cancelGoal(goal.id);
      const logsRes = await apiService.getGoalLogs(goal.id);
      setLogs(logsRes.logs || []);
      setExecutionPlan(logsRes.executionPlan || []);
      setGoal((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setCancelling(false);
    }
  };

  const tabs = [
    { id: 'onboarding', label: '1. Goal & Onboarding', icon: PlusCircle },
    { id: 'quiz', label: '2. Diagnostic Quiz', icon: HelpCircle, disabled: !assessment },
    { id: 'activity', label: '3. Agent Activity Centre', icon: Activity, disabled: !goal },
    { id: 'roadmap', label: '4. Learning Roadmap', icon: Calendar, disabled: !goal },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
      <Sidebar />

      <main className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Compass className="h-6 w-6 text-indigo-600" />
              Learning Studio
            </h1>
            <p className="text-xs text-slate-500">
              Goal onboarding → Diagnostic Quiz → Multi-Agent Research & Verification → 3-Day Roadmap
            </p>
          </div>
          {goal && (
            <button
              type="button"
              onClick={() => {
                setSearchParams({ new: '1' });
                setTab('onboarding');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5" /> New Goal
            </button>
          )}
        </div>

        {/* Stepper Tabs */}
        <div className="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
          {tabs.map(({ id, label, icon: Icon, disabled }) => (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                tab === id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Tab 1: Onboarding */}
        {tab === 'onboarding' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Tell Us Your Learning Goal</h2>
              <p className="text-xs text-slate-500">
                The Assessment Agent will generate a 5-question diagnostic check tailored to your goal.
              </p>
            </div>

            <form onSubmit={handleStartGoal} className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Your Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Aarav"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Education Level</label>
                <select
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                >
                  <option value="Middle School">Middle School</option>
                  <option value="High School">High School</option>
                  <option value="Undergraduate">Undergraduate</option>
                  <option value="Self-Learner">Self-Learner</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Subject *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Computer Science, Mathematics, Physics"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Topic to Learn *</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Python loops"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Learning Goal *</label>
                <textarea
                  required
                  rows={2}
                  value={learningGoal}
                  onChange={(e) => setLearningGoal(e.target.value)}
                  placeholder="e.g., I want to learn Python loops. I can study for 60 minutes daily. I find for-loops difficult."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Current Difficulty / Weak Areas
                </label>
                <input
                  type="text"
                  value={weakAreas}
                  onChange={(e) => setWeakAreas(e.target.value)}
                  placeholder="e.g., For-loop iteration"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Daily Available Study Time (minutes)
                </label>
                <input
                  type="number"
                  min={10}
                  max={600}
                  required
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submittingStart}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {submittingStart && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submittingStart ? 'Launching Assessment Agent...' : 'Start Diagnostic Assessment'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tab 2: Diagnostic / Practice Quiz */}
        {tab === 'quiz' && (
          <div className="space-y-4">
            <Quiz
              assessment={assessment}
              onSubmit={handleSubmitQuiz}
              submitting={submittingQuiz}
              result={quizResult}
            />
            {quizResult && (
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setTab('activity')}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  View Live Agent Activity Centre →
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Agent Activity Centre */}
        {tab === 'activity' && (
          <div className="space-y-4">
            <AgentActivity
              executionPlan={executionPlan}
              logs={logs}
              status={goal?.status}
              onCancel={handleCancelWorkflow}
              cancelling={cancelling}
            />
            {(goal?.status === 'completed' || goal?.status === 'ready') && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTab('roadmap')}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Open Personalized 3-Day Roadmap →
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Learning Roadmap */}
        {tab === 'roadmap' && (
          <Roadmap
            roadmap={roadmap}
            goal={goal}
            onToggleTask={handleToggleTask}
            onStartPracticeQuiz={handleStartPracticeQuiz}
            startingPractice={startingPractice}
          />
        )}
      </main>
    </div>
  );
}
