# Supabase Setup Guide for ShikshaSetu AI

This guide explains how to configure Supabase PostgreSQL, Authentication, and Row Level Security (RLS) for ShikshaSetu AI.

---

## 1. Create a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New Project**.
3. Choose your organization, enter a project name (e.g., `shikshasetu-ai`), set a strong database password, and select a region close to your users.
4. Wait ~1–2 minutes for the database and Auth services to finish provisioning.

---

## 2. Find Your Project URL and API Keys

1. In your Supabase project dashboard, go to **Project Settings** (gear icon in the left sidebar) → **API**.
2. Copy the following values:
   - **Project URL** → `SUPABASE_URL` and `VITE_SUPABASE_URL`
   - **anon / public key** → `SUPABASE_ANON_KEY` and `VITE_SUPABASE_ANON_KEY`
   - **service_role key** (keep secret!) → `SUPABASE_SERVICE_ROLE_KEY`

> **Security Warning:** Never place `SUPABASE_SERVICE_ROLE_KEY` in `client/.env` or any `VITE_` variable. Never commit `.env` files to GitHub.

---

## 3. Configure Environment Variables

### Backend (`server/.env`)
Copy `server/.env.example` to `server/.env` and fill in:
```env
PORT=5000
CLIENT_URL=http://localhost:5173

GEMINI_API_KEY=your_gemini_api_key
BRAVE_API_KEY=your_brave_search_api_key

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

### Frontend (`client/.env`)
Copy `client/.env.example` to `client/.env` and fill in:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_BASE_URL=http://localhost:5000
```

---

## 4. Run the SQL Migrations

1. Open your Supabase Dashboard → **SQL Editor**.
2. Click **New query**.
3. Open `server/supabase/migrations/001_initial_schema.sql`, copy its entire contents, paste into the SQL Editor, and click **Run**.
4. Verify all 7 tables were created under **Table Editor**:
   - `students`
   - `learning_goals`
   - `assessments`
   - `resources`
   - `learning_plans`
   - `agent_logs`
   - `student_progress`
5. *(Optional)* To load the demo seed helper function, run `server/supabase/migrations/002_seed_demo.sql` in the SQL Editor. After creating a test user in Auth, you can call:
   ```sql
   SELECT public.seed_demo_data_for_user('PASTE-USER-UUID-HERE');
   ```

---

## 5. Enable and Test Authentication

1. In Supabase Dashboard, go to **Authentication** → **Providers** → **Email**.
2. Ensure **Email** provider is enabled.
3. For rapid hackathon testing, you may optionally disable **Confirm email** under **Authentication** → **Providers** → **Email** so newly registered students can log in immediately without checking an inbox.
4. Start the backend and frontend, visit `/register`, create a student account, and verify that a row automatically appears in `public.students` (created by the `on_auth_user_created` trigger).

---

## 6. Test Row Level Security (RLS) Policies

All 7 tables have RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).

To verify RLS works as expected:
1. Create two different student accounts (Student A and Student B) via `/register`.
2. Create a learning goal while logged in as Student A.
3. In the Supabase SQL Editor, simulate Student B's JWT context:
   ```sql
   BEGIN;
   SET LOCAL ROLE authenticated;
   SET LOCAL request.jwt.claims = '{"sub": "STUDENT_B_UUID", "role": "authenticated"}';
   SELECT * FROM public.learning_goals; -- Should return 0 rows!
   ROLLBACK;
   ```
4. Also test via the API: calling `GET /api/learning/:goalIdOfStudentA` with Student B's Bearer token will return `404` / `403` because both the user-scoped Supabase client (enforcing RLS) and backend ownership checks reject cross-student access.

---

## 7. Verify the Database Connection

1. Start the backend server:
   ```bash
   npm --prefix server run dev
   ```
2. Check the health endpoint:
   ```bash
   curl http://localhost:5000/api/health
   ```
3. Confirm the JSON response shows `"supabaseConfigured": true` and `"status": "ok"`.
