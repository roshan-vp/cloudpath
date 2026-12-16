# Cloudpath

A private, single-user cloud-career habit, task, learning-science, and AI coach tracker built with **Vite + React + TypeScript + Tailwind CSS** and **Supabase** (Auth, Postgres + RLS, Storage, Edge Functions). Designed as a static SPA deployable to Vercel, Netlify, or AWS S3 + CloudFront.

## Features
- **Single-user Auth**: Email + password sign-in only (no sign-up or reset UI), protected routes, persistent session.
- **Live Clock & Personal Deadlines**: Running `HH:MM:SS` clock in the top-right corner with custom countdown timers (`Dd HH:MM:SS`).
- **Editable To-Do List**: Starts clean (no hardcoded tasks). Add with `Enter`, inline edit title/notes/priority/category/due date, Today Top 3 Must-Do focus, drag-and-drop reordering, filters (`All`, `Today`, `Upcoming`, `Overdue`, `Done`), search, sort, optimistic updates, and 5-second Undo delete toast.
- **Habit & Focus Tracker**: Streak counter (`current`, `best`, `total`, 7-day dots, `"never miss twice"`), **Bad-day 10-min mode**, 5-item daily checklist + `"Today I learned"` + `"Tomorrow's first action"`, Pomodoro (`25/5`, `50/10`) + Stopwatch with laps, **combined study hours** across Today / Week / Month / All-Time, Sunday Weekly Review, 16-week heatmap, and 4-quarter Roadmap.
- **Learning Lab**: SM-2 spaced repetition flashcards with pre-reveal confidence & calibration chart, Active Recall log, searchable Error Log with `"Review old mistakes"`, weekly `"Teach it out loud"` microphone recordings saved to private Supabase Storage (`teach-audio`), and Skill Mastery matrix.
- **Read-Only Notion Integration**: `notion-tasks` Edge Function verifying caller JWT and querying Notion's current `/v1/data_sources/{id}/query` API (`Notion-Version: 2026-03-11`).
- **Cloudpath Coach (Free-tier AI)**: Streaming `coach` Edge Function with failover across Google Gemini (`gemini-2.5-flash` / `gemini-2.5-flash-lite`), Groq (`openai/gpt-oss-120b`), and OpenRouter (`openrouter/free`), 40 msgs/day cap (`ai_usage`), daily cached briefing, Coach / Mentor / Interview modes, and `Approve / Edit / Reject` confirm cards for proposed actions.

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

Set your Notion and free-tier AI Coach secrets (stored only in Supabase, never in the frontend or repo):
```bash
# Notion (optional if you use the Notion tab)
npx supabase secrets set NOTION_TOKEN=secret_xxx NOTION_DATABASE_ID=your_database_uuid

# Free-tier AI Coach (Google AI Studio primary + optional free backups)
npx supabase secrets set GEMINI_API_KEY=your_gemini_ai_studio_key
npx supabase secrets set GROQ_API_KEY=your_groq_free_key
npx supabase secrets set OPENROUTER_API_KEY=your_openrouter_free_key
```
> **Notion property names**: Edit `supabase/functions/notion-tasks/config.ts` if your Notion database uses property names other than `Name`, `Status`, or `Due`. Make sure your Notion database is shared with your Notion integration connection.

> **AI providers**: Edit `supabase/functions/coach/providers.ts` to customize models, limits, or failover order.

### 5. Deploy Edge Functions
```bash
npx supabase functions deploy notion-tasks
npx supabase functions deploy coach
npx supabase functions deploy daily-briefing
```
*(All three functions verify the caller's Supabase JWT using the `anon` client so RLS applies cleanly and never expose `service_role`.)*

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
- **Vercel / Netlify**: Set build command `npm run build`, output directory `dist`, and add `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` in environment variables. Also add an SPA fallback rewrite (`/* -> /index.html`).
- **AWS S3 + CloudFront**: Sync `dist/` to your private S3 bucket, configure CloudFront Origin Access Control (OAC), and set custom error responses (`403`/`404` → `/index.html`, HTTP `200`).
