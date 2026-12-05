import { CheckCircle2, ExternalLink, ShieldAlert, XCircle } from 'lucide-react';

export default function ResourceCard({ resource }) {
  const isVerified = resource.verification_status === 'verified';
  const isBlocked = resource.verification_status === 'blocked';

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-3">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
            {resource.source_domain}
          </span>
          {isVerified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" /> Verified
            </span>
          ) : isBlocked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
              <ShieldAlert className="h-3.5 w-3.5" /> Blocked / Non-Allowlist
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
              <XCircle className="h-3.5 w-3.5" /> {resource.verification_status || 'Unavailable'}
            </span>
          )}
        </div>

        <h3 className="mt-3 text-base font-bold text-slate-900 line-clamp-2">{resource.title}</h3>
        <p className="mt-1.5 text-xs text-slate-600 line-clamp-3">
          {resource.description || 'Free educational learning resource.'}
        </p>
        {resource.verification_note && (
          <p className="mt-2 text-[11px] text-slate-500">{resource.verification_note}</p>
        )}
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3 flex items-center justify-between">
        <span className="text-xs text-slate-400">
          Relevance: {Math.round((Number(resource.relevance_score) || 0) * 100)}%
        </span>
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
        >
          Open Resource <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
