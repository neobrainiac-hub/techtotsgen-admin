-- ============================================================================
-- TechTotsGen Admin Dashboard — NON-DESTRUCTIVE Schema & RLS Reference Script
-- ============================================================================
-- IMPORTANT:
-- 1. Review your existing TechTotsGen Supabase schema BEFORE running any SQL:
--      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';
--      SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;
-- 2. Do NOT run CREATE TABLE statements for tables that already exist with
--    different column names. Instead, map your existing names via VITE_SB_TABLE_*
--    environment variables or add missing columns carefully with ALTER TABLE.
-- 3. Never expose SUPABASE_SERVICE_ROLE_KEY in the frontend app.
-- ============================================================================

-- 1) Role helper function (used by Row Level Security policies)
--    Checks public.profiles.role = 'admin' or 'super_admin' for the signed-in user.
--    Adjust table/column name if your existing user table differs.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
      and lower(coalesce(p.status, 'active')) <> 'suspended'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- 2) Reference table definitions (additive only — IF NOT EXISTS)
--    Skip any table that already exists in your main TechTotsGen project.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text unique not null,
  role text not null default 'student' check (role in ('student', 'parent', 'educator', 'admin', 'super_admin')),
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  avatar_url text,
  challenges_joined integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text not null default 'Electronics',
  age_group text,
  duration text,
  thumbnail_url text,
  video_url text not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  instructions text,
  banner_url text,
  start_date date,
  end_date date,
  participant_count integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'active', 'upcoming', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text not null default 'Block Coding',
  resource_type text not null default 'pdf' check (resource_type in ('pdf', 'document', 'link')),
  file_url text not null,
  file_size text,
  status text not null default 'published' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  event_date date not null,
  event_time text,
  venue text,
  meeting_url text,
  registration_url text,
  banner_url text,
  registered_count integer not null default 0,
  status text not null default 'upcoming' check (status in ('draft', 'upcoming', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  audience text not null default 'All users',
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  category text not null default 'New Video',
  audience text not null default 'All users',
  status text not null default 'published' check (status in ('draft', 'published')),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text,
  subject text not null,
  message text not null,
  user_id uuid references auth.users(id) on delete set null,
  user_name text not null,
  user_email text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  id text primary key default 'default',
  require_parent_consent boolean not null default true,
  enable_challenge_submissions boolean not null default true,
  support_ticket_email_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  action text not null,
  actor_email text,
  created_at timestamptz not null default now()
);

-- 3) Enable Row Level Security (RLS) on all tables
alter table public.profiles enable row level security;
alter table public.videos enable row level security;
alter table public.challenges enable row level security;
alter table public.learning_resources enable row level security;
alter table public.events enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.app_settings enable row level security;
alter table public.activity_logs enable row level security;

-- 4) RLS Policies
--    Main TechTotsGen app reads ONLY published/active/upcoming items.
--    Admins (public.is_admin()) receive full CRUD access.

-- profiles
drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users update own non-privileged fields" on public.profiles;
create policy "Users update own non-privileged fields"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin()
    or (
      auth.uid() = id
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and status = (select p.status from public.profiles p where p.id = auth.uid())
    )
  );

-- videos
drop policy if exists "Public reads published videos" on public.videos;
create policy "Public reads published videos"
  on public.videos for select
  using (status = 'published' or public.is_admin());

drop policy if exists "Admins manage videos" on public.videos;
create policy "Admins manage videos"
  on public.videos for all
  using (public.is_admin())
  with check (public.is_admin());

-- challenges
drop policy if exists "Public reads active and upcoming challenges" on public.challenges;
create policy "Public reads active and upcoming challenges"
  on public.challenges for select
  using (status in ('active', 'upcoming', 'closed') or public.is_admin());

drop policy if exists "Admins manage challenges" on public.challenges;
create policy "Admins manage challenges"
  on public.challenges for all
  using (public.is_admin())
  with check (public.is_admin());

-- learning_resources
drop policy if exists "Public reads published resources" on public.learning_resources;
create policy "Public reads published resources"
  on public.learning_resources for select
  using (status = 'published' or public.is_admin());

drop policy if exists "Admins manage resources" on public.learning_resources;
create policy "Admins manage resources"
  on public.learning_resources for all
  using (public.is_admin())
  with check (public.is_admin());

