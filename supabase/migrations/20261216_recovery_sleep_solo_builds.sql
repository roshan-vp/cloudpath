-- Cloudpath Phase 2 & 3 Migration: Sleep/Wake times + Solo Builds ("Built without tutorial")
-- Additive & idempotent; preserves all existing data and RLS policies.

alter table public.checkins
  add column if not exists sleep_time time,
  add column if not exists wake_time time;

create table if not exists public.solo_builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null default current_date,
  what_built text not null check (char_length(trim(what_built)) > 0 and char_length(what_built) <= 240),
  where_stuck text not null default '' check (char_length(where_stuck) <= 2000),
  what_learned text not null default '' check (char_length(what_learned) <= 2000),
  github_url text not null default '' check (char_length(github_url) <= 400),
  created_at timestamptz not null default now()
);

create index if not exists solo_builds_user_date_idx on public.solo_builds (user_id, date desc);

grant select, insert, update, delete on table public.solo_builds to authenticated;
grant all on table public.solo_builds to service_role;
alter table public.solo_builds enable row level security;

drop policy if exists "solo_builds_select_own" on public.solo_builds;
create policy "solo_builds_select_own" on public.solo_builds
  for select using (auth.uid() = user_id);

drop policy if exists "solo_builds_insert_own" on public.solo_builds;
create policy "solo_builds_insert_own" on public.solo_builds
  for insert with check (auth.uid() = user_id);

drop policy if exists "solo_builds_update_own" on public.solo_builds;
create policy "solo_builds_update_own" on public.solo_builds
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "solo_builds_delete_own" on public.solo_builds;
create policy "solo_builds_delete_own" on public.solo_builds
  for delete using (auth.uid() = user_id);
