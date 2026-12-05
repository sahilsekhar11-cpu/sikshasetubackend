import { BellRing, BookCheck, Calendar, CheckSquare, Clock, ExternalLink, Sparkles, Square } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Roadmap({ roadmap, goal, onToggleTask, onStartPracticeQuiz, startingPractice }) {
  const plan = roadmap?.plan;
  if (!plan?.days) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Your 3-day personalized roadmap will appear here once the Learning Planner Agent finishes.
      </div>
    );
  }

  const allTasks = plan.days.flatMap((d) => d.tasks || []);
  const completedCount = allTasks.filter((t) => t.completed).length;
  const pct = allTasks.length > 0 ? Math.round((completedCount / allTasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600">
              <Calendar className="h-3.5 w-3.5" /> 3-Day Personalized Roadmap
            </span>
            <h3 className="mt-1 text-xl font-bold text-slate-900">{plan.summary}</h3>
            <p className="mt-1.5 text-xs text-slate-600">{plan.heuristicUsed}</p>
            {plan.languageNote && (
              <p className="mt-1 text-xs text-amber-700">{plan.languageNote}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-indigo-600">{pct}%</p>
            <p className="text-xs text-slate-500">
              {completedCount}/{allTasks.length} tasks done
            </p>
          </div>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {plan.days.map((day) => (
          <div key={day.day} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                DAY {day.day}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" /> {day.estimatedMinutes} min
              </span>
            </div>

            <h4 className="mt-3 text-base font-bold text-slate-900">{day.title}</h4>
            <p className="mt-1 text-xs text-slate-600">{day.objective}</p>

            <div className="mt-4 flex-1 space-y-3">
              {day.tasks.map((task) => (
                <div
                  key={task.id}
                  className={`rounded-lg border p-3 text-xs transition ${
                    task.completed
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id, !task.completed)}
                    className="flex w-full items-start gap-2.5 text-left cursor-pointer"
                  >
                    {task.completed ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <p className={`font-semibold ${task.completed ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                        {task.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {task.durationMinutes} min • Why: {task.why}
                      </p>
                    </div>
                  </button>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {task.resourceUrl && (
                      <a
                        href={task.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline"
                      >
                        {task.resourceTitle || 'Open resource'}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <Link
                      to={`/automations?task=${encodeURIComponent(task.title)}&topic=${encodeURIComponent(
                        goal?.topic || ''
                      )}${goal?.id ? `&goalId=${encodeURIComponent(goal.id)}` : ''}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-indigo-600"
                    >
                      <BellRing className="h-3 w-3" /> Automate Reminder
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div>
                <span className="font-semibold text-slate-800">Practice:</span>{' '}
                <span className="text-slate-600">{day.practiceExercise}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-800">Revision:</span>{' '}
                <span className="text-slate-600">{day.revisionActivity}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {onStartPracticeQuiz && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-5">
          <div className="flex items-start gap-3">
            <BookCheck className="h-5 w-5 text-indigo-600 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-slate-900">Ready to check your improvement?</h4>
              <p className="text-xs text-slate-600">
                Take a 5-question practice quiz to update your progress chart and receive an adaptive next recommendation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onStartPracticeQuiz}
            disabled={startingPractice}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {startingPractice ? 'Generating Quiz...' : 'Take Practice Quiz'}
          </button>
        </div>
      )}
    </div>
  );
}
