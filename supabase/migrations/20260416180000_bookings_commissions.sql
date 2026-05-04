-- Bookings + commissions subsystem (revenue operations, separate from chapter fee finance).

-- ---------------------------------------------------------------------------
-- HQ bookings helpers (super_admin + hq_admin only; excludes finance_admin by design)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_can_bookings_hq_write()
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

create or replace function public.current_user_can_bookings_hq_read()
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

-- ---------------------------------------------------------------------------
-- bookings
-- ---------------------------------------------------------------------------
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  created_by_user_id uuid not null references auth.users(id) on delete restrict,
  version int not null default 1,
  status text not null,
  payout_status text not null default 'none',
  client_name text not null,
  event_title text not null,
  event_starts_at timestamptz not null,
  event_ends_at timestamptz,
  location_text text not null default '',
  contact_email text,
  contact_phone text,
  gross_amount_minor bigint not null,
  currency text not null default 'USD',
  commission_basis text not null default 'gross',
  notes text,
  rejection_reason text,
  submitted_at timestamptz,
  approved_at timestamptz,
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_status_check check (
    status in (
      'draft',
      'submitted',
      'under_review',
      'approved',
      'confirmed',
      'completed',
      'cancelled',
      'rejected'
    )
  ),
  constraint bookings_payout_check check (
    payout_status in ('none', 'pending', 'approved', 'held', 'paid', 'cancelled')
  ),
  constraint bookings_gross_positive check (gross_amount_minor > 0),
  constraint bookings_currency_len check (char_length(currency) = 3)
);

create index if not exists idx_bookings_chapter on public.bookings(chapter_id, created_at desc);

-- ---------------------------------------------------------------------------
-- participants (membership must belong to booking.chapter — enforced in app + trigger)
-- ---------------------------------------------------------------------------
create table if not exists public.booking_participants (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  membership_id uuid not null references public.memberships(id) on delete cascade,
  participant_role text not null default 'talent',
  created_at timestamptz not null default now(),
  constraint booking_participants_role_check check (
    participant_role in ('talent', 'staff', 'other')
  ),
  unique (booking_id, membership_id)
);

create index if not exists idx_booking_participants_booking on public.booking_participants(booking_id);

-- ---------------------------------------------------------------------------
-- commission lines (normalized amounts, minor units)
-- ---------------------------------------------------------------------------
create table if not exists public.booking_commission_lines (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  line_type text not null,
  membership_id uuid references public.memberships(id) on delete set null,
  amount_minor bigint not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  constraint booking_commission_lines_type check (
    line_type in ('hq', 'chapter', 'participant')
  ),
  constraint booking_commission_lines_amount_positive check (amount_minor > 0),
  constraint booking_commission_lines_participant_membership check (
    (line_type = 'participant' and membership_id is not null)
    or (line_type <> 'participant' and membership_id is null)
  )
);

create index if not exists idx_booking_commission_lines_booking on public.booking_commission_lines(booking_id);

-- ---------------------------------------------------------------------------
-- append-only audit events
-- ---------------------------------------------------------------------------
create table if not exists public.booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint booking_events_type_check check (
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
      'booking_review_note'
    )
  )
);

