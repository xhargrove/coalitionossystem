-- Enum values 'restricted' / 'suspended' are added in 20260414162500_phase2_chapter_status_enum_values.sql

update public.chapters
set status = 'restricted'
where status::text = 'paused';

alter table public.chapters
  add column if not exists profile_summary text,
  add column if not exists city text,
  add column if not exists region text,
  add column if not exists notes text,
  add column if not exists admin_flags jsonb not null default '{}'::jsonb,
  add column if not exists head_membership_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chapters_status_allowed_check'
  ) then
    alter table public.chapters
      add constraint chapters_status_allowed_check
      check (status::text in ('active', 'restricted', 'suspended', 'archived'));
  end if;
end $$;

create or replace function public.validate_chapter_head_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  matched_count integer;
begin
  if new.head_membership_id is null then
    return new;
  end if;

  select count(1)
  into matched_count
  from public.memberships m
  where m.id = new.head_membership_id
    and m.chapter_id = new.id
    and m.role = 'chapter_head'
    and m.status = 'active';

  if matched_count = 0 then
    raise exception 'head_membership_id must reference an active chapter_head in the same chapter';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_chapter_head_membership on public.chapters;
create trigger trg_validate_chapter_head_membership
before insert or update of head_membership_id on public.chapters
for each row
execute function public.validate_chapter_head_membership();

create or replace function public.chapter_status_transition_is_valid(
  prior_status public.chapter_status,
  next_status public.chapter_status
)
returns boolean
language sql
immutable
as $$
  select case
    when prior_status = next_status then true
    when prior_status = 'active' and next_status in ('restricted', 'suspended', 'archived') then true
    when prior_status = 'restricted' and next_status in ('active', 'suspended', 'archived') then true
    when prior_status = 'suspended' and next_status in ('restricted', 'archived') then true
    else false
  end;
$$;

create or replace function public.enforce_chapter_status_transition()
returns trigger
language plpgsql
as $$
begin
  if not public.chapter_status_transition_is_valid(old.status, new.status) then
    raise exception 'invalid chapter status transition from % to %', old.status, new.status;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_chapter_status_transition on public.chapters;
create trigger trg_enforce_chapter_status_transition
before update of status on public.chapters
for each row
execute function public.enforce_chapter_status_transition();

drop policy if exists chapter_write_hq_policy on public.chapters;
create policy chapter_write_hq_policy on public.chapters
for all
using (public.current_user_has_hq_role())
with check (public.current_user_has_hq_role());
