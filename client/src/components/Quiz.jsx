import { useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, HelpCircle, XCircle } from 'lucide-react';

export default function Quiz({ assessment, onSubmit, submitting, result }) {
  const questions = assessment?.questions || [];
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});

  if (!questions.length) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No quiz questions loaded yet.
      </div>
    );
  }

  const currentQ = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === questions.length;

  const handleSelect = (qId, optIdx) => {
    if (result) return;
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  if (result) {
    return (
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {result.assessmentType === 'practice' ? 'Practice Quiz Result' : 'Diagnostic Quiz Result'}
            </span>
            <h3 className="mt-1 text-2xl font-bold text-slate-900">
              Score: {result.evaluation.score}% ({result.evaluation.correctCount}/{result.evaluation.totalQuestions})
            </h3>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              result.evaluation.score >= 80
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : result.evaluation.score >= 60
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            Band: {result.evaluation.heuristicBand}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700 border border-slate-200">
          <p className="font-medium text-slate-900">Adaptive Recommendation</p>
          <p className="mt-1">{result.evaluation.feedback}</p>
          {result.evaluation.strongConcepts?.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Strong Concepts:</span>
              {result.evaluation.strongConcepts.map((c) => (
                <span key={c} className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                  {c}
                </span>
              ))}
            </div>
          )}
          {result.evaluation.weakConcepts?.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Weak Concepts Identified:</span>
              {result.evaluation.weakConcepts.map((c) => (
                <span key={c} className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Question Breakdown</h4>
          {result.evaluation.breakdown.map((item, idx) => (
            <div key={item.questionId} className="rounded-lg border border-slate-200 p-3.5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-slate-800">
                  Q{idx + 1}. {item.concept}
                </p>
                {item.isCorrect ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
                    <XCircle className="h-4 w-4" /> Needs Review
                  </span>
                )}
              </div>
              {item.explanation && <p className="mt-1.5 text-xs text-slate-600">{item.explanation}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            <HelpCircle className="h-3.5 w-3.5" />
            {assessment.assessment_type === 'practice' ? 'Practice Check' : 'Diagnostic Assessment'}
          </span>
          <h3 className="mt-0.5 text-lg font-bold text-slate-900">
            Question {currentIdx + 1} of {questions.length}
          </h3>
        </div>
        <div className="text-xs font-medium text-slate-500">
          {answeredCount}/{questions.length} answered
        </div>
      </div>

      {assessment.disclaimer && (
        <p className="mt-3 rounded-lg bg-indigo-50/70 px-3 py-2 text-xs text-indigo-800">
          {assessment.disclaimer}
        </p>
      )}

      {/* Progress pills */}
      <div className="mt-4 flex gap-1.5">
        {questions.map((q, idx) => {
          const isAnswered = answers[q.id] !== undefined;
          const isCurrent = idx === currentIdx;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setCurrentIdx(idx)}
              className={`h-2 flex-1 rounded-full transition cursor-pointer ${
                isCurrent
                  ? 'bg-indigo-600'
                  : isAnswered
                  ? 'bg-indigo-300'
                  : 'bg-slate-200'
              }`}
              aria-label={`Go to question ${idx + 1}`}
            />
          );
        })}
      </div>

      <div className="mt-5">
        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
          Concept: {currentQ.concept}
        </span>
        <p className="mt-2.5 text-base font-medium text-slate-900">{currentQ.question}</p>

        <div className="mt-4 space-y-2.5">
          {currentQ.options.map((opt, optIdx) => {
            const selected = answers[currentQ.id] === optIdx;
            return (
              <button
                key={optIdx}
                type="button"
                onClick={() => handleSelect(currentQ.id, optIdx)}
                className={`flex w-full items-center gap-3 rounded-lg border p-3.5 text-left text-sm transition cursor-pointer ${
                  selected
                    ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-medium'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                    selected
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 text-slate-500'
                  }`}
                >
                  {String.fromCharCode(65 + optIdx)}
                </span>
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
          disabled={currentIdx === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </button>

        {currentIdx < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!allAnswered || submitting}
            onClick={() => onSubmit(answers)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Evaluating...' : 'Submit Answers'}
          </button>
        )}
      </div>
    </div>
  );
}
