-- Cloudpath WhatsApp (CallMeBot) Deadline Alerts Migration
-- Adds opt-in WhatsApp notification config to user_settings and deduplication tracking to deadlines.
-- Existing RLS policies (auth.uid() = user_id) remain unchanged.

alter table public.user_settings
  add column if not exists whatsapp_alerts_enabled boolean not null default false;

alter table public.user_settings
  add column if not exists whatsapp_phone text not null default '';

alter table public.user_settings
  add column if not exists whatsapp_apikey text not null default '';

alter table public.deadlines
  add column if not exists whatsapp_notified_stages text[] not null default '{}';
