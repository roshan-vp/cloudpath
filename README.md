# Cloudpath

A private, single-user cloud-career habit, task, learning-science, and AI coach tracker built with **Vite + React + TypeScript + Tailwind CSS** and **Supabase** (Auth, Postgres + RLS, Storage, Edge Functions). Designed as a static SPA deployable to Vercel, Netlify, or AWS S3 + CloudFront.

## Features
- **Single-user Auth**: Email + password sign-in only (no sign-up or reset UI), protected routes, persistent session.
- **Live Clock & Personal Deadlines**: Running `HH:MM:SS` clock in the top-right corner with custom countdown timers (`Dd HH:MM:SS`).
- **Editable To-Do List**: Quick-add natural syntax (`#Category`, `@label`, priority `p1`–`p3`, due dates, recurrence), editable preset/custom categories (`AWS`, `Networking`, `Core Concepts`, `Coding`, `AI`), Today Top 3 Must-Do focus, YouTube thumbnails + AI point extraction, drag-and-drop reordering, Kanban board & list views, filters, search, and 5-second Undo delete toast.
- **Habit, Focus & Sleep Tracker**: Streak counter (`current`, `best`, `total`, 7-day dots), **Bad-day 10-min mode**, daily checklist, combined **Focus Timer & Stopwatch** tabs, build & avoid habits, sleep/wake logging, Sunday Weekly Review, 16-week heatmap, and 4-quarter Roadmap.
- **Learning Lab**: SM-2 spaced repetition flashcards with pre-reveal confidence & calibration chart, Active Recall log, "Built without tutorial" solo builds log, searchable Error Log, weekly `"Teach it out loud"` recordings (`teach-audio`), and Skill Mastery matrix.
- **Private Recovery Tab**: RLS-isolated daily check-ins, 10-minute Urge timer, fast non-shaming slip reset log, offline 30-day readings (`content/recovery/day-01.md`–`day-30.md`), and pattern insights.
- **Cloudpath Coach (Free-tier AI)**: Streaming `coach` Edge Function with failover across Google Gemini (`gemini-3.5-flash-lite` / `gemini-3.6-flash`), Groq (`openai/gpt-oss-120b` / `openai/gpt-oss-20b`), and OpenRouter (`openrouter/free`), 40 msgs/day cap (`ai_usage`), daily cached briefing, Coach / Mentor / Interview modes, and `Approve / Edit / Reject` confirm cards.

---

## Step-by-Step Setup

### 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **Project Settings → API** and copy your **Project URL** and **`anon` public key**.

### 2. Run the Database Schema (`supabase/schema.sql`)
1. In your Supabase Dashboard, open **SQL Editor → New query**.
2. Paste the entire contents of `supabase/schema.sql` and click **Run**.
3. Verify that all tables have **Row Level Security (RLS)** enabled and the private `teach-audio` bucket appears under **Storage**.

### 3. Create Your Single User & Disable Public Sign-ups
1. Open **Authentication → Users → Add user → Create new user**.
2. Enter your email and a strong password, and check **Auto Confirm User**.
3. Open **Authentication → Sign In / Providers (or Auth Settings)** and turn **OFF** **"Allow new users to sign up"** (disable sign-ups) so nobody else can register.

### 4. Configure Supabase Edge Function Secrets
Install the Supabase CLI (`npm install -g supabase` or `npx supabase`) and link your project:
```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

Set your free-tier AI Coach secrets (stored only in Supabase, never in the frontend or repo):
```bash
# Free-tier AI Coach (Google AI Studio primary + optional Groq backup)
npx supabase secrets set GEMINI_API_KEY=your_gemini_ai_studio_key
npx supabase secrets set GROQ_API_KEY=your_groq_free_key
```
> **AI providers**: Edit `supabase/functions/coach/providers.ts` to customize models, limits, or failover order.

### 5. Deploy Edge Functions
```bash
npx supabase functions deploy coach
```
*(The Edge Functions verify the caller's Supabase JWT using the `anon` client so RLS applies cleanly and never expose `service_role`.)*

### 6. Run Locally
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
4. Run unit tests:
   ```bash
   npm test
   ```

### 7. Build & Deploy Static App
Build the static bundle:
```bash
npm run build
```
The output is in `dist/` and works with any static host:
- **Cloudflare Workers / Pages (Recommended)**: Connect your GitHub repo with build command `npm run build` and output directory `dist` (uses `wrangler.jsonc` with `single-page-application` handling and `.node-version`). Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Settings → Environment variables.
- **Vercel / Netlify**: Set build command `npm run build`, output directory `dist`, and add `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` in environment variables. Also add an SPA fallback rewrite (`/* -> /index.html`).
- **AWS S3 + CloudFront**: Sync `dist/` to your private S3 bucket, configure CloudFront Origin Access Control (OAC), and set custom error responses (`403`/`404` → `/index.html`, HTTP `200`).
