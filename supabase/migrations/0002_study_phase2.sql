-- =====================================================================
-- GIAI ĐOẠN 2: HỌC TẬP (STUDENT DASHBOARD), KẾ HOẠCH 12 TUẦN & POMODORO
-- =====================================================================

-- 1. Môn học
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null default '',
  name text not null,
  semester text not null default '',
  status text not null default 'in_progress' check (status in ('completed', 'in_progress', 'planned')),
  color text not null default '#3b82f6',
  credits integer not null default 3 check (credits >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.courses enable row level security;
drop policy if exists "courses_owner_all" on public.courses;
create policy "courses_owner_all" on public.courses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.handle_updated_at();

-- 2. Bài tập lớn & Kỳ thi của từng môn học
create table if not exists public.course_deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  kind text not null default 'assignment' check (kind in ('assignment', 'exam')),
  start_date date,
  due_date date not null,
  notes text not null default '',
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.course_deadlines enable row level security;
drop policy if exists "course_deadlines_owner_all" on public.course_deadlines;
create policy "course_deadlines_owner_all" on public.course_deadlines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 3. Mục tiêu 12 tuần & Nhiệm vụ lớn (Milestone)
create table if not exists public.goals_12w (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  cycle_name text not null default 'Chu kỳ 12 tuần',
  cycle_start_date date not null default current_date,
  cycle_end_date date not null default (current_date + interval '84 days')::date,
  color text not null default '#2f6f5e',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.goals_12w enable row level security;
drop policy if exists "goals_12w_owner_all" on public.goals_12w;
create policy "goals_12w_owner_all" on public.goals_12w
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_goals_12w_updated_at on public.goals_12w;
create trigger trg_goals_12w_updated_at
  before update on public.goals_12w
  for each row execute function public.handle_updated_at();

create table if not exists public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals_12w(id) on delete cascade,
  title text not null,
  week_number integer check (week_number is null or (week_number >= 1 and week_number <= 12)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.goal_milestones enable row level security;
drop policy if exists "goal_milestones_owner_all" on public.goal_milestones;
create policy "goal_milestones_owner_all" on public.goal_milestones
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Gắn khóa ngoại từ calendar_events & tasks về bảng giai đoạn 2 (an toàn khi chạy lại)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fk_calendar_events_course'
  ) then
    alter table public.calendar_events
      add constraint fk_calendar_events_course
      foreign key (course_id) references public.courses(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'fk_tasks_course'
  ) then
    alter table public.tasks
      add constraint fk_tasks_course
      foreign key (course_id) references public.courses(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'fk_tasks_deadline'
  ) then
    alter table public.tasks
      add constraint fk_tasks_deadline
      foreign key (deadline_id) references public.course_deadlines(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'fk_tasks_milestone'
  ) then
    alter table public.tasks
      add constraint fk_tasks_milestone
      foreign key (milestone_id) references public.goal_milestones(id) on delete set null;
  end if;
end $$;

-- 4. Bảng nối các việc cần làm vào khung giờ tự học
create table if not exists public.event_tasks (
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (event_id, task_id)
);

alter table public.event_tasks enable row level security;
drop policy if exists "event_tasks_owner_all" on public.event_tasks;
create policy "event_tasks_owner_all" on public.event_tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. Phiên tập trung Pomodoro
create table if not exists public.pomodoro_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.calendar_events(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  task_ids uuid[] not null default '{}',
  focus_minutes integer not null check (focus_minutes > 0),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  label text not null default 'Phiên tập trung',
  created_at timestamptz not null default now()
);

create index if not exists idx_pomodoro_user_started on public.pomodoro_sessions(user_id, started_at);
alter table public.pomodoro_sessions enable row level security;
drop policy if exists "pomodoro_owner_all" on public.pomodoro_sessions;
create policy "pomodoro_owner_all" on public.pomodoro_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
