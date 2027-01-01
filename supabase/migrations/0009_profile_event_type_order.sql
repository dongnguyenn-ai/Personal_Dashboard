-- Lưu thứ tự sắp xếp tùy chỉnh của danh sách "Lịch của tôi" theo từng người dùng
alter table if exists public.profiles
  add column if not exists event_type_order jsonb not null default '[]'::jsonb;
