-- =====================================================================
-- GIAI ĐOẠN 1: LỊCH TRUNG TÂM, NƯỚC UỐNG, VIỆC CẦN LÀM & SỔ CHI TIÊU
-- Hỗ trợ bảo mật theo từng dòng dữ liệu (Row Level Security - RLS)
-- =====================================================================

create extension if not exists "pgcrypto";

-- Hàm cập nhật updated_at tự động
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- 1. Hồ sơ & Cài đặt cá nhân
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Người dùng',
  timezone text not null default 'Asia/Ho_Chi_Minh',
  daily_water_goal_ml integer not null default 2000 check (daily_water_goal_ml > 0),
  daily_calorie_goal integer not null default 2100 check (daily_calorie_goal > 0),
  daily_sugar_limit_g numeric(6,1) not null default 35,
  target_bedtime text not null default '23:30',
  target_sleep_hours numeric(4,2) not null default 7.5,
  stale_task_days integer not null default 14 check (stale_task_days >= 1),
  pomodoro_focus_minutes integer not null default 25,
  pomodoro_short_break_minutes integer not null default 5,
  pomodoro_long_break_minutes integer not null default 15,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
drop policy if exists "profiles_self_select" on public.profiles;
create policy "profiles_self_select" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles_self_insert" on public.profiles;
create policy "profiles_self_insert" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles for update using (auth.uid() = id);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 2. Bảng trung tâm Lịch (6 loại sự kiện có khung giờ)
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  event_type text not null check (event_type in ('meditation', 'workout', 'meal', 'fixed_schedule', 'self_study', 'sleep')),
  start_at timestamptz not null,
  end_at timestamptz not null,
  journal_note text not null default '',
  cost_amount numeric(14,0) not null default 0 check (cost_amount >= 0),
  course_id uuid,
  external_source text,
  external_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_event_time_range check (end_at > start_at)
);

create index if not exists idx_calendar_events_user_start on public.calendar_events(user_id, start_at);
create unique index if not exists idx_calendar_events_external
  on public.calendar_events(user_id, external_source, external_id)
  where external_source is not null and external_id is not null;

alter table public.calendar_events enable row level security;
drop policy if exists "calendar_events_owner_all" on public.calendar_events;
create policy "calendar_events_owner_all" on public.calendar_events
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_calendar_events_updated_at on public.calendar_events;
create trigger trg_calendar_events_updated_at
  before update on public.calendar_events
  for each row execute function public.handle_updated_at();

-- 3. Nhật ký nước uống (không chiếm khung giờ trên lưới lịch)
create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null default current_date,
  drink_type text not null default 'Nước lọc',
  volume_ml integer not null check (volume_ml > 0 and volume_ml <= 5000),
  calories_kcal numeric(8,1) not null default 0,
  sugar_g numeric(8,1) not null default 0,
  cost_amount numeric(14,0) not null default 0 check (cost_amount >= 0),
  note text not null default '',
  is_ai_estimated boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_water_logs_user_date on public.water_logs(user_id, log_date);
alter table public.water_logs enable row level security;
drop policy if exists "water_logs_owner_all" on public.water_logs;
create policy "water_logs_owner_all" on public.water_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4. Danh mục thu chi & Giao dịch thu chi (đồng bộ 2 chiều với Lịch và Nước uống)
create table if not exists public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  color text not null default '#64748b',
  created_at timestamptz not null default now(),
  unique(user_id, slug, type)
);

alter table public.transaction_categories enable row level security;
drop policy if exists "tx_categories_owner_all" on public.transaction_categories;
create policy "tx_categories_owner_all" on public.transaction_categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  title text not null,
  amount numeric(14,0) not null check (amount > 0),
  occurred_on date not null default current_date,
  category_id uuid references public.transaction_categories(id) on delete set null,
  note text not null default '',
  linked_event_id uuid references public.calendar_events(id) on delete cascade,
  linked_water_log_id uuid references public.water_logs(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_date on public.transactions(user_id, occurred_on);
create unique index if not exists idx_transactions_linked_event
  on public.transactions(linked_event_id) where linked_event_id is not null;
create unique index if not exists idx_transactions_linked_water
  on public.transactions(linked_water_log_id) where linked_water_log_id is not null;

alter table public.transactions enable row level security;
drop policy if exists "transactions_owner_all" on public.transactions;
create policy "transactions_owner_all" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.handle_updated_at();

-- 5. Phân loại việc & Danh sách việc cần làm
create table if not exists public.task_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  color text not null default '#475569',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique(user_id, slug)
);

alter table public.task_categories enable row level security;
drop policy if exists "task_categories_owner_all" on public.task_categories;
create policy "task_categories_owner_all" on public.task_categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category_id uuid references public.task_categories(id) on delete set null,
  priority text not null default 'important' check (priority in ('urgent_important', 'urgent', 'important', 'later')),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  start_date date,
  due_date date,
  scheduled_date date,
  remind_at timestamptz,
  course_id uuid,
  deadline_id uuid,
  milestone_id uuid,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_user_status on public.tasks(user_id, status);
alter table public.tasks enable row level security;
drop policy if exists "tasks_owner_all" on public.tasks;
create policy "tasks_owner_all" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.handle_updated_at();

