# ShikshaSetu AI — Frontend

**Every Student Deserves a Personal AI Teacher.**

## Live Deployment

- **Frontend (Vercel):** https://sikhshasetufrontend-ibrn-95qrgncvc-sahilsekhar11-cpu.vercel.app
- **Backend API (Render):** https://sikshasetubackend.onrender.com

## Tech Stack

- React 19 + Vite
- Tailwind CSS v4
- React Router
- Axios
- Lucide React
- Recharts
- Supabase Auth (`@supabase/supabase-js`)

## Environment Variables

Set these in Vercel Project Settings (or `client/.env` for local development):

```env
VITE_SUPABASE_URL=https://vryqmwkfxumllizeejjd.supabase.co
VITE_SUPABASE_ANON_KEY=<your_supabase_publishable_or_anon_key>
VITE_API_BASE_URL=https://sikshasetubackend.onrender.com
```

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
