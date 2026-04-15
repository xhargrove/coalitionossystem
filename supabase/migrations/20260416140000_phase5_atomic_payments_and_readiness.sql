-- Phase 5: atomic payment recording RPC for finance integrity.

create or replace function public.record_finance_payment_atomic(
  p_chapter_id uuid,
  p_amount_minor bigint,
  p_currency text,
  p_received_at timestamptz,
  p_method text,
  p_reference_note text,
  p_actor_user_id uuid,
  p_allocations jsonb
)
returns table(payment_id uuid, allocation_count int, affected_obligation_ids uuid[])
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_payment_id uuid;
  v_sum_alloc bigint := 0;
  v_count_alloc int := 0;
  v_item jsonb;
  v_obligation_id uuid;
  v_alloc_minor bigint;
  v_obligation record;
  v_current_paid bigint;
  v_net_due bigint;
  v_new_status text;
  v_obligation_ids uuid[] := '{}';
begin
  if p_amount_minor <= 0 then
    raise exception 'payment amount must be positive';
  end if;
  if p_method not in ('manual', 'external') then
    raise exception 'invalid payment method';
  end if;
  if coalesce(jsonb_typeof(p_allocations), '') <> 'array' then
    raise exception 'allocations must be a json array';
  end if;
  if jsonb_array_length(p_allocations) = 0 then
    raise exception 'allocations must not be empty';
  end if;

  for v_item in select * from jsonb_array_elements(p_allocations)
  loop
    v_obligation_id := (v_item->>'obligationId')::uuid;
    v_alloc_minor := (v_item->>'amountMinor')::bigint;

    if v_obligation_id is null then
      raise exception 'allocation obligationId is required';
    end if;
    if v_alloc_minor is null or v_alloc_minor <= 0 then
      raise exception 'allocation amount must be positive';
    end if;
    if v_obligation_id = any(v_obligation_ids) then
      raise exception 'duplicate obligation in allocations';
    end if;

    v_sum_alloc := v_sum_alloc + v_alloc_minor;
    v_count_alloc := v_count_alloc + 1;
    v_obligation_ids := array_append(v_obligation_ids, v_obligation_id);
  end loop;

  if v_sum_alloc <> p_amount_minor then
    raise exception 'allocation sum must equal payment amount';
  end if;

  -- lock and validate targeted obligations before writing payment rows.
  foreach v_obligation_id in array v_obligation_ids
  loop
    select *
    into v_obligation
    from public.fee_obligations fo
    where fo.id = v_obligation_id
    for update;

    if not found then
      raise exception 'unknown obligation %', v_obligation_id;
    end if;
    if v_obligation.chapter_id <> p_chapter_id then
      raise exception 'allocation chapter mismatch for obligation %', v_obligation_id;
    end if;
    if v_obligation.currency <> p_currency then
      raise exception 'currency mismatch for obligation %', v_obligation_id;
    end if;
    if v_obligation.status = 'voided' then
      raise exception 'cannot allocate to voided obligation %', v_obligation_id;
    end if;

    select coalesce(sum(pa.amount_minor), 0)
      into v_current_paid
    from public.payment_allocations pa
    where pa.obligation_id = v_obligation_id;

    select (v_item->>'amountMinor')::bigint
      into v_alloc_minor
    from jsonb_array_elements(p_allocations) v_item
    where (v_item->>'obligationId')::uuid = v_obligation_id
    limit 1;

    v_net_due := greatest(v_obligation.amount_minor - v_obligation.waived_amount_minor, 0);
    if v_current_paid + v_alloc_minor > v_net_due then
      raise exception 'allocation exceeds remaining net due for obligation %', v_obligation_id;
    end if;
  end loop;

  insert into public.payment_records (
    chapter_id,
    amount_minor,
    currency,
    received_at,
    method,
    reference_note,
    created_by
  )
  values (
    p_chapter_id,
    p_amount_minor,
    p_currency,
    p_received_at,
    p_method,
    p_reference_note,
    p_actor_user_id
  )
  returning id into v_payment_id;

  insert into public.financial_events (
    chapter_id,
    event_type,
    actor_user_id,
    payload,
    related_payment_id
  )
  values (
    p_chapter_id,
    'payment_recorded',
    p_actor_user_id,
    jsonb_build_object(
      'paymentId', v_payment_id,
      'amountMinor', p_amount_minor,
      'receivedAt', p_received_at,
      'method', p_method
    ),
    v_payment_id
  );

  for v_item in select * from jsonb_array_elements(p_allocations)
  loop
    v_obligation_id := (v_item->>'obligationId')::uuid;
    v_alloc_minor := (v_item->>'amountMinor')::bigint;

    insert into public.payment_allocations (payment_id, obligation_id, amount_minor)
    values (v_payment_id, v_obligation_id, v_alloc_minor);

    insert into public.financial_events (
      chapter_id,
      event_type,
      actor_user_id,
      payload,
      related_obligation_id,
      related_payment_id
    )
    values (
      p_chapter_id,
      'payment_allocated',
      p_actor_user_id,
      jsonb_build_object(
        'paymentId', v_payment_id,
        'obligationId', v_obligation_id,
        'amountMinor', v_alloc_minor
      ),
      v_obligation_id,
      v_payment_id
    );
  end loop;

  foreach v_obligation_id in array v_obligation_ids
  loop
    select *
    into v_obligation
    from public.fee_obligations fo
    where fo.id = v_obligation_id
    for update;

    select coalesce(sum(pa.amount_minor), 0)
      into v_current_paid
    from public.payment_allocations pa
    where pa.obligation_id = v_obligation_id;

    v_net_due := greatest(v_obligation.amount_minor - v_obligation.waived_amount_minor, 0);
    if v_obligation.status = 'voided' then
      v_new_status := 'voided';
    elsif v_obligation.waived_amount_minor >= v_obligation.amount_minor and v_obligation.amount_minor > 0 then
      v_new_status := 'waived';
    elsif v_net_due <= 0 or v_current_paid >= v_net_due then
      v_new_status := 'paid';
    elsif v_current_paid > 0 then
      v_new_status := 'partially_paid';
    else
      v_new_status := 'open';
    end if;

    if v_new_status <> v_obligation.status then
      update public.fee_obligations
      set status = v_new_status, version = v_obligation.version + 1
      where id = v_obligation_id;

      insert into public.financial_events (
        chapter_id,
        event_type,
        actor_user_id,
        payload,
        related_obligation_id,
        related_payment_id
      )
      values (
        p_chapter_id,
        'obligation_status_changed',
        p_actor_user_id,
        jsonb_build_object(
          'obligationId', v_obligation_id,
          'from', v_obligation.status,
          'to', v_new_status,
          'source', 'record_finance_payment_atomic'
        ),
        v_obligation_id,
        v_payment_id
      );
    end if;
  end loop;

  return query
  select v_payment_id, v_count_alloc, v_obligation_ids;
end;
$$;

-- GRANT is in 20260416140100_phase5_record_finance_payment_atomic_grant.sql (CLI splitter + function name `*_atomic`)
