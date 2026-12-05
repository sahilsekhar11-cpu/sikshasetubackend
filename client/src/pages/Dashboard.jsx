import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Library,
  PlusCircle,
  Target,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import DashboardCard from '../components/DashboardCard';
import { useApp } from '../context/AppContext';
import { apiService } from '../services/api';

export default function Dashboard() {
  const { user, selectActiveGoal } = useApp();
  const navigate = useNavigate();

  const [goals, setGoals] = useState([]);
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [goalsRes, progRes] = await Promise.all([
          apiService.listGoals(),
          apiService.getProgress(),
        ]);
        if (!mounted) return;
        setGoals(goalsRes.goals || []);
        setProgressData(progRes);
      } catch (err) {
        if (mounted) setError(err.response?.data?.error || err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const activeGoal = goals[0];
  const latestAssessment =
    progressData?.assessments?.[progressData.assessments.length - 1] || null;
  const metrics = progressData?.metrics || {
    goalsCount: 0,
    completedGoals: 0,
    resourcesDiscovered: 0,
    resourcesVerified: 0,
    latestProgressPct: 0,
  };

  const openGoal = (goalId) => {
    selectActiveGoal(goalId);
    navigate('/learning');
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
      <Sidebar />

      <main className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Welcome back, {user?.user_metadata?.full_name || 'Student'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {activeGoal
                ? `Active Goal: ${activeGoal.subject} — ${activeGoal.topic}`
                : 'Start a new learning goal to launch your AI teacher team.'}
            </p>
          </div>
          <Link
            to="/learning?new=1"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
          >
            <PlusCircle className="h-4 w-4" /> Start New Learning Goal
          </Link>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200/70" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DashboardCard
              title="Learning Progress"
              value={`${Math.round(metrics.latestProgressPct || 0)}%`}
              subtitle="Roadmap task completion"
              icon={Target}
              accent="indigo"
            />
            <DashboardCard
              title="Latest Quiz Score"
              value={latestAssessment ? `${Math.round(latestAssessment.score)}%` : '—'}
              subtitle={latestAssessment ? latestAssessment.assessment_type : 'No quiz taken yet'}
              icon={Award}
              accent="blue"
            />
            <DashboardCard
              title="Verified Resources"
              value={`${metrics.resourcesVerified}/${metrics.resourcesDiscovered}`}
              subtitle="Checked via Verification Agent"
              icon={CheckCircle2}
              accent="emerald"
            />
            <DashboardCard
              title="Learning Goals"
              value={metrics.goalsCount}
              subtitle={`${metrics.completedGoals} roadmaps ready`}
              icon={BookOpen}
              accent="amber"
            />
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Recommended Next Activity */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-indigo-600">
              <Compass className="h-5 w-5" />
              <h2 className="text-base font-bold text-slate-900">Recommended Next Activity</h2>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              {latestAssessment?.feedback ||
                'Create a learning goal and take the 5-question diagnostic check to receive your personalized 3-day roadmap.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {activeGoal ? (
                <button
                  onClick={() => openGoal(activeGoal.id)}
                  className="rounded-lg bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  Open Active Learning Studio
                </button>
              ) : (
                <Link
                  to="/learning"
                  className="rounded-lg bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Go to Learning Studio
                </Link>
              )}
              <Link
                to="/resources"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Library className="h-3.5 w-3.5" /> Browse Resources
              </Link>
            </div>
          </div>

          {/* Recent Learning Plans */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Recent Learning Goals</h2>
            {goals.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No learning goals yet.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {goals.slice(0, 4).map((g) => (
                  <button
                    key={g.id}
                    onClick={() => openGoal(g.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-3 text-left hover:bg-slate-50 transition cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {g.subject}: {g.topic}
                      </p>
                      <p className="text-xs text-slate-500 line-clamp-1">{g.learning_goal}</p>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 capitalize">
                      {g.status}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
