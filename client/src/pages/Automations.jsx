import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  Send,
  Trash2,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { useApp } from '../context/AppContext';
import { apiService } from '../services/api';

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function Automations() {
  const { user, language } = useApp();
  const [searchParams] = useSearchParams();

  const [automations, setAutomations] = useState([]);
  const [brevoConfigured, setBrevoConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [taskTitle, setTaskTitle] = useState(searchParams.get('task') || '');
  const [topic, setTopic] = useState(searchParams.get('topic') || '');
  const [studentEmail, setStudentEmail] = useState(user?.email || '');
  const [scheduledFor, setScheduledFor] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 2 * 60 * 1000))
  );
  const [recurrence, setRecurrence] = useState('once');

  const learningGoalId = searchParams.get('goalId') || null;

  const loadAutomations = async () => {
    try {
      const res = await apiService.listAutomations();
      setAutomations(res.automations || []);
      setBrevoConfigured(Boolean(res.brevoConfigured));
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAutomations();
  }, []);

  // Poll every 8s when any task is scheduled so user sees auto-sent transitions live
  useEffect(() => {
    const hasScheduled = automations.some((a) => a.status === 'scheduled');
    if (!hasScheduled) return;
    const timer = setInterval(loadAutomations, 8000);
    return () => clearInterval(timer);
  }, [automations]);

  const applyPresetMinutes = (mins) => {
    setScheduledFor(toLocalInputValue(new Date(Date.now() + mins * 60 * 1000)));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const isoTime = new Date(scheduledFor).toISOString();
      await apiService.createAutomation({
        task_title: taskTitle,
        topic,
        learning_goal_id: learningGoalId,
        student_email: studentEmail,
        scheduled_for: isoTime,
        recurrence,
        language,
      });
      setTaskTitle('');
      setNotice('Study task reminder scheduled! Brevo will send an email automatically when the time arrives.');
      await loadAutomations();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendNow = async (id) => {
    setSendingId(id);
    setError('');
    setNotice('');
    try {
      await apiService.sendAutomationNow(id);
      setNotice('Reminder email sent via Brevo!');
      await loadAutomations();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
      await loadAutomations();
    } finally {
      setSendingId(null);
    }
  };

  const handleCancel = async (id) => {
    setError('');
    try {
      await apiService.cancelAutomation(id);
      await loadAutomations();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await apiService.deleteAutomation(id);
      await loadAutomations();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const statusBadge = (status) => {
    switch (status) {
      case 'sent':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" /> Sent via Brevo
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
            <AlertCircle className="h-3.5 w-3.5" /> Failed
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 border border-slate-200">
            <Ban className="h-3.5 w-3.5" /> Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 border border-indigo-200">
            <Clock className="h-3.5 w-3.5" /> Scheduled
          </span>
        );
    }
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
      <Sidebar />

      <main className="flex-1 space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <BellRing className="h-6 w-6 text-indigo-600" />
            Automated Study Task Reminders
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Schedule any study task and Brevo will automatically email your reminder when the scheduled time arrives.
          </p>
        </div>

        {!brevoConfigured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            BREVO_API_KEY is not configured on the backend. Add it to server/.env to dispatch real reminder emails.
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {notice}
          </div>
        )}

        {/* Schedule Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Schedule New Task Reminder</h2>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Study Task Title *</label>
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g., Complete 5 Python for-loop exercises"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Topic (Optional)</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Python loops"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Reminder Email *</label>
              <input
                type="email"
                required
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                placeholder="student@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Reminder Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPresetMinutes(1)}
                  className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  In 1 min
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetMinutes(15)}
                  className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  In 15 min
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetMinutes(60)}
                  className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  In 1 hour
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Repeat Schedule</label>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              >
                <option value="once">One-time reminder</option>
                <option value="daily">Daily at this time</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Schedule Reminder
              </button>
            </div>
          </form>
        </div>

        {/* Scheduled Automations List */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Your Scheduled Task Automations</h2>

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading automations...</p>
          ) : automations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No study reminders scheduled yet. Use the form above or click "Automate Reminder" on any roadmap task.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {automations.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">{item.task_title}</span>
                      {statusBadge(item.status)}
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
                        {item.recurrence}
                      </span>
                    </div>
                    <p className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" /> {item.student_email}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(item.scheduled_for).toLocaleString()}
                      </span>
                      {item.last_sent_at && (
                        <span className="text-emerald-700">
                          Last sent: {new Date(item.last_sent_at).toLocaleTimeString()}
                        </span>
                      )}
                    </p>
                    {item.error_message && (
                      <p className="text-xs text-rose-700">Error: {item.error_message}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendNow(item.id)}
                      disabled={sendingId === item.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sendingId === item.id ? 'Sending...' : 'Send Now'}
                    </button>
                    {item.status === 'scheduled' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(item.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label="Delete automation"
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
