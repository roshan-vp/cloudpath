-- Cloudpath Gamification, Habits, Streak Shields & Bot Profile Migration
-- Run in Supabase SQL Editor (idempotent).

create extension if not exists "pgcrypto";

-- 1. XP Events ledger (points awarded server-side via award_xp RPC)
create table if not exists public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  source text not null check (
    source in (
      'focus',
      'task',
      'checklist',
      'habit',
      'avoid_clean',
      'slip',
      'review',
      'flashcard',
      'proof',
      'bonus'
    )
  ),
  ref_id text,
  points integer not null check (points between -200 and 500),
  counts_toward_level boolean not null default true,
  note text not null default '' check (char_length(note) <= 400)
);

create index if not exists xp_events_user_created_idx on public.xp_events (user_id, created_at desc);
create index if not exists xp_events_user_source_ref_idx on public.xp_events (user_id, source, ref_id);

-- 2. Build & Avoid Habits
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0 and char_length(name) <= 100),
  type text not null check (type in ('build', 'avoid')),
  icon text not null default 'sparkles' check (char_length(icon) <= 40),
  penalty integer not null default -10 check (penalty between -20 and -5),
  is_private boolean not null default false,
  neutral_label text not null default 'Private habit' check (char_length(neutral_label) <= 80),
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists habits_user_pos_idx on public.habits (user_id, type, position);

-- 3. Daily Habit Logs
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  date date not null,
  status text not null check (status in ('done', 'clean', 'slip')),
  created_at timestamptz not null default now(),
  unique (habit_id, date)
);

create index if not exists habit_logs_user_date_idx on public.habit_logs (user_id, date desc);
create index if not exists habit_logs_habit_date_idx on public.habit_logs (habit_id, date desc);

