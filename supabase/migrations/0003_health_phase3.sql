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
