-- Phase 9: DJ execution — reassignment after decline, internal vs DJ-visible notes, superseded assignments, audit.

-- ---------------------------------------------------------------------------
-- Internal operator notes (never colocated on bookings row — avoids column leak via SELECT *)
-- ---------------------------------------------------------------------------
create table if not exists public.booking_internal_notes (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  body text,
  updated_at timestamptz not null default now(),
  updated_by_user_id uuid references auth.users(id) on delete set null
);

create index if not exists idx_booking_internal_notes_booking on public.booking_internal_notes(booking_id);

-- ---------------------------------------------------------------------------
-- Operator-only access to internal notes (HQ write or chapter head/manager in chapter)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_can_manage_booking_operator_notes(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.current_user_can_bookings_hq_write()
    or exists (
      select 1
      from public.bookings b
      inner join public.memberships m
        on m.chapter_id = b.chapter_id
        and m.user_id = auth.uid()
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
      where b.id = p_booking_id
    );
$$;

alter table public.booking_internal_notes enable row level security;

drop policy if exists booking_internal_notes_select on public.booking_internal_notes;
create policy booking_internal_notes_select on public.booking_internal_notes
for select to authenticated
using (public.current_user_can_manage_booking_operator_notes(booking_id));

drop policy if exists booking_internal_notes_insert on public.booking_internal_notes;
create policy booking_internal_notes_insert on public.booking_internal_notes
for insert to authenticated
with check (public.current_user_can_manage_booking_operator_notes(booking_id));

drop policy if exists booking_internal_notes_update on public.booking_internal_notes;
create policy booking_internal_notes_update on public.booking_internal_notes
for update to authenticated
using (public.current_user_can_manage_booking_operator_notes(booking_id))
with check (public.current_user_can_manage_booking_operator_notes(booking_id));

drop policy if exists booking_internal_notes_delete on public.booking_internal_notes;
create policy booking_internal_notes_delete on public.booking_internal_notes
for delete to authenticated
using (public.current_user_can_bookings_hq_write());

-- ---------------------------------------------------------------------------
-- Assignment state: superseded (replaced after decline)
-- ---------------------------------------------------------------------------
-- Ensure Phase 8 column exists when Phase 9 is applied without 20260416190000
-- (or on a DB where that migration was skipped).
do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'booking_participants'
      and column_name = 'assignment_state'
  ) then
    alter table public.booking_participants
      add column assignment_state text not null default 'pending_response';
    -- Legacy rows: same backfill as Phase 8 DJ workflow migration
    update public.booking_participants set assignment_state = 'accepted';
  end if;
end
$$;

alter table public.booking_participants
  drop constraint if exists booking_participants_assignment_state_check;

alter table public.booking_participants
  add constraint booking_participants_assignment_state_check check (
    assignment_state in (
      'pending_response',
      'accepted',
      'declined',
      'superseded',
      'removed',
      'completed'
    )
  );

-- ---------------------------------------------------------------------------
-- Booking event types
-- ---------------------------------------------------------------------------
alter table public.booking_events drop constraint if exists booking_events_type_check;

alter table public.booking_events
  add constraint booking_events_type_check check (
    event_type in (
      'booking_created',
      'booking_updated',
      'booking_submitted',
      'booking_under_review',
      'booking_approved',
      'booking_rejected',
      'booking_confirmed',
      'booking_completed',
      'booking_cancelled',
      'participant_assigned',
      'participant_unassigned',
      'commission_lines_set',
      'payout_status_changed',
      'transition_blocked',
      'booking_review_note',
      'assignment_accepted',
      'assignment_declined',
      'assignment_completed',
      'assignment_removed',
      'assignment_override',
      'assignment_response_blocked',
      'assignment_superseded',
      'assignment_replacement_assigned',
      'booking_notes_internal_updated',
      'booking_notes_dj_visible_updated',
      'reassignment_blocked'
    )
  );

