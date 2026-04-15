-- Phase 3: contractor role, membership profile + audit columns, chapter operator invite insert,
-- chapter_head may activate invited memberships, roster policy includes contractor.
-- Enum value 'contractor' is added in 20260415115000_phase3_app_role_contractor_enum.sql

alter table public.memberships
  add column if not exists contact_email text,
  add column if not exists display_name text,
  add column if not exists internal_notes text,
  add column if not exists last_status_changed_at timestamptz,
  add column if not exists last_status_changed_by uuid references auth.users(id) on delete set null;

drop policy if exists membership_update_chapter_head on public.memberships;

create policy membership_update_chapter_head on public.memberships
for update
using (
  exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = memberships.chapter_id
      and m.role = 'chapter_head'
      and m.status = 'active'
  )
  and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
)
with check (
  exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = memberships.chapter_id
      and m.role = 'chapter_head'
      and m.status = 'active'
  )
  and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
  and role in ('chapter_manager', 'dj', 'staff', 'artist', 'contractor', 'viewer')
);

drop policy if exists membership_insert_chapter_operator on public.memberships;

create policy membership_insert_chapter_operator on public.memberships
for insert
to authenticated
with check (
  public.current_user_has_hq_role()
  or (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = memberships.chapter_id
        and m.role in ('chapter_head', 'chapter_manager')
        and m.status = 'active'
    )
    and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
    and memberships.status = 'invited'
    and memberships.role in ('chapter_manager', 'dj', 'staff', 'artist', 'contractor', 'viewer')
  )
);

create or replace function public.enforce_chapter_head_membership_update_scope()
returns trigger
language plpgsql
as $$
declare
  is_chapter_head boolean;
  is_chapter_manager boolean;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if public.current_user_has_hq_role() then
    return new;
  end if;

  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = new.chapter_id
      and m.role = 'chapter_head'
      and m.status = 'active'
  )
  into is_chapter_head;

  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = new.chapter_id
      and m.role = 'chapter_manager'
      and m.status = 'active'
  )
  into is_chapter_manager;

  if not is_chapter_head and not is_chapter_manager then
    return new;
  end if;

  if (old.id, old.user_id, old.chapter_id, old.assigned_by)
     is distinct from
     (new.id, new.user_id, new.chapter_id, new.assigned_by) then
    raise exception 'chapter staff cannot change identity fields on membership';
  end if;

  if old.status is distinct from new.status and old.role is distinct from new.role then
    raise exception 'cannot change role and status together';
  end if;

  if old.status is distinct from new.status then
    if not (old.status = 'invited' and new.status = 'active') then
      raise exception 'may only activate invited memberships';
    end if;
    return new;
  end if;

  if old.role is distinct from new.role then
    if not is_chapter_head and not is_chapter_manager then
      raise exception 'only chapter head or chapter manager may change membership roles';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop policy if exists membership_update_chapter_manager on public.memberships;

create policy membership_update_chapter_manager on public.memberships
for update
using (
  exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = memberships.chapter_id
      and m.role = 'chapter_manager'
      and m.status = 'active'
  )
  and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
)
with check (
  exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = memberships.chapter_id
      and m.role = 'chapter_manager'
      and m.status = 'active'
  )
  and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
  and role in ('chapter_manager', 'dj', 'staff', 'artist', 'contractor', 'viewer')
);