create index if not exists idx_booking_events_booking on public.booking_events(booking_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Atomic HQ approval: replace commission lines, set booking status + payout, audit
-- ---------------------------------------------------------------------------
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
  v_item jsonb;
  v_line_type text;
  v_membership_id uuid;
  v_amount bigint;
  v_sort int := 0;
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
    v_sort := v_sort + 1;
  end loop;

  if v_sum <> v_booking.gross_amount_minor then
    raise exception 'commission lines must sum to gross amount';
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

-- GRANTs for *_atomic RPCs: 20260416180100_bookings_commissions_rpc_grants.sql (Supabase CLI splitter; see #5062)

-- ---------------------------------------------------------------------------
-- Chapter submit draft (atomic status + audit)
-- ---------------------------------------------------------------------------
create or replace function public.booking_chapter_submit_draft_atomic(
  p_booking_id uuid,
  p_actor_user_id uuid,
  p_expected_version int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.version <> p_expected_version then
    raise exception 'version mismatch';
  end if;

  if v_booking.status <> 'draft' then
    raise exception 'only draft bookings can be submitted';
  end if;

  if not public.current_user_can_bookings_hq_write() then
    if not exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = v_booking.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    ) then
      raise exception 'forbidden';
    end if;
  end if;

  update public.bookings
  set
    status = 'submitted',
    submitted_at = coalesce(submitted_at, now()),
    version = version + 1,
    updated_at = now()
  where id = p_booking_id;

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    'booking_submitted',
    jsonb_build_object('fromStatus', 'draft', 'toStatus', 'submitted')
  );
end;
$$;

-- (grant in 20260416180100)

-- Chapter cancel while draft or submitted (not after HQ approval path)
create or replace function public.booking_chapter_cancel_atomic(
  p_booking_id uuid,
  p_actor_user_id uuid,
  p_expected_version int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.version <> p_expected_version then
    raise exception 'version mismatch';
  end if;

  if v_booking.status not in ('draft', 'submitted') then
    raise exception 'invalid status for chapter cancellation';
  end if;

  if not public.current_user_can_bookings_hq_write() then
    if not exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = v_booking.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    ) then
      raise exception 'forbidden';
    end if;
  end if;

  update public.bookings
  set
    status = 'cancelled',
    payout_status = 'cancelled',
    cancelled_at = now(),
    version = version + 1,
    updated_at = now()
  where id = p_booking_id;

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    'booking_cancelled',
    jsonb_build_object(
      'fromStatus',
      v_booking.status,
      'toStatus',
      'cancelled',
      'actorScope',
      case when public.current_user_can_bookings_hq_write() then 'hq' else 'chapter' end
    )
  );
end;
$$;

-- (grant in 20260416180100)

-- HQ generic transition + single audit row (strict transitions)
create or replace function public.booking_hq_transition_atomic(
  p_booking_id uuid,
  p_actor_user_id uuid,
  p_expected_version int,
  p_target_status text,
  p_rejection_reason text,
  p_target_payout text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
  v_event text;
begin
  if not public.current_user_can_bookings_hq_write() then
    raise exception 'forbidden';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.version <> p_expected_version then
    raise exception 'version mismatch';
  end if;

  if p_target_status not in (
    'submitted', 'under_review', 'approved', 'rejected', 'confirmed', 'completed', 'cancelled'
  ) then
    raise exception 'invalid target status';
  end if;

  -- Transition guards (mirror domain; keep minimal)
  if p_target_status = 'under_review' and v_booking.status = 'submitted' then
    v_event := 'booking_under_review';
  elsif p_target_status = 'rejected' and v_booking.status in ('submitted', 'under_review') then
    v_event := 'booking_rejected';
  elsif p_target_status = 'confirmed' and v_booking.status = 'approved' then
    v_event := 'booking_confirmed';
  elsif p_target_status = 'completed' and v_booking.status = 'confirmed' then
    v_event := 'booking_completed';
  elsif p_target_status = 'cancelled' and v_booking.status in ('submitted', 'under_review', 'approved') then
    v_event := 'booking_cancelled';
  else
    raise exception 'invalid transition';
  end if;

  update public.bookings
  set
    status = p_target_status,
    rejection_reason = case when p_target_status = 'rejected' then p_rejection_reason else rejection_reason end,
    payout_status = case
      when p_target_payout is not null then p_target_payout
      when p_target_status = 'cancelled' then 'cancelled'
      else payout_status
    end,
    confirmed_at = case when p_target_status = 'confirmed' then now() else confirmed_at end,
    completed_at = case when p_target_status = 'completed' then now() else completed_at end,
    cancelled_at = case when p_target_status = 'cancelled' then now() else cancelled_at end,
    version = version + 1,
    updated_at = now()
  where id = p_booking_id;

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    v_event,
    jsonb_build_object(
      'fromStatus', v_booking.status,
      'toStatus', p_target_status,
      'rejectionReason', p_rejection_reason
    )
  );
end;
$$;

-- (grant in 20260416180100)

