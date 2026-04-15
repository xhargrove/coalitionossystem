-- Phase 6: lifecycle policy governance, overrides, and audit events.

create table if not exists public.lifecycle_policy_evaluations (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  standing text not null,
  readiness_action text not null,
  policy_state text not null,
  recommended_action text not null,
  allowed_actions text[] not null default '{}',
  reason_codes text[] not null default '{}',
  manual_review_required boolean not null default false,
  override_allowed boolean not null default false,
  informational_only boolean not null default true,
  snapshot_payload jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_lifecycle_policy_evaluations_chapter
  on public.lifecycle_policy_evaluations(chapter_id, created_at desc);

create table if not exists public.lifecycle_policy_overrides (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  reason_code text not null,
  notes text,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create unique index if not exists idx_lifecycle_policy_overrides_active_chapter
  on public.lifecycle_policy_overrides(chapter_id)
  where active = true;

create table if not exists public.lifecycle_policy_chapter_state (
  chapter_id uuid primary key references public.chapters(id) on delete cascade,
  finance_restriction_active boolean not null default false,
  last_applied_action text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.lifecycle_policy_events (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  event_type text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  evaluation_id uuid references public.lifecycle_policy_evaluations(id) on delete set null,
  override_id uuid references public.lifecycle_policy_overrides(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint lifecycle_policy_events_type check (
    event_type in (
      'policy_evaluated',
      'policy_action_applied',
      'policy_action_rejected',
      'policy_action_blocked',
      'override_created',
      'override_cleared'
    )
  )
);

create index if not exists idx_lifecycle_policy_events_chapter
  on public.lifecycle_policy_events(chapter_id, created_at desc);

create or replace function public.current_user_can_lifecycle_policy_view()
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
      and m.role in ('super_admin', 'hq_admin', 'finance_admin')
  );
$$;

create or replace function public.current_user_can_lifecycle_policy_apply()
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
      and m.role in ('super_admin', 'hq_admin')
  );
$$;

alter table public.lifecycle_policy_evaluations enable row level security;
alter table public.lifecycle_policy_overrides enable row level security;
alter table public.lifecycle_policy_chapter_state enable row level security;
alter table public.lifecycle_policy_events enable row level security;

create policy lifecycle_policy_evaluations_select
on public.lifecycle_policy_evaluations
for select
using (public.current_user_can_lifecycle_policy_view());

create policy lifecycle_policy_evaluations_insert
on public.lifecycle_policy_evaluations
for insert
to authenticated
with check (public.current_user_can_lifecycle_policy_view());

create policy lifecycle_policy_overrides_select
on public.lifecycle_policy_overrides
for select
using (public.current_user_can_lifecycle_policy_view());

create policy lifecycle_policy_overrides_mutate
on public.lifecycle_policy_overrides
for all
using (public.current_user_can_lifecycle_policy_apply())
with check (public.current_user_can_lifecycle_policy_apply());

create policy lifecycle_policy_chapter_state_select
on public.lifecycle_policy_chapter_state
for select
using (public.current_user_can_lifecycle_policy_view());

create policy lifecycle_policy_chapter_state_mutate
on public.lifecycle_policy_chapter_state
for all
using (public.current_user_can_lifecycle_policy_apply())
with check (public.current_user_can_lifecycle_policy_apply());

create policy lifecycle_policy_events_select
on public.lifecycle_policy_events
for select
using (public.current_user_can_lifecycle_policy_view());

create policy lifecycle_policy_events_insert
on public.lifecycle_policy_events
for insert
to authenticated
with check (public.current_user_can_lifecycle_policy_view());

create policy lifecycle_policy_events_no_update
on public.lifecycle_policy_events
for update
using (false);

create policy lifecycle_policy_events_no_delete
on public.lifecycle_policy_events
for delete
using (false);
