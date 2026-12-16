-- Cloudpath Private Recovery Section Migration (additive, strict owner RLS)
-- Run in Supabase SQL Editor. Preserves all existing data and RLS.

-- 1. Daily Recovery Check-ins (one per day per user)
create table if not exists public.recovery_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  status text not null check (status in ('clean', 'slip')),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists recovery_checkins_user_date_idx
  on public.recovery_checkins (user_id, date desc);

-- 2. Slip Logs (fast <30s reflection + next step)
create table if not exists public.recovery_slips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  local_date date not null,
  time_of_day text not null default '' check (char_length(time_of_day) <= 40),
  place text not null default '' check (char_length(place) <= 120),
  feeling text not null default '' check (char_length(feeling) <= 120),
  trigger text not null default '' check (char_length(trigger) <= 120),
  next_step text not null default '' check (char_length(next_step) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists recovery_slips_user_date_idx
  on public.recovery_slips (user_id, occurred_at desc);

-- 3. Urge Reset Logs (10-min urge timer outcomes)
create table if not exists public.recovery_urges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  local_date date not null,
  intensity_before integer not null check (intensity_before between 1 and 5),
  intensity_after integer check (intensity_after between 1 and 5),
  action_taken text not null default '' check (char_length(action_taken) <= 160),
  resisted boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists recovery_urges_user_date_idx
  on public.recovery_urges (user_id, occurred_at desc);

-- 4. 30-Day Article Progress & Reflections
create table if not exists public.recovery_articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_number integer not null check (day_number between 1 and 30),
  read_date date not null,
  reflection text not null default '' check (char_length(reflection) <= 2000),
  created_at timestamptz not null default now(),
  unique (user_id, day_number)
);

create index if not exists recovery_articles_user_day_idx
  on public.recovery_articles (user_id, day_number asc);

-- Privileges & Strict Owner RLS on all 4 tables
do $$
declare
  tbl text;
  tables text[] := array[
    'recovery_checkins',
    'recovery_slips',
    'recovery_urges',
    'recovery_articles'
  ];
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