-- 4. User Settings (editable XP config, bot profile, custom checklist items, streak shields, privacy)
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  xp_config jsonb not null default '{}'::jsonb,
  bot_profile jsonb not null default '{}'::jsonb,
  daily_checklist_items jsonb not null default '[]'::jsonb,
  include_private_in_exports boolean not null default false,
  streak_shields_used date[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- RLS & Privileges
grant usage on schema public to authenticated, service_role;

-- xp_events: authenticated users can read/delete (for undo), but INSERT goes through award_xp() RPC
grant select, delete on table public.xp_events to authenticated;
grant all on table public.xp_events to service_role;
alter table public.xp_events enable row level security;

drop policy if exists "xp_events_select_own" on public.xp_events;
create policy "xp_events_select_own" on public.xp_events
  for select using (auth.uid() = user_id);

drop policy if exists "xp_events_delete_own" on public.xp_events;
create policy "xp_events_delete_own" on public.xp_events
  for delete using (auth.uid() = user_id);

-- habits, habit_logs, user_settings: standard owner CRUD
do $$
declare
  tbl text;
  tables text[] := array['habits', 'habit_logs', 'user_settings'];
begin
  foreach tbl in array tables loop
    execute format('grant select, insert, update, delete on table public.%I to authenticated;', tbl);
    execute format('grant all on table public.%I to service_role;', tbl);
    execute format('alter table public.%I enable row level security;', tbl);

    execute format('drop policy if exists "%I_select_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%I_select_own" on public.%I for select using (auth.uid() = user_id);',
      tbl, tbl
    );

    execute format('drop policy if exists "%I_insert_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%I_insert_own" on public.%I for insert with check (auth.uid() = user_id);',
      tbl, tbl
    );

    execute format('drop policy if exists "%I_update_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%I_update_own" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);',
      tbl, tbl
    );

    execute format('drop policy if exists "%I_delete_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%I_delete_own" on public.%I for delete using (auth.uid() = user_id);',
      tbl, tbl
    );
  end loop;
end $$;

-- Helper: level from total Skill XP (Level 1 = 0 XP, Level N >= 2 requires round(100 * N^1.5))
create or replace function public.compute_level_from_xp(p_xp integer)
returns integer
language plpgsql
immutable
as $$
declare
  lvl integer := 1;
  next_req integer;
begin
  if coalesce(p_xp, 0) <= 0 then
    return 1;
  end if;
  loop
    next_req := round(100 * power((lvl + 1)::numeric, 1.5))::integer;
    exit when p_xp < next_req or lvl >= 100;
    lvl := lvl + 1;
  end loop;
  return lvl;
end;
$$;

grant execute on function public.compute_level_from_xp(integer) to authenticated, service_role;

-- 5. user_stats view (security_invoker respects RLS)
create or replace view public.user_stats
with (security_invoker = true) as
with xp_agg as (
  select
    user_id,
    coalesce(sum(points) filter (where counts_toward_level and points > 0), 0)::integer as total_skill_xp,
    coalesce(
      sum(points) filter (where created_at >= date_trunc('week', now())),
      0
    )::integer as weekly_balance,
    coalesce(
      sum(points) filter (
        where created_at >= (date_trunc('week', now()) - interval '7 days')
          and created_at < date_trunc('week', now())
      ),
      0
    )::integer as last_week_balance
  from public.xp_events
  group by user_id
),
streak_days as (
  select distinct user_id, date
  from public.checkins
  where done = true
),
streak_runs as (
  select
    user_id,
    date,
    date - (row_number() over (partition by user_id order by date))::integer as grp
  from streak_days
),
streak_lengths as (
  select
    user_id,
    min(date) as start_date,
    max(date) as end_date,
    count(*)::integer as len
  from streak_runs
  group by user_id, grp
),
streak_agg as (
  select
    user_id,
    coalesce(max(len), 0)::integer as best_streak,
    coalesce(max(len) filter (where end_date >= current_date - 1), 0)::integer as current_streak
  from streak_lengths
  group by user_id
),
all_users as (
  select user_id from xp_agg
  union
  select user_id from streak_agg
  union
  select user_id from public.user_settings
)
select
  u.user_id,
  coalesce(x.total_skill_xp, 0)::integer as total_skill_xp,
  public.compute_level_from_xp(coalesce(x.total_skill_xp, 0)) as level,
  coalesce(x.weekly_balance, 0)::integer as weekly_balance,
  coalesce(x.last_week_balance, 0)::integer as last_week_balance,
  coalesce(s.current_streak, 0)::integer as current_streak,
  coalesce(s.best_streak, 0)::integer as best_streak
from all_users u
left join xp_agg x on x.user_id = u.user_id
left join streak_agg s on s.user_id = u.user_id;

grant select on public.user_stats to authenticated, service_role;

-- 6. Server-side XP Award RPC (enforces caps, 60s task delay, slip cap, bounce-back bonus)
create or replace function public.award_xp(
  p_source text,
  p_ref_id text default null,
  p_note text default '',
  p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cfg jsonb := '{}'::jsonb;
  v_now timestamptz := now();
  v_today_start timestamptz := date_trunc('day', now());
  v_points integer := 0;
  v_counts_level boolean := true;
  v_note text := coalesce(nullif(trim(p_note), ''), initcap(replace(p_source, '_', ' ')));
  v_event public.xp_events%rowtype;
  v_recovery public.xp_events%rowtype;
  v_has_recovery boolean := false;
  v_count_today integer := 0;
  v_xp_today integer := 0;
  v_slip_today integer := 0;
  v_task_row public.tasks%rowtype;
  v_habit_row public.habits%rowtype;
  v_recent_slip public.xp_events%rowtype;
  v_minutes integer;
  v_streak_days integer;
  v_cfg_val integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_source not in (
    'focus', 'task', 'checklist', 'habit', 'avoid_clean',
    'slip', 'review', 'flashcard', 'proof', 'bonus'
  ) then
    raise exception 'Invalid XP source: %', p_source;
  end if;

  select xp_config into v_cfg
  from public.user_settings
  where user_id = v_uid;
  v_cfg := coalesce(v_cfg, '{}'::jsonb);

  -- Deduplicate toggleable / once-per-ref awards
  if p_ref_id is not null and p_source in ('task', 'checklist', 'habit', 'avoid_clean', 'proof', 'review', 'bonus') then
    if exists (
      select 1 from public.xp_events
      where user_id = v_uid and source = p_source and ref_id = p_ref_id
    ) then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Already awarded');
    end if;
  end if;

  -- Determine server-validated points per source
  if p_source = 'focus' then
    select count(*)::integer into v_count_today
    from public.xp_events
    where user_id = v_uid and source = 'focus' and created_at >= v_today_start;

    if v_count_today >= 8 then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Daily cap reached (8 focus sessions/day)');
    end if;

    v_minutes := coalesce((p_meta->>'minutes')::integer, 25);
    if v_minutes < 10 then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Minimum 10 minutes required for focus XP');
    elsif v_minutes >= 45 then
      v_cfg_val := coalesce((v_cfg->>'focus50')::integer, 30);
      v_points := greatest(5, least(100, v_cfg_val));
    else
      v_cfg_val := coalesce((v_cfg->>'focus25')::integer, 15);
      v_points := greatest(5, least(100, v_cfg_val));
    end if;

  elsif p_source = 'task' then
    if p_ref_id is null then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Missing task id');
    end if;

    select * into v_task_row
    from public.tasks
    where id = p_ref_id::uuid and user_id = v_uid;

    if not found then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Task not found');
    end if;

    if v_task_row.created_at > v_now - interval '60 seconds' then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Completed within 60s of creation (no XP)');
    end if;

    select count(*)::integer into v_count_today
    from public.xp_events
    where user_id = v_uid and source = 'task' and created_at >= v_today_start;

    if v_count_today >= 10 then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Daily cap reached (10 tasks/day)');
    end if;

    if v_task_row.priority = 'high' then
      v_points := greatest(1, least(100, coalesce((v_cfg->>'taskHigh')::integer, 20)));
    elsif v_task_row.priority = 'low' then
      v_points := greatest(1, least(100, coalesce((v_cfg->>'taskLow')::integer, 5)));
    else
      v_points := greatest(1, least(100, coalesce((v_cfg->>'taskMedium')::integer, 10)));
    end if;

  elsif p_source = 'checklist' then
    v_points := greatest(1, least(50, coalesce((v_cfg->>'checklistItem')::integer, 5)));

  elsif p_source = 'habit' then
    v_points := greatest(1, least(50, coalesce((v_cfg->>'positiveHabit')::integer, 10)));

  elsif p_source = 'avoid_clean' then
    v_points := greatest(1, least(50, coalesce((v_cfg->>'avoidClean')::integer, 10)));

  elsif p_source = 'slip' then
    v_counts_level := false;
    v_points := -10;
    if p_meta ? 'habit_id' and nullif(p_meta->>'habit_id', '') is not null then
      select * into v_habit_row
      from public.habits
      where id = (p_meta->>'habit_id')::uuid and user_id = v_uid and type = 'avoid';
      if found then
        v_points := greatest(-20, least(-5, v_habit_row.penalty));
      end if;
    end if;

    select coalesce(sum(points), 0)::integer into v_slip_today
    from public.xp_events
    where user_id = v_uid and source = 'slip' and created_at >= v_today_start;

    -- Daily penalty cap of -30
    if v_slip_today <= -30 then
      v_points := 0;
    elsif v_slip_today + v_points < -30 then
      v_points := -30 - v_slip_today;
    end if;

  elsif p_source = 'flashcard' then
    select coalesce(sum(points), 0)::integer into v_xp_today
    from public.xp_events
    where user_id = v_uid and source = 'flashcard' and created_at >= v_today_start;

    if v_xp_today >= 50 then
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Daily cap reached (50 flashcard XP/day)');
    end if;
    v_points := greatest(1, least(10, coalesce((v_cfg->>'flashcardEach')::integer, 1)));
    if v_xp_today + v_points > 50 then
      v_points := 50 - v_xp_today;
    end if;

  elsif p_source = 'review' then
    if coalesce(p_meta->>'kind', '') = 'error_fix' then
      v_points := greatest(1, least(100, coalesce((v_cfg->>'errorLogFix')::integer, 10)));
    else
      v_points := greatest(1, least(200, coalesce((v_cfg->>'weeklyReview')::integer, 25)));
    end if;

  elsif p_source = 'proof' then
    v_points := greatest(10, least(500, coalesce((v_cfg->>'roadmapProof')::integer, 100)));

  elsif p_source = 'bonus' then
    if coalesce(p_meta->>'kind', '') = 'checklist_all' then
      v_points := greatest(1, least(100, coalesce((v_cfg->>'checklistAllBonus')::integer, 10)));
    elsif coalesce(p_meta->>'kind', '') = 'flashcard_queue' then
      v_points := greatest(1, least(100, coalesce((v_cfg->>'flashcardQueueClear')::integer, 10)));
    elsif coalesce(p_meta->>'kind', '') = 'weekly_5of7' then
      v_points := greatest(1, least(200, coalesce((v_cfg->>'weeklyFiveDaysBonus')::integer, 50)));
    elsif coalesce(p_meta->>'kind', '') = 'daily_done' then
      v_streak_days := greatest(0, least(365, coalesce((p_meta->>'streakDays')::integer, 1)));
      v_points := greatest(1, least(100, coalesce((v_cfg->>'dailyDone')::integer, 20)))
        + least(
            greatest(0, least(100, coalesce((v_cfg->>'streakBonusCap')::integer, 30))),
            v_streak_days * greatest(0, least(20, coalesce((v_cfg->>'streakBonusPerDay')::integer, 2)))
          );
    else
      return jsonb_build_object('awarded', false, 'points', 0, 'reason', 'Unknown bonus kind');
    end if;
  end if;

  insert into public.xp_events (user_id, source, ref_id, points, counts_toward_level, note)
  values (v_uid, p_source, p_ref_id, v_points, v_counts_level, left(v_note, 400))
  returning * into v_event;

  -- Recovery ("Bounce-back") bonus if completing focus within 2 hours after a slip
  if p_source = 'focus' then
    select * into v_recent_slip
    from public.xp_events
    where user_id = v_uid
      and source = 'slip'
      and created_at >= v_now - interval '2 hours'
    order by created_at desc
    limit 1;

    if found and not exists (
      select 1 from public.xp_events
      where user_id = v_uid and source = 'bonus' and ref_id = 'bounce:' || v_recent_slip.id::text
    ) then
      insert into public.xp_events (user_id, source, ref_id, points, counts_toward_level, note)
      values (
        v_uid,
        'bonus',
        'bounce:' || v_recent_slip.id::text,
        greatest(1, least(50, coalesce((v_cfg->>'bounceBackBonus')::integer, 10))),
        true,
        'Bounce-back bonus'
      )
      returning * into v_recovery;
      v_has_recovery := true;
    end if;
  end if;

  return jsonb_build_object(
    'awarded', true,
    'points', v_points,
    'event', to_jsonb(v_event),
    'recovery_event', case when v_has_recovery then to_jsonb(v_recovery) else null end
  );
end;
$$;

grant execute on function public.award_xp(text, text, text, jsonb) to authenticated, service_role;

-- 7. Revoke XP when unchecking an item
create or replace function public.revoke_xp(
  p_source text,
  p_ref_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_removed integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  with deleted as (
    delete from public.xp_events
    where user_id = v_uid
      and source = p_source
      and ref_id = p_ref_id
    returning points
  )
  select coalesce(sum(points), 0)::integer into v_removed from deleted;

  return v_removed;
end;
$$;

grant execute on function public.revoke_xp(text, text) to authenticated, service_role;

-- 8. Undo the most recent XP event
create or replace function public.undo_last_xp_event()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted public.xp_events%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  delete from public.xp_events
  where id = (
    select id from public.xp_events
    where user_id = v_uid
    order by created_at desc
    limit 1
  )
  returning * into v_deleted;

  if not found then
    return jsonb_build_object('undone', false);
  end if;

  return jsonb_build_object('undone', true, 'event', to_jsonb(v_deleted));
end;
$$;

grant execute on function public.undo_last_xp_event() to authenticated, service_role;
