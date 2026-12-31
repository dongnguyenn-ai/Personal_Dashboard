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
