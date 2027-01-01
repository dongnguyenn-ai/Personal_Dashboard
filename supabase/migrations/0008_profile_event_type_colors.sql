-- Store user's custom default colors for built-in and custom calendar event types.

alter table if exists public.profiles
  add column if not exists event_type_colors jsonb not null default '{}'::jsonb;
