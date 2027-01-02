-- Cloudpath Proof-Driven Roadmap & Job Track Migration
-- Strict Row Level Security (owner-only read/write) with Realtime enabled.

create table if not exists public.roadmap_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  node text not null check (char_length(trim(node)) > 0 and char_length(node) <= 60),
  status text not null check (status in ('passed', 'stuck', 'reopened')),
  proof_link text not null default '' check (char_length(proof_link) <= 1000),
  note text not null default '' check (char_length(note) <= 4000),
  date timestamptz,
  solo_verified boolean not null default false,
  cost_confirmed boolean not null default false,
  retest_passed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, node)
);

create index if not exists roadmap_progress_user_node_idx
  on public.roadmap_progress (user_id, node);

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company text not null check (char_length(trim(company)) > 0 and char_length(company) <= 120),
  role text not null check (char_length(trim(role)) > 0 and char_length(role) <= 120),
  applied_date date not null default current_date,
  reply text not null default 'Waiting' check (char_length(reply) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists job_applications_user_date_idx
  on public.job_applications (user_id, applied_date desc);

do $$
declare
  tbl text;
  tables text[] := array['roadmap_progress', 'job_applications'];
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

do $$
declare
  tbl text;
  tables text[] := array['roadmap_progress', 'job_applications'];
begin
  foreach tbl in array tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    end if;
  end loop;
exception
  when undefined_object then null;
end $$;