-- Payout-only transition (booking row must already be approved+)
create or replace function public.booking_hq_set_payout_atomic(
  p_booking_id uuid,
  p_actor_user_id uuid,
  p_expected_version int,
  p_new_payout text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
begin
  if not public.current_user_can_bookings_hq_write() then
    raise exception 'forbidden';
  end if;

  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.version <> p_expected_version then
    raise exception 'version mismatch';
  end if;

  if v_booking.status not in ('approved', 'confirmed', 'completed') and p_new_payout <> 'cancelled' then
    raise exception 'invalid booking state for payout change';
  end if;

  if p_new_payout not in ('pending', 'approved', 'held', 'paid', 'cancelled') then
    raise exception 'invalid payout status';
  end if;

  update public.bookings
  set
    payout_status = p_new_payout,
    version = version + 1,
    updated_at = now()
  where id = p_booking_id;

  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    p_booking_id,
    v_booking.chapter_id,
    p_actor_user_id,
    'payout_status_changed',
    jsonb_build_object('from', v_booking.payout_status, 'to', p_new_payout)
  );
end;
$$;

-- (grant in 20260416180100)

-- Ensure participant membership belongs to the booking's chapter
create or replace function public.trg_booking_participant_chapter_match()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapter uuid;
  v_mchapter uuid;
begin
  select b.chapter_id into v_chapter from public.bookings b where b.id = new.booking_id;
  select m.chapter_id into v_mchapter from public.memberships m where m.id = new.membership_id;
  if v_chapter is null or v_mchapter is null or v_chapter <> v_mchapter then
    raise exception 'participant membership must belong to booking chapter';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_booking_participant_chapter_match on public.booking_participants;
create trigger trg_booking_participant_chapter_match
before insert or update on public.booking_participants
for each row execute procedure public.trg_booking_participant_chapter_match();

-- Audit row on booking insert (chapter users cannot insert booking_events directly)
create or replace function public.trg_bookings_audit_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    new.id,
    new.chapter_id,
    new.created_by_user_id,
    'booking_created',
    jsonb_build_object(
      'eventTitle', new.event_title,
      'grossAmountMinor', new.gross_amount_minor,
      'currency', new.currency
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_bookings_audit_insert on public.bookings;
create trigger trg_bookings_audit_insert
after insert on public.bookings
for each row execute procedure public.trg_bookings_audit_insert();

create or replace function public.trg_booking_participants_audit_ins()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapter uuid;
begin
  select b.chapter_id into v_chapter from public.bookings b where b.id = new.booking_id;
  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    new.booking_id,
    v_chapter,
    auth.uid(),
    'participant_assigned',
    jsonb_build_object('membershipId', new.membership_id, 'participantRole', new.participant_role)
  );
  return new;
end;
$$;

create or replace function public.trg_booking_participants_audit_del()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapter uuid;
begin
  select b.chapter_id into v_chapter from public.bookings b where b.id = old.booking_id;
  insert into public.booking_events (booking_id, chapter_id, actor_user_id, event_type, payload)
  values (
    old.booking_id,
    v_chapter,
    auth.uid(),
    'participant_unassigned',
    jsonb_build_object('membershipId', old.membership_id)
  );
  return old;
end;
$$;

drop trigger if exists trg_booking_participants_audit_ins on public.booking_participants;
create trigger trg_booking_participants_audit_ins
after insert on public.booking_participants
for each row execute procedure public.trg_booking_participants_audit_ins();

drop trigger if exists trg_booking_participants_audit_del on public.booking_participants;
create trigger trg_booking_participants_audit_del
after delete on public.booking_participants
for each row execute procedure public.trg_booking_participants_audit_del();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.bookings enable row level security;
alter table public.booking_participants enable row level security;
alter table public.booking_commission_lines enable row level security;
alter table public.booking_events enable row level security;

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
for select to authenticated
using (
  public.current_user_can_bookings_hq_read()
  or public.current_user_has_active_membership(chapter_id)
);

drop policy if exists bookings_insert_chapter_or_hq on public.bookings;
create policy bookings_insert_chapter_or_hq on public.bookings
for insert to authenticated
with check (
  public.current_user_can_bookings_hq_write()
  or (
    public.current_user_has_active_membership(chapter_id)
    and exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bookings.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
    and created_by_user_id = auth.uid()
    and status = 'draft'
    and payout_status = 'none'
  )
);

