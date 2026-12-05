import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Compass,
  Globe2,
  HeartHandshake,
  Search,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Home() {
  const { t, isAuthenticated } = useApp();
  const navigate = useNavigate();

  const handleStart = () => {
    if (isAuthenticated) {
      navigate('/learning');
    } else {
      navigate('/register');
    }
  };

  const agents = [
    {
      name: 'Assessment Agent',
      icon: Target,
      desc: 'Creates a 5-question topic diagnostic quiz, evaluates answers, and pinpoints weak concepts.',
    },
    {
      name: 'Research Agent',
      icon: Search,
      desc: 'Uses Brave Search API to discover free educational resources from NCERT, DIKSHA, SWAYAM, and Khan Academy.',
    },
    {
      name: 'Verification Agent',
      icon: ShieldCheck,
      desc: 'Launches Playwright Chromium with strict domain allowlists and SSRF guards to verify live page access.',
    },
    {
      name: 'Learning Planner Agent',
      icon: Compass,
      desc: 'Builds an adaptive 3-day study roadmap tailored to your daily time, weak areas, and preferred language.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hero */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 border border-indigo-200">
              <Bot className="h-3.5 w-3.5" /> Agents for Social Good • {t.tagline}
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              {t.heroHeading}
            </h1>
            <p className="mt-4 text-lg text-slate-600 leading-relaxed">{t.heroDescription}</p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={handleStart}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition cursor-pointer"
              >
                {t.startLearning} <ArrowRight className="h-4 w-4" />
              </button>
              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
                >
                  {t.login}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Problem Statement */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-8 md:grid-cols-2 items-center rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              The Challenge
            </span>
            <h2 className="mt-2 text-2xl font-bold text-slate-900">
              Bridging the Guidance Gap for Every Student
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Students from rural and underserved communities often lack access to private tutors,
              structured study plans, or reliable guidance on which free resources actually work.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
              <p className="font-bold text-slate-900">No Generic Chatbot</p>
              <p className="mt-1 text-xs text-slate-600">
                Multi-agent orchestration plans, calls real tools, verifies links, and adapts.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
              <p className="font-bold text-slate-900">Local Languages</p>
              <p className="mt-1 text-xs text-slate-600">
                Supports English, Hindi, and Odia explanations with clear technical terms.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Four AI Agents */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Agentic Architecture
          </span>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">
            Four Specialized Agents Working Together
          </h2>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {agents.map(({ name, icon: Icon, desc }) => (
            <div key={name} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{name}</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Social Impact */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-8 flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-indigo-700 text-xs font-semibold uppercase tracking-wider">
              <HeartHandshake className="h-4 w-4" /> Social Impact
            </div>
            <h2 className="mt-2 text-2xl font-bold text-slate-900">
              Free, Verified Knowledge — Accessible Anywhere
            </h2>
            <p className="mt-2 text-sm text-slate-700">
              Every roadmap pairs diagnostic feedback with verified open-access resources and
              adjustable study heuristics so students can learn independently at their own pace.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-800 bg-white px-4 py-2.5 rounded-xl border border-indigo-200">
            <Globe2 className="h-4 w-4" /> English • हिन्दी • ଓଡ଼ିଆ
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        ShikshaSetu AI — Built for Agents for Social Good • Every Student Deserves a Personal AI Teacher
      </footer>
    </div>
  );
}
