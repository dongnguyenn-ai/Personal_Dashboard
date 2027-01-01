-- Allow expanded built-in and user-created custom event types on calendar_events.

alter table if exists public.calendar_events
  drop constraint if exists calendar_events_event_type_check;

alter table if exists public.calendar_events
  add constraint calendar_events_event_type_check
  check (length(trim(event_type)) > 0);

create table if not exists public.custom_event_types (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  color text not null default '#6366f1',
  default_minutes integer not null default 60 check (default_minutes between 5 and 1440),
  has_cost boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.custom_event_types enable row level security;

drop policy if exists "custom_event_types_owner" on public.custom_event_types;
create policy "custom_event_types_owner" on public.custom_event_types
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on table public.custom_event_types to authenticated, service_role;