drop policy if exists bookings_update_hq on public.bookings;
create policy bookings_update_hq on public.bookings
for update to authenticated
using (public.current_user_can_bookings_hq_write())
with check (public.current_user_can_bookings_hq_write());

drop policy if exists bookings_update_chapter_draft on public.bookings;
create policy bookings_update_chapter_draft on public.bookings
for update to authenticated
using (
  status = 'draft'
  and public.current_user_has_active_membership(chapter_id)
  and exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = bookings.chapter_id
      and m.status = 'active'
      and m.role in ('chapter_head', 'chapter_manager')
  )
)
with check (
  status = 'draft'
  and payout_status = 'none'
  and chapter_id = bookings.chapter_id
);

drop policy if exists bookings_delete_hq on public.bookings;
create policy bookings_delete_hq on public.bookings
for delete to authenticated
using (public.current_user_can_bookings_hq_write());

-- participants
drop policy if exists booking_participants_select on public.booking_participants;
create policy booking_participants_select on public.booking_participants
for select to authenticated
using (
  exists (
    select 1
    from public.bookings b
    where b.id = booking_participants.booking_id
      and (
        public.current_user_can_bookings_hq_read()
        or public.current_user_has_active_membership(b.chapter_id)
      )
  )
);

drop policy if exists booking_participants_mutate on public.booking_participants;
create policy booking_participants_mutate on public.booking_participants
for all to authenticated
using (
  public.current_user_can_bookings_hq_write()
  or (
    exists (
      select 1
      from public.bookings b
      where b.id = booking_participants.booking_id
        and b.status in ('draft', 'submitted', 'under_review')
        and public.current_user_has_active_membership(b.chapter_id)
        and exists (
          select 1
          from public.memberships m
          where m.user_id = auth.uid()
            and m.chapter_id = b.chapter_id
            and m.status = 'active'
            and m.role in ('chapter_head', 'chapter_manager')
        )
    )
  )
)
with check (
  public.current_user_can_bookings_hq_write()
  or (
    exists (
      select 1
      from public.bookings b
      where b.id = booking_participants.booking_id
        and b.status in ('draft', 'submitted', 'under_review')
        and public.current_user_has_active_membership(b.chapter_id)
        and exists (
          select 1
          from public.memberships m
          where m.user_id = auth.uid()
            and m.chapter_id = b.chapter_id
            and m.status = 'active'
            and m.role in ('chapter_head', 'chapter_manager')
        )
    )
  )
);

-- commission lines: HQ writes; read for chapter/HQ
drop policy if exists booking_commission_lines_select on public.booking_commission_lines;
create policy booking_commission_lines_select on public.booking_commission_lines
for select to authenticated
using (
  exists (
    select 1
    from public.bookings b
    where b.id = booking_commission_lines.booking_id
      and (
        public.current_user_can_bookings_hq_read()
        or public.current_user_has_active_membership(b.chapter_id)
      )
  )
);

drop policy if exists booking_commission_lines_mutate_hq on public.booking_commission_lines;
create policy booking_commission_lines_mutate_hq on public.booking_commission_lines
for all to authenticated
using (public.current_user_can_bookings_hq_write())
with check (public.current_user_can_bookings_hq_write());

-- events: read if can read booking; insert handled by HQ policy + no direct chapter insert — use RPCs for chapter paths that need events
drop policy if exists booking_events_select on public.booking_events;
create policy booking_events_select on public.booking_events
for select to authenticated
using (
  public.current_user_can_bookings_hq_read()
  or public.current_user_has_active_membership(chapter_id)
);

drop policy if exists booking_events_insert_hq on public.booking_events;
create policy booking_events_insert_hq on public.booking_events
for insert to authenticated
with check (public.current_user_can_bookings_hq_write());

drop policy if exists booking_events_no_update on public.booking_events;
create policy booking_events_no_update on public.booking_events
for update to authenticated
using (false);

drop policy if exists booking_events_no_delete on public.booking_events;
create policy booking_events_no_delete on public.booking_events
for delete to authenticated
using (false);
