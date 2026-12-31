-- Cloudpath Daily Morning & End-of-Day Reflections Migration
-- Strict owner-only RLS with Realtime enabled for cross-device sync.

create table if not exists public.daily_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  morning_grounding text not null default '' check (char_length(morning_grounding) <= 2000),
  morning_priority text not null default '' check (char_length(morning_priority) <= 2000),
  morning_guardrail text not null default '' check (char_length(morning_guardrail) <= 2000),
  evening_learned text not null default '' check (char_length(evening_learned) <= 2000),
  evening_disagreed text not null default '' check (char_length(evening_disagreed) <= 2000),
  evening_life_link text not null default '' check (char_length(evening_life_link) <= 2000),
  evening_differently text not null default '' check (char_length(evening_differently) <= 2000),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists daily_reflections_user_date_idx
  on public.daily_reflections (user_id, date desc);

grant select, insert, update, delete on table public.daily_reflections to authenticated;
grant all on table public.daily_reflections to service_role;

alter table public.daily_reflections enable row level security;

drop policy if exists "daily_reflections_select_own" on public.daily_reflections;
create policy "daily_reflections_select_own" on public.daily_reflections
  for select using (auth.uid() = user_id);

drop policy if exists "daily_reflections_insert_own" on public.daily_reflections;
create policy "daily_reflections_insert_own" on public.daily_reflections
  for insert with check (auth.uid() = user_id);

drop policy if exists "daily_reflections_update_own" on public.daily_reflections;
create policy "daily_reflections_update_own" on public.daily_reflections
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_reflections_delete_own" on public.daily_reflections;
create policy "daily_reflections_delete_own" on public.daily_reflections
  for delete using (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'daily_reflections'
  ) then
    alter publication supabase_realtime add table public.daily_reflections;
  end if;
exception
  when undefined_object then null;
end $$;
