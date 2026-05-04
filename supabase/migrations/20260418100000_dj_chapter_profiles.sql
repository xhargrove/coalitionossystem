-- Per-chapter DJ partner profile (onboarding + public-facing fields for ops).

create table if not exists public.dj_chapter_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  stage_name text,
  primary_city text,
  phone text,
  short_bio text,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, chapter_id)
);

create index if not exists idx_dj_chapter_profiles_chapter on public.dj_chapter_profiles(chapter_id);
create index if not exists idx_dj_chapter_profiles_user on public.dj_chapter_profiles(user_id);

alter table public.dj_chapter_profiles enable row level security;

drop policy if exists dj_chapter_profiles_select_own on public.dj_chapter_profiles;
create policy dj_chapter_profiles_select_own on public.dj_chapter_profiles
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists dj_chapter_profiles_insert_own on public.dj_chapter_profiles;
create policy dj_chapter_profiles_insert_own on public.dj_chapter_profiles
for insert
to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = dj_chapter_profiles.chapter_id
      and m.role = 'dj'
      and m.status = 'active'
  )
);

drop policy if exists dj_chapter_profiles_update_own on public.dj_chapter_profiles;
create policy dj_chapter_profiles_update_own on public.dj_chapter_profiles
for update
to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = dj_chapter_profiles.chapter_id
      and m.role = 'dj'
      and m.status = 'active'
  )
);

grant select, insert, update on public.dj_chapter_profiles to authenticated;
