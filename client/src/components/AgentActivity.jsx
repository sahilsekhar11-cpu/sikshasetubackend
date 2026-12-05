import { Activity, AlertTriangle, Ban, CheckCircle2, Clock, Loader2, SkipForward, Wrench } from 'lucide-react';

export default function AgentActivity({ executionPlan = [], logs = [], status, onCancel, cancelling }) {
  const isRunning = ['assessing', 'evaluating', 'researching', 'verifying', 'planning'].includes(status);

  const statusBadge = (st) => {
    switch (st) {
      case 'success':
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3 w-3" /> {st}
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
            <AlertTriangle className="h-3 w-3" /> failed
          </span>
        );
      case 'skipped':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
            <SkipForward className="h-3 w-3" /> skipped / fallback
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 border border-slate-200">
            <Ban className="h-3 w-3" /> cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 border border-indigo-200">
            <Loader2 className="h-3 w-3 animate-spin" /> {st}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Execution Plan */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Orchestrator Execution Plan</h3>
              <p className="text-xs text-slate-500">Live status: <span className="font-semibold text-slate-700">{status || 'pending'}</span></p>
            </div>
          </div>
          {isRunning && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelling}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              {cancelling ? 'Cancelling...' : 'Cancel Workflow'}
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {executionPlan.map((step, idx) => (
            <div
              key={step.key}
              className={`rounded-lg border p-3 text-xs transition ${
                step.state === 'completed'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : step.state === 'in_progress'
                  ? 'border-indigo-300 bg-indigo-50/60'
                  : step.state === 'failed'
                  ? 'border-rose-200 bg-rose-50/40'
                  : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-500">Step {idx + 1}</span>
                <span className="font-medium capitalize text-slate-700">{step.state.replace('_', ' ')}</span>
              </div>
              <p className="mt-1 font-semibold text-slate-900">{step.label}</p>
              <p className="mt-0.5 text-[11px] text-indigo-700">{step.agent}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Actual Backend Execution Logs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">Agent Activity Timeline (Backend Events)</h3>
        <p className="text-xs text-slate-500">Real tool invocations, observations, and execution durations recorded by the orchestrator.</p>

        {logs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No agent events recorded yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {logs.map((log, idx) => (
              <div key={log.id || idx} className="rounded-lg border border-slate-200 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                      {log.agent_name}
                    </span>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {log.tool_name && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono text-slate-700">
                        <Wrench className="h-3 w-3" /> {log.tool_name}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3 w-3" /> {log.duration_ms}ms
                    </span>
                    {statusBadge(log.status)}
                  </div>
                </div>
                {log.input_summary && (
                  <p className="mt-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">Input:</span> {log.input_summary}
                  </p>
                )}
                {log.output_summary && (
                  <p className="mt-1 text-xs text-slate-700">
                    <span className="font-semibold text-slate-800">Observation:</span> {log.output_summary}
                  </p>
                )}
                {log.error_message && (
                  <p className="mt-1.5 rounded bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 border border-rose-200">
                    Error: {log.error_message}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
