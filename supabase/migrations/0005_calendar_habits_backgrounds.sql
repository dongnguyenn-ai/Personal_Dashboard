-- Additive migration for Google Calendar customization, Habits, Per-page Wallpapers, and Task manual ordering.

alter table if exists public.calendar_events
  add column if not exists icon text,
  add column if not exists color text,
  add column if not exists reminders jsonb not null default '[]'::jsonb;

alter table if exists public.tasks
  add column if not exists sort_order integer;

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  icon text not null default 'flame',
  color text not null default '#33B679',
  weekly_target integer not null default 7 check (weekly_target between 1 and 7),
  linked_source text check (linked_source in ('water_goal', 'meditation', 'sleep_early')),
  created_at timestamptz not null default now()
);

create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  log_date date not null,
  completed boolean not null default true,
  unique (habit_id, log_date)
);

create table if not exists public.page_backgrounds (
  user_id uuid not null references auth.users (id) on delete cascade,
  pathname text not null,
  kind text not null check (kind in ('image', 'gradient')),
  value text not null,
  overlay_opacity numeric(3, 2) not null default 0.65,
  updated_at timestamptz not null default now(),
  primary key (user_id, pathname)
);

create index if not exists idx_habits_user on public.habits (user_id);
create index if not exists idx_habit_logs_user_date on public.habit_logs (user_id, log_date);

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.page_backgrounds enable row level security;

drop policy if exists "habits_owner" on public.habits;
create policy "habits_owner" on public.habits for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "habit_logs_owner" on public.habit_logs;
create policy "habit_logs_owner" on public.habit_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "page_backgrounds_owner" on public.page_backgrounds;
create policy "page_backgrounds_owner" on public.page_backgrounds for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