-- ---------------------------------------------------------------------------
-- DJs lose booking read when superseded (replacement closed the DJ slot)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_can_read_booking_row(p_booking_id uuid, p_chapter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.current_user_can_bookings_hq_read()
    or (
      exists (
        select 1
        from public.memberships m
        where m.user_id = auth.uid()
          and m.chapter_id = p_chapter_id
          and m.status = 'active'
          and m.role <> 'dj'
      )
    )
    or (
      exists (
        select 1
        from public.memberships m
        inner join public.booking_participants bp on bp.membership_id = m.id
        where m.user_id = auth.uid()
          and m.chapter_id = p_chapter_id
          and m.status = 'active'
          and m.role = 'dj'
          and bp.booking_id = p_booking_id
          and bp.assignment_state not in ('removed', 'superseded')
      )
    );
$$;

-- ---------------------------------------------------------------------------
-- Atomic replacement: declined (or removed) talent row -> superseded + new participant
-- ---------------------------------------------------------------------------
create or replace function public.booking_replacement_assign_atomic(
  p_booking_id uuid,
  p_old_participant_id uuid,
  p_new_membership_id uuid,
  p_participant_role text,
  p_actor_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
  v_old record;
  v_chapter uuid;
  v_new_mem record;
  v_new_id uuid;
begin
  if p_participant_role not in ('talent', 'staff', 'other') then
    raise exception 'invalid participant role';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found';
  end if;

  v_chapter := v_booking.chapter_id;

  if v_booking.status not in ('submitted', 'under_review', 'approved', 'confirmed') then
    raise exception 'invalid booking state for replacement';
  end if;

  if not (
    public.current_user_can_bookings_hq_write()
    or exists (
      select 1
      from public.memberships m
      where m.chapter_id = v_chapter
        and m.user_id = p_actor_user_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  ) then
    raise exception 'forbidden';
  end if;

  select * into v_old
  from public.booking_participants bp
  where bp.id = p_old_participant_id
    and bp.booking_id = p_booking_id
  for update;

  if not found then
    raise exception 'participant not found';
  end if;

  if v_old.assignment_state is distinct from 'declined' then
    raise exception 'replacement requires declined assignment row';
  end if;

  select * into v_new_mem
  from public.memberships m
  where m.id = p_new_membership_id
    and m.chapter_id = v_chapter
    and m.status = 'active';

  if not found then
    raise exception 'membership not in chapter';
  end if;

  if exists (
    select 1 from public.booking_participants bp2
    where bp2.booking_id = p_booking_id
      and bp2.membership_id = p_new_membership_id
      and bp2.id <> p_old_participant_id
  ) then
    raise exception 'membership already on booking';
  end if;

  update public.booking_participants
  set assignment_state = 'superseded'
  where id = p_old_participant_id;

  insert into public.booking_participants (booking_id, membership_id, participant_role, assignment_state)
  values (
    p_booking_id,
    p_new_membership_id,
    p_participant_role,
    case when p_participant_role = 'talent' then 'pending_response' else 'accepted' end
  )
  returning id into v_new_id;

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_chapter,
    p_actor_user_id,
    'assignment_superseded',
    jsonb_build_object(
      'priorParticipantId', p_old_participant_id,
      'priorMembershipId', v_old.membership_id,
      'reason', 'declined_replacement'
    )
  );

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_chapter,
    p_actor_user_id,
    'assignment_replacement_assigned',
    jsonb_build_object(
      'newParticipantId', v_new_id,
      'newMembershipId', p_new_membership_id,
      'priorParticipantId', p_old_participant_id,
      'participantRole', p_participant_role
    )
  );

  return v_new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Operator notes patch (DJ-visible column on bookings + internal table)
-- ---------------------------------------------------------------------------
create or replace function public.booking_operator_notes_patch_atomic(
  p_booking_id uuid,
  p_notes_dj_visible text,
  p_notes_internal text,
  p_actor_user_id uuid,
  p_patch_dj_visible boolean,
  p_patch_internal boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapter uuid;
begin
  select b.chapter_id into v_chapter from public.bookings b where b.id = p_booking_id;
  if not found then
    raise exception 'booking not found';
  end if;

  if not public.current_user_can_manage_booking_operator_notes(p_booking_id) then
    raise exception 'forbidden';
  end if;

  if p_patch_dj_visible then
    update public.bookings
    set notes = p_notes_dj_visible,
        updated_at = now()
    where id = p_booking_id;

    insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
    values (
      p_booking_id,
      v_chapter,
      p_actor_user_id,
      'booking_notes_dj_visible_updated',
      jsonb_build_object('actorUserId', p_actor_user_id)
    );
  end if;

  if p_patch_internal then
    insert into public.booking_internal_notes (booking_id, body, updated_at, updated_by_user_id)
    values (p_booking_id, p_notes_internal, now(), p_actor_user_id)
    on conflict (booking_id) do update
    set body = excluded.body,
        updated_at = now(),
        updated_by_user_id = p_actor_user_id;

    insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
    values (
      p_booking_id,
      v_chapter,
      p_actor_user_id,
      'booking_notes_internal_updated',
      jsonb_build_object('actorUserId', p_actor_user_id)
    );
  end if;
end;
$$;
