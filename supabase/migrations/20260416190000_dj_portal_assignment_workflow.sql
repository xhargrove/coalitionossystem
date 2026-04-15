-- Phase 8: DJ portal — assignment workflow states, scoped RLS for DJs, respond RPC, audit types.

-- ---------------------------------------------------------------------------
-- Assignment workflow (separate from booking status)
-- ---------------------------------------------------------------------------
alter table public.booking_participants
  add column if not exists assignment_state text not null default 'pending_response';

alter table public.booking_participants
  drop constraint if exists booking_participants_assignment_state_check;

alter table public.booking_participants
  add constraint booking_participants_assignment_state_check check (
    assignment_state in (
      'pending_response',
      'accepted',
      'declined',
      'removed',
      'completed'
    )
  );

-- Legacy rows: treat as already accepted (workflow introduced after assignment)
update public.booking_participants set assignment_state = 'accepted';

-- New rows: application sets pending_response for talent, accepted for staff/other

-- ---------------------------------------------------------------------------
-- Booking event types for assignment workflow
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
      'assignment_response_blocked'
    )
  );

-- ---------------------------------------------------------------------------
-- Scoped read: DJs only see bookings they are assigned to (non-removed)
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
          and bp.assignment_state <> 'removed'
      )
    );
$$;

-- RPC GRANTs: 20260416190100_dj_portal_rpc_grants.sql (CLI splitter safety next to policies)

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
for select to authenticated
using (public.current_user_can_read_booking_row(id, chapter_id));

drop policy if exists booking_participants_select on public.booking_participants;
create policy booking_participants_select on public.booking_participants
for select to authenticated
using (
  exists (
    select 1
    from public.bookings b
    where b.id = booking_participants.booking_id
      and public.current_user_can_read_booking_row(b.id, b.chapter_id)
  )
);

drop policy if exists booking_commission_lines_select on public.booking_commission_lines;
create policy booking_commission_lines_select on public.booking_commission_lines
for select to authenticated
using (
  public.current_user_can_bookings_hq_read()
  or (
    exists (
      select 1
      from public.bookings b
      inner join public.memberships m
        on m.chapter_id = b.chapter_id
        and m.user_id = auth.uid()
        and m.status = 'active'
        and m.role <> 'dj'
      where b.id = booking_commission_lines.booking_id
    )
  )
  or (
    booking_commission_lines.line_type = 'participant'
    and booking_commission_lines.membership_id in (
      select id
      from public.memberships
      where user_id = auth.uid()
        and status = 'active'
    )
    and exists (
      select 1
      from public.bookings b
      where b.id = booking_commission_lines.booking_id
        and public.current_user_can_read_booking_row(b.id, b.chapter_id)
    )
  )
);

drop policy if exists booking_events_select on public.booking_events;
create policy booking_events_select on public.booking_events
for select to authenticated
using (
  public.current_user_can_read_booking_row(booking_id, chapter_id)
);

-- ---------------------------------------------------------------------------
-- Auto-complete assignments when booking completes
-- ---------------------------------------------------------------------------
create or replace function public.trg_bookings_complete_assignments()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.status = 'completed'
     and coalesce(old.status, '') is distinct from 'completed' then
    update public.booking_participants
    set assignment_state = 'completed'
    where booking_id = new.id
      and assignment_state = 'accepted';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_bookings_complete_assignments on public.bookings;
create trigger trg_bookings_complete_assignments
after update of status on public.bookings
for each row
execute function public.trg_bookings_complete_assignments();

-- ---------------------------------------------------------------------------
-- DJ accept / decline (atomic + audit)
-- ---------------------------------------------------------------------------
create or replace function public.dj_assignment_respond_atomic(
  p_participant_id uuid,
  p_action text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bp record;
  v_booking record;
  v_uid uuid := auth.uid();
begin
  if p_action not in ('accept', 'decline') then
    raise exception 'invalid action';
  end if;

  select bp.*, m.user_id as m_uid, m.chapter_id as m_chapter, m.role as m_role
  into v_bp
  from public.booking_participants bp
  inner join public.memberships m on m.id = bp.membership_id
  where bp.id = p_participant_id
  for update;

  if not found then
    raise exception 'participant row not found';
  end if;

  if v_bp.m_uid <> v_uid or v_bp.m_role <> 'dj' then
    raise exception 'forbidden';
  end if;

  if v_bp.assignment_state <> 'pending_response' then
    raise exception 'assignment not awaiting response';
  end if;

  select * into v_booking from public.bookings b where b.id = v_bp.booking_id;
  if v_booking.status not in ('submitted', 'under_review') then
    raise exception 'invalid booking state for assignment response';
  end if;

  if p_action = 'accept' then
    update public.booking_participants
    set assignment_state = 'accepted'
    where id = p_participant_id;

    insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
    values (
      v_bp.booking_id,
      v_booking.chapter_id,
      v_uid,
      'assignment_accepted',
      jsonb_build_object('participantId', p_participant_id, 'membershipId', v_bp.membership_id)
    );
  else
    update public.booking_participants
    set assignment_state = 'declined'
    where id = p_participant_id;

    insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
    values (
      v_bp.booking_id,
      v_booking.chapter_id,
      v_uid,
      'assignment_declined',
      jsonb_build_object('participantId', p_participant_id, 'membershipId', v_bp.membership_id)
    );
  end if;
end;
$$;

-- (grant in 20260416190100)

-- Audit when operator marks assignment removed (soft remove, not DELETE)
create or replace function public.trg_booking_participants_removed_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapter uuid;
begin
  if tg_op = 'UPDATE'
     and new.assignment_state = 'removed'
     and coalesce(old.assignment_state, '') is distinct from 'removed' then
    select b.chapter_id into v_chapter from public.bookings b where b.id = new.booking_id;
    insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
    values (
      new.booking_id,
      v_chapter,
      auth.uid(),
      'assignment_removed',
      jsonb_build_object(
        'participantId', new.id,
        'membershipId', new.membership_id,
        'fromState', old.assignment_state
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_booking_participants_removed_audit on public.booking_participants;
create trigger trg_booking_participants_removed_audit
after update of assignment_state on public.booking_participants
for each row
execute function public.trg_booking_participants_removed_audit();
