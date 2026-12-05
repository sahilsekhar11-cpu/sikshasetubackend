import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, TrendingUp } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import ProgressChart from '../components/ProgressChart';
import { apiService } from '../services/api';

export default function Progress() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    apiService
      .getProgress()
      .then((res) => {
        if (mounted) setData(res);
      })
      .catch((err) => {
        if (mounted) setError(err.response?.data?.error || err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const assessments = data?.assessments || [];
  const latestProgress =
    data?.progress?.length > 0 ? data.progress[data.progress.length - 1] : null;
  const latestAssessment =
    assessments.length > 0 ? assessments[assessments.length - 1] : null;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
      <Sidebar />

      <main className="flex-1 space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <BarChart3 className="h-6 w-6 text-indigo-600" />
            Learning Progress & Analytics
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Track your quiz score progression, task completion, and adaptive recommendations.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-72 animate-pulse rounded-xl bg-slate-200/70" />
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <TrendingUp className="h-4 w-4 text-indigo-600" /> Quiz Score History
                </h2>
              </div>
              <ProgressChart assessments={assessments} />
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Roadmap Task Completion
                </h3>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {latestProgress ? `${Math.round(latestProgress.progress_percentage)}%` : '0%'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {latestProgress
                    ? `${latestProgress.completed_tasks} of ${latestProgress.total_tasks} tasks completed`
                    : 'No roadmap tasks started yet.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">Next Recommended Activity</h3>
                <p className="mt-2 text-sm text-slate-600">
                  {latestAssessment?.feedback ||
                    'Complete a diagnostic quiz in Learning Studio to receive adaptive recommendations.'}
                </p>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