-- 6. Tự động khởi tạo hồ sơ & danh mục mặc định khi đăng ký tài khoản mới
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  insert into public.task_categories (user_id, slug, name, color, is_system)
  values
    (new.id, 'study', 'Học tập', '#3b82f6', true),
    (new.id, 'goal_12w', 'Mục tiêu 12 tuần', '#2f6f5e', true),
    (new.id, 'personal', 'Cá nhân', '#8b5cf6', false)
  on conflict (user_id, slug) do nothing;

  insert into public.transaction_categories (user_id, slug, name, type, color)
  values
    (new.id, 'food', 'Ăn uống', 'expense', '#f59e0b'),
    (new.id, 'sport', 'Thể thao', 'expense', '#10b981'),
    (new.id, 'study', 'Học tập & Cà phê', 'expense', '#3b82f6'),
    (new.id, 'transport', 'Di chuyển', 'expense', '#6366f1'),
    (new.id, 'other_expense', 'Chi khác', 'expense', '#64748b'),
    (new.id, 'allowance', 'Trợ cấp', 'income', '#14b8a6'),
    (new.id, 'salary', 'Thu nhập / Làm thêm', 'income', '#22c55e'),
    (new.id, 'other_income', 'Thu khác', 'income', '#0ea5e9')
  on conflict (user_id, slug, type) do nothing;

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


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


-- =====================================================================
-- GIAI ĐOẠN 3: BỮA ĂN (AI), TẬP LUYỆN, GIẤC NGỦ, NHẠC THIỀN & KHO ẢNH
-- =====================================================================

-- 1. Chi tiết bữa ăn
create table if not exists public.meal_details (
  event_id uuid primary key references public.calendar_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_slot text not null default 'lunch' check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  dish_name text not null default '',
  image_path text,
  calories_kcal numeric(8,1) not null default 0,
  carbs_g numeric(8,1) not null default 0,
  protein_g numeric(8,1) not null default 0,
  fat_g numeric(8,1) not null default 0,
  sugar_g numeric(8,1) not null default 0,
  ai_confidence_note text not null default '',
  ai_estimated boolean not null default false,
  user_reviewed boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.meal_details enable row level security;
drop policy if exists "meal_details_owner_all" on public.meal_details;
create policy "meal_details_owner_all" on public.meal_details
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. Chi tiết buổi tập thể dục
create table if not exists public.workout_details (
  event_id uuid primary key references public.calendar_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sport_name text not null default 'Tập gym',
  image_path text,
  external_url text not null default '',
  calories_burned numeric(8,1) not null default 0,
  intensity text not null default 'medium' check (intensity in ('low', 'medium', 'high')),
  distance_km numeric(8,2),
  source_app text not null default 'manual',
  updated_at timestamptz not null default now()
);

alter table public.workout_details enable row level security;
drop policy if exists "workout_details_owner_all" on public.workout_details;
create policy "workout_details_owner_all" on public.workout_details
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 3. Chi tiết giấc ngủ (4 trạng thái đầy đủ)
create table if not exists public.sleep_details (
  event_id uuid primary key references public.calendar_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  wake_date date not null,
  quality_label text not null check (quality_label in ('on_time_enough', 'late_enough', 'on_time_short', 'late_short')),
  updated_at timestamptz not null default now()
);

alter table public.sleep_details enable row level security;
drop policy if exists "sleep_details_owner_all" on public.sleep_details;
create policy "sleep_details_owner_all" on public.sleep_details
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4. Danh sách nhạc / video thiền yêu thích (YouTube, YouTube Music, Spotify)
create table if not exists public.meditation_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  platform text not null default 'youtube' check (platform in ('youtube', 'spotify', 'other')),
  url text not null,
  created_at timestamptz not null default now()
);

alter table public.meditation_tracks enable row level security;
drop policy if exists "meditation_tracks_owner_all" on public.meditation_tracks;
create policy "meditation_tracks_owner_all" on public.meditation_tracks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. Kho lưu ảnh riêng tư (bữa ăn & buổi tập)
insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;

drop policy if exists "media_owner_select" on storage.objects;
create policy "media_owner_select" on storage.objects
  for select using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "media_owner_insert" on storage.objects;
create policy "media_owner_insert" on storage.objects
  for insert with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "media_owner_update" on storage.objects;
create policy "media_owner_update" on storage.objects
  for update using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "media_owner_delete" on storage.objects;
create policy "media_owner_delete" on storage.objects
  for delete using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);


-- =====================================================================
-- GIAI ĐOẠN 4: KẾT NỐI NGOÀI (GOOGLE CALENDAR, STRAVA, NOTION, OBSIDIAN)
-- =====================================================================

create table if not exists public.external_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google_calendar', 'strava', 'notion')),
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'error')),
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  external_account_label text not null default '',
  settings jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider)
);

alter table public.external_connections enable row level security;
drop policy if exists "external_connections_owner_all" on public.external_connections;
create policy "external_connections_owner_all" on public.external_connections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_external_connections_updated_at on public.external_connections;
create trigger trg_external_connections_updated_at
  before update on public.external_connections
  for each row execute function public.handle_updated_at();

create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  status text not null check (status in ('success', 'error')),
  summary text not null default '',
  created_at timestamptz not null default now()
);

alter table public.sync_logs enable row level security;
drop policy if exists "sync_logs_owner_all" on public.sync_logs;
create policy "sync_logs_owner_all" on public.sync_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
