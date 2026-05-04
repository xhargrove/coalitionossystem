-- Per-event fee attestation + enforce org retention on approve when fee not prepaid.

alter table public.bookings
  add column if not exists chapter_per_event_fee_prepaid boolean not null default false;

comment on column public.bookings.chapter_per_event_fee_prepaid is
  'Chapter attests the required per-event fee was paid before organizing; when false, HQ approval requires org (hq) commission lines to total at least 20% of gross.';

-- Replaces approval RPC to apply retention rule (cannot be bypassed via API-only checks).
create or replace function public.booking_hq_approve_with_commission_atomic(
  p_booking_id uuid,
  p_actor_user_id uuid,
  p_expected_version int,
  p_lines jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booking record;
  v_sum bigint := 0;
  v_hq_total bigint := 0;
  v_item jsonb;
  v_line_type text;
  v_membership_id uuid;
  v_amount bigint;
  v_sort int := 0;
  v_min_hq bigint;
begin
  if not public.current_user_can_bookings_hq_write() then
    raise exception 'forbidden';
  end if;

  select * into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.version <> p_expected_version then
    raise exception 'version mismatch';
  end if;

  if v_booking.status not in ('submitted', 'under_review') then
    raise exception 'invalid booking status for approval';
  end if;

  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'commission lines required';
  end if;

  for v_item in select * from jsonb_array_elements(p_lines)
  loop
    v_line_type := v_item->>'lineType';
    v_amount := (v_item->>'amountMinor')::bigint;
    if v_item ? 'membershipId' and v_item->>'membershipId' is not null and v_item->>'membershipId' <> 'null' then
      v_membership_id := (v_item->>'membershipId')::uuid;
    else
      v_membership_id := null;
    end if;

    if v_line_type is null or v_line_type not in ('hq', 'chapter', 'participant') then
      raise exception 'invalid line type';
    end if;
    if v_amount is null or v_amount <= 0 then
      raise exception 'invalid line amount';
    end if;
    if v_line_type = 'participant' and v_membership_id is null then
      raise exception 'participant line requires membership';
    end if;
    if v_line_type <> 'participant' and v_membership_id is not null then
      raise exception 'hq/chapter lines must not carry membership id';
    end if;

    v_sum := v_sum + v_amount;
    if v_line_type = 'hq' then
      v_hq_total := v_hq_total + v_amount;
    end if;
    v_sort := v_sort + 1;
  end loop;

  if v_sum <> v_booking.gross_amount_minor then
    raise exception 'commission lines must sum to gross amount';
  end if;

  if not coalesce(v_booking.chapter_per_event_fee_prepaid, false) then
    v_min_hq := (v_booking.gross_amount_minor * 20 + 99) / 100;
    if v_hq_total < v_min_hq then
      raise exception 'when per-event fee is not prepaid, hq (org) lines must total at least 20 percent of gross';
    end if;
  end if;

  delete from public.booking_commission_lines where booking_id = p_booking_id;

  v_sort := 0;
  for v_item in select * from jsonb_array_elements(p_lines)
  loop
    v_line_type := v_item->>'lineType';
    v_amount := (v_item->>'amountMinor')::bigint;
    if v_item ? 'membershipId' and v_item->>'membershipId' is not null and v_item->>'membershipId' <> 'null' then
      v_membership_id := (v_item->>'membershipId')::uuid;
    else
      v_membership_id := null;
    end if;
    v_sort := v_sort + 1;

    insert into public.booking_commission_lines (booking_id, line_type, membership_id, amount_minor, sort_order)
    values (p_booking_id, v_line_type, v_membership_id, v_amount, v_sort);
  end loop;

  update public.bookings
  set
    status = 'approved',
    payout_status = 'pending',
    approved_at = now(),
    version = version + 1,
    updated_at = now()
  where id = p_booking_id;

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    'booking_approved',
    jsonb_build_object(
      'fromStatus', v_booking.status,
      'toStatus', 'approved',
      'payoutStatus', 'pending',
      'lineCount', jsonb_array_length(p_lines)
    )
  );

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    'commission_lines_set',
    jsonb_build_object('source', 'approval_atomic')
  );

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    'payout_status_changed',
    jsonb_build_object('from', v_booking.payout_status, 'to', 'pending')
  );
end;
$$;