-- events
drop policy if exists "Public reads non-draft events" on public.events;
create policy "Public reads non-draft events"
  on public.events for select
  using (status in ('upcoming', 'completed', 'cancelled') or public.is_admin());

drop policy if exists "Admins manage events" on public.events;
create policy "Admins manage events"
  on public.events for all
  using (public.is_admin())
  with check (public.is_admin());

-- announcements
drop policy if exists "Public reads published announcements" on public.announcements;
create policy "Public reads published announcements"
  on public.announcements for select
  using (status = 'published' or public.is_admin());

drop policy if exists "Admins manage announcements" on public.announcements;
create policy "Admins manage announcements"
  on public.announcements for all
  using (public.is_admin())
  with check (public.is_admin());

-- notifications
drop policy if exists "Authenticated reads published notifications" on public.notifications;
create policy "Authenticated reads published notifications"
  on public.notifications for select
  using ((status = 'published' and auth.role() = 'authenticated') or public.is_admin());

drop policy if exists "Admins manage notifications" on public.notifications;
create policy "Admins manage notifications"
  on public.notifications for all
  using (public.is_admin())
  with check (public.is_admin());

-- support_tickets
drop policy if exists "Users read own tickets or admin reads all" on public.support_tickets;
create policy "Users read own tickets or admin reads all"
  on public.support_tickets for select
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Authenticated users create tickets" on public.support_tickets;
create policy "Authenticated users create tickets"
  on public.support_tickets for insert
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "Admins update support tickets" on public.support_tickets;
create policy "Admins update support tickets"
  on public.support_tickets for update
  using (public.is_admin())
  with check (public.is_admin());

-- app_settings
drop policy if exists "Authenticated reads app settings" on public.app_settings;
create policy "Authenticated reads app settings"
  on public.app_settings for select
  using (auth.role() = 'authenticated' or public.is_admin());

drop policy if exists "Admins manage app settings" on public.app_settings;
create policy "Admins manage app settings"
  on public.app_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- activity_logs
drop policy if exists "Admins read and insert activity logs" on public.activity_logs;
create policy "Admins read and insert activity logs"
  on public.activity_logs for all
  using (public.is_admin())
  with check (public.is_admin());

-- 5) Storage Buckets & Policies (Review against existing TechTotsGen buckets)
-- insert into storage.buckets (id, name, public) values ('videos', 'videos', true) on conflict (id) do nothing;
-- insert into storage.buckets (id, name, public) values ('images', 'images', true) on conflict (id) do nothing;
-- insert into storage.buckets (id, name, public) values ('resources', 'resources', true) on conflict (id) do nothing;

drop policy if exists "Public reads TechTotsGen media buckets" on storage.objects;
create policy "Public reads TechTotsGen media buckets"
  on storage.objects for select
  using (bucket_id in ('videos', 'images', 'resources'));

drop policy if exists "Admins upload to TechTotsGen media buckets" on storage.objects;
create policy "Admins upload to TechTotsGen media buckets"
  on storage.objects for insert
  with check (bucket_id in ('videos', 'images', 'resources') and public.is_admin());

drop policy if exists "Admins update TechTotsGen media buckets" on storage.objects;
create policy "Admins update TechTotsGen media buckets"
  on storage.objects for update
  using (bucket_id in ('videos', 'images', 'resources') and public.is_admin());

drop policy if exists "Admins delete from TechTotsGen media buckets" on storage.objects;
create policy "Admins delete from TechTotsGen media buckets"
  on storage.objects for delete
  using (bucket_id in ('videos', 'images', 'resources') and public.is_admin());

-- 6) Grant a personalized admin email access (run AFTER creating the user in
--    Supabase Auth -> Users, or signing in once with Google OAuth)
--    Replace 'techtotsteam@gmail.com' with your chosen admin email if different.
--
-- insert into public.profiles (id, full_name, email, role, status)
-- select
--   u.id,
--   coalesce(u.raw_user_meta_data->>'full_name', 'TechTotsGen Admin'),
--   u.email,
--   'super_admin',
--   'active'
-- from auth.users u
-- where lower(u.email) = lower('techtotsteam@gmail.com')
-- on conflict (id) do update
--   set role = 'super_admin',
--       status = 'active';
--
-- Optional: also set the JWT app_metadata role claim:
-- update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "super_admin"}'::jsonb
-- where lower(email) = lower('techtotsteam@gmail.com');

