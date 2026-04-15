create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum (
      'super_admin',
      'hq_admin',
      'finance_admin',
      'compliance_admin',
      'chapter_head',
      'chapter_manager',
      'dj',
      'staff',
      'artist',
      'viewer'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'membership_status') then
    create type public.membership_status as enum (
      'active',
      'invited',
      'suspended',
      'archived'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'chapter_status') then
    create type public.chapter_status as enum (
      'active',
      'paused',
      'archived'
    );
  end if;
end $$;

create table if not exists public.networks (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null references public.networks(id) on delete restrict,
  name text not null,
  slug text not null unique,
  status public.chapter_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (network_id, name)
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  role public.app_role not null,
  status public.membership_status not null default 'invited',
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, chapter_id, role)
);

create index if not exists idx_memberships_user on public.memberships(user_id);
create index if not exists idx_memberships_chapter on public.memberships(chapter_id);
create index if not exists idx_memberships_user_status on public.memberships(user_id, status);

create or replace function public.current_user_has_hq_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.status = 'active'
      and m.role in ('super_admin', 'hq_admin', 'finance_admin', 'compliance_admin')
  );
$$;

create or replace function public.current_user_has_active_membership(target_chapter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = target_chapter_id
      and m.status = 'active'
  );
$$;

alter table public.chapters enable row level security;
alter table public.memberships enable row level security;

drop policy if exists chapter_read_policy on public.chapters;
create policy chapter_read_policy on public.chapters
for select
using (
  public.current_user_has_hq_role()
  or public.current_user_has_active_membership(id)
);

drop policy if exists membership_read_policy on public.memberships;
create policy membership_read_policy on public.memberships
for select
using (
  user_id = auth.uid()
  or public.current_user_has_hq_role()
  or public.current_user_has_active_membership(chapter_id)
);

drop policy if exists membership_write_hq_policy on public.memberships;
create policy membership_write_hq_policy on public.memberships
for all
using (public.current_user_has_hq_role())
with check (public.current_user_has_hq_role());
