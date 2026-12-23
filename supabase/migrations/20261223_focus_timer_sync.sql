-- Cloudpath Cross-Device Live Timer Sync Migration
-- Stores the active Pomodoro / Stopwatch state per user with Realtime enabled and strict RLS.

create table if not exists public.focus_timer_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on table public.focus_timer_state to authenticated;
grant all on table public.focus_timer_state to service_role;

alter table public.focus_timer_state enable row level security;

drop policy if exists "focus_timer_state_select_own" on public.focus_timer_state;
create policy "focus_timer_state_select_own" on public.focus_timer_state
  for select using (auth.uid() = user_id);

drop policy if exists "focus_timer_state_insert_own" on public.focus_timer_state;
create policy "focus_timer_state_insert_own" on public.focus_timer_state
  for insert with check (auth.uid() = user_id);

drop policy if exists "focus_timer_state_update_own" on public.focus_timer_state;
create policy "focus_timer_state_update_own" on public.focus_timer_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "focus_timer_state_delete_own" on public.focus_timer_state;
create policy "focus_timer_state_delete_own" on public.focus_timer_state
  for delete using (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'focus_timer_state'
  ) then
    alter publication supabase_realtime add table public.focus_timer_state;
  end if;
exception
  when undefined_object then null;
end $$;
