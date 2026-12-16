-- Cloudpath Todoist-style Task Enhancements Migration
-- Adds recurrence, labels, and subtasks JSONB to public.tasks (idempotent).

alter table public.tasks
  add column if not exists recurrence text;

alter table public.tasks
  add column if not exists labels text[] not null default '{}';

alter table public.tasks
  add column if not exists subtasks jsonb not null default '[]'::jsonb;
