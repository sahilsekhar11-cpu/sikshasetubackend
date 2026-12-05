import { useEffect, useState } from 'react';
import { Library } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import ResourceCard from '../components/ResourceCard';
import { useApp } from '../context/AppContext';
import { apiService } from '../services/api';

export default function Resources() {
  const { activeGoalId } = useApp();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        let targetGoalId = activeGoalId;
        if (!targetGoalId) {
          const gRes = await apiService.listGoals();
          targetGoalId = gRes.goals?.[0]?.id;
        }
        if (!targetGoalId) {
          if (mounted) setLoading(false);
          return;
        }
        const res = await apiService.getGoalResources(targetGoalId);
        if (mounted) setResources(res.resources || []);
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
  }, [activeGoalId]);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
      <Sidebar />

      <main className="flex-1 space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Library className="h-6 w-6 text-indigo-600" />
            Verified Free Educational Resources
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Discovered by the Research Agent and checked by the Verification Agent.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl bg-slate-200/70" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No resources discovered yet. Start a learning goal and submit your diagnostic quiz in the Learning Studio.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((r) => (
              <ResourceCard key={r.id || r.url} resource={r} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
