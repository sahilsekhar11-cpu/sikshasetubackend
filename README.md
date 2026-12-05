# ShikshaSetu AI

**Every Student Deserves a Personal AI Teacher.**

ShikshaSetu AI is an autonomous, multi-agent AI learning assistant built for **Agents for Social Good**. It helps students—especially those without access to private tutoring—diagnose knowledge gaps, discover free educational resources, verify that those pages are live and safe, and follow a personalized 3-day learning roadmap in English, Hindi, or Odia.

---

## Live Deployment

- **Frontend (Vercel):** https://sikhshasetufrontend-ibrn-95qrgncvc-sahilsekhar11-cpu.vercel.app
- **Backend API (Render):** https://sikshasetubackend.onrender.com
- **Health Check:** https://sikshasetubackend.onrender.com/api/health

---

## 1. Problem Statement & Solution

- **Problem:** Students in rural and underserved communities often lack access to personalized learning guidance, structured study plans, and reliable curation of free educational resources.
- **Solution:** Rather than a generic chatbot, ShikshaSetu AI uses a central orchestrator coordinating four specialized AI agents with real external tools (Google Gemini API, Brave Search API, Playwright Chromium, and Supabase PostgreSQL).

---

## 2. Features

- **5-Question Diagnostic Assessment:** Identifies weak and strong concepts without exposing correct answers before submission.
- **Real Educational Resource Discovery:** Queries Brave Search API prioritizing NCERT, DIKSHA, SWAYAM, Khan Academy, Python Docs, and other open-access educational sites.
- **Playwright Resource Verification:** Verifies live HTTP status, page titles, and redirects using strict HTTPS, domain allowlists, and DNS/private-IP SSRF guards.
- **Adaptive 3-Day Learning Roadmap:** Generates daily sessions, practice exercises, revision activities, and explanations of why each activity is recommended.
- **Progress Tracking & Adaptive Re-evaluation:** Tracks task completion and quiz score history with Recharts; practice quizzes update future recommendations.
- **Multi-Language Support:** English, Hindi (`हिन्दी`), and Odia (`ଓଡ଼ିଆ`).
- **Transparent Hackathon Demo Mode:** Clearly labelled demo mode when live API keys or Supabase credentials are not yet configured.

---

## 3. Technology Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide React, Recharts
- **Backend:** Node.js, Express.js (ES Modules), Zod, Helmet, CORS, Express Rate Limit
- **Database & Auth:** Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS)
- **AI & Tools:** `@google/genai` (configurable via `GEMINI_MODEL`, default `gemini-3.8-flash`), Brave Search API, Playwright Chromium

---

## 4. Four-Agent Architecture & Workflow

```
Student Goal
    │
    ▼
[Central Orchestrator] (server/agents/orchestrator.js)
    │  Manages states: pending → assessing → awaiting_answers → evaluating
    │                  → researching → verifying → planning → completed
    │  Persists every event to `agent_logs` and supports cancellation
    │
    ├── 1. Assessment Agent (server/agents/assessmentAgent.js)
    │      Generates 5 MCQs via Gemini; evaluates answers deterministically via quizEvaluator
    │
    ├── 2. Research Agent (server/agents/researchAgent.js)
    │      Queries Brave Search API for weak concepts; deduplicates & ranks domains
    │
    ├── 3. Verification Agent (server/agents/verificationAgent.js)
    │      Runs Playwright Chromium with strict allowlist, HTTPS & SSRF protections
    │
    └── 4. Learning Planner Agent (server/agents/plannerAgent.js)
           Creates 3-day roadmap using transparent adjustable heuristics:
           <60% foundational revision | 60-79% extra practice | >=80% next concept
```

---

## 5. Database Schema

SQL migrations are in `server/supabase/migrations/`:
- `001_initial_schema.sql`: `students`, `learning_goals`, `assessments`, `resources`, `learning_plans`, `agent_logs`, `student_progress`, indexes, auth trigger, and RLS policies.
- `002_seed_demo.sql`: Clearly labelled demo seed helper `seed_demo_data_for_user(UUID)`.
- `003_v2_alignment.sql`: Aligns `learning_goals.status` states, `updated_at`, and granular resource verification statuses.

---

## 6. Installation & Environment Configuration

1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Install Playwright Chromium (for live URL verification):
   ```bash
   npx --prefix server playwright install chromium
   ```
3. Configure environment variables:
   - Copy `server/.env.example` → `server/.env` (`PORT`, `CLIENT_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `BRAVE_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
   - Copy `client/.env.example` → `client/.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`).
4. Set up Supabase following [SUPABASE_SETUP.md](./SUPABASE_SETUP.md).

---

## 7. Local Development & Testing

```bash
# Terminal 1: Backend (http://localhost:5000)
npm run dev:server

# Terminal 2: Frontend (http://localhost:5173)
npm run dev:client

# Run backend unit, integration & E2E tests
npm run test:server

# Build frontend for production
npm run build:client
```

---

## 8. Deployment (Vercel + Render + Supabase)

- **Database (Supabase):** Run migrations `001`, `002` (optional), and `003` in Supabase SQL Editor. Enable Email Auth and verify RLS.
- **Backend (Render):** Deploy `server/` as a Node.js Web Service (`npm install && npx playwright install chromium`, start command `npm start`). Set `CLIENT_URL` to your Vercel frontend URL for CORS. Verify `/api/health`.
- **Frontend (Vercel):** Deploy `client/` (Vite framework preset, `client/vercel.json` handles SPA routing). Set `VITE_API_BASE_URL=https://sikshasetubackend.onrender.com` and `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.

---

## 9. Known Limitations

- Diagnostic quizzes (5 questions) and adaptive score bands (`<60%`, `60–79%`, `>=80%`) are adjustable product heuristics, not scientifically validated assessments.
- Live AI generation, web search, and persistent storage require valid `GEMINI_API_KEY`, `BRAVE_API_KEY`, and Supabase credentials; without them, Demo Mode uses clearly labelled deterministic fallbacks.
