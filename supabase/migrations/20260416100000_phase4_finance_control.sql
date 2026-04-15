-- Phase 4: fee plans, obligations, payments, allocations, append-only financial events.

create table if not exists public.fee_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  amount_minor bigint not null,
  currency text not null default 'USD',
  cadence text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint fee_plans_amount_positive check (amount_minor > 0),
  constraint fee_plans_cadence check (cadence in ('monthly', 'quarterly', 'annual', 'one_time'))
);

create table if not exists public.fee_obligations (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  fee_plan_id uuid references public.fee_plans(id) on delete set null,
  billing_period_start date not null,
  billing_period_end date not null,
  due_at timestamptz not null,
  amount_minor bigint not null,
  currency text not null default 'USD',
  waived_amount_minor bigint not null default 0,
  status text not null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint fee_obligations_amount_positive check (amount_minor > 0),
  constraint fee_obligations_waived_nonnegative check (waived_amount_minor >= 0),
  constraint fee_obligations_period check (billing_period_end >= billing_period_start),
  constraint fee_obligations_status check (
    status in ('open', 'partially_paid', 'paid', 'waived', 'voided')
  ),
  constraint fee_obligations_unique_period unique (chapter_id, billing_period_start, billing_period_end)
);

create index if not exists idx_fee_obligations_chapter on public.fee_obligations(chapter_id);
create index if not exists idx_fee_obligations_due on public.fee_obligations(due_at);

create table if not exists public.payment_records (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  amount_minor bigint not null,
  currency text not null default 'USD',
  received_at timestamptz not null,
  method text not null,
  reference_note text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint payment_records_amount_positive check (amount_minor > 0),
  constraint payment_records_method check (method in ('manual', 'external'))
);

create index if not exists idx_payment_records_chapter on public.payment_records(chapter_id);

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payment_records(id) on delete cascade,
  obligation_id uuid not null references public.fee_obligations(id) on delete restrict,
  amount_minor bigint not null,
  created_at timestamptz not null default now(),
  constraint payment_allocations_amount_positive check (amount_minor > 0),
  unique (payment_id, obligation_id)
);

create index if not exists idx_payment_allocations_obligation on public.payment_allocations(obligation_id);

create table if not exists public.financial_events (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  event_type text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  related_obligation_id uuid references public.fee_obligations(id) on delete set null,
  related_payment_id uuid references public.payment_records(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint financial_events_type check (
    event_type in (
      'obligation_created',
      'obligation_status_changed',
      'payment_recorded',
      'payment_allocated',
      'obligation_waived',
      'obligation_voided'
    )
  )
);

create index if not exists idx_financial_events_chapter on public.financial_events(chapter_id, created_at desc);

-- Finance-capable HQ roles (aligned with app permissions; excludes compliance-only HQ).
create or replace function public.current_user_can_finance_hq_read()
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

alter table public.fee_plans enable row level security;
alter table public.fee_obligations enable row level security;
alter table public.payment_records enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.financial_events enable row level security;

-- Fee plans: readable (reference data); mutations HQ-only
drop policy if exists fee_plans_select_hq on public.fee_plans;
drop policy if exists fee_plans_mutate_hq on public.fee_plans;

create policy fee_plans_select_auth on public.fee_plans
for select to authenticated
using (true);

create policy fee_plans_insert_hq on public.fee_plans
for insert to authenticated
with check (public.current_user_can_finance_hq_read());

create policy fee_plans_update_hq on public.fee_plans
for update to authenticated
using (public.current_user_can_finance_hq_read())
with check (public.current_user_can_finance_hq_read());

create policy fee_plans_delete_hq on public.fee_plans
for delete to authenticated
using (public.current_user_can_finance_hq_read());

-- Obligations: HQ read/write; chapter members read own chapter
drop policy if exists fee_obligations_select on public.fee_obligations;
create policy fee_obligations_select on public.fee_obligations
for select
using (
  public.current_user_can_finance_hq_read()
  or public.current_user_has_active_membership(chapter_id)
);

drop policy if exists fee_obligations_mutate_hq on public.fee_obligations;
create policy fee_obligations_mutate_hq on public.fee_obligations
for all
using (public.current_user_can_finance_hq_read())
with check (public.current_user_can_finance_hq_read());

-- Payments: same pattern
drop policy if exists payment_records_select on public.payment_records;
create policy payment_records_select on public.payment_records
for select
using (
  public.current_user_can_finance_hq_read()
  or public.current_user_has_active_membership(chapter_id)
);

drop policy if exists payment_records_mutate_hq on public.payment_records;
create policy payment_records_mutate_hq on public.payment_records
for all
using (public.current_user_can_finance_hq_read())
with check (public.current_user_can_finance_hq_read());

-- Allocations: readable if can read payment or obligation chapter
drop policy if exists payment_allocations_select on public.payment_allocations;
create policy payment_allocations_select on public.payment_allocations
for select
using (
  exists (
    select 1
    from public.payment_records pr
    where pr.id = payment_allocations.payment_id
      and (
        public.current_user_can_finance_hq_read()
        or public.current_user_has_active_membership(pr.chapter_id)
      )
  )
);

drop policy if exists payment_allocations_mutate_hq on public.payment_allocations;
create policy payment_allocations_mutate_hq on public.payment_allocations
for all
using (public.current_user_can_finance_hq_read())
with check (public.current_user_can_finance_hq_read());

-- Financial events: append-only for HQ writers; readers HQ or chapter
drop policy if exists financial_events_select on public.financial_events;
create policy financial_events_select on public.financial_events
for select
using (
  public.current_user_can_finance_hq_read()
  or public.current_user_has_active_membership(chapter_id)
);

drop policy if exists financial_events_insert_hq on public.financial_events;
create policy financial_events_insert_hq on public.financial_events
for insert
to authenticated
with check (public.current_user_can_finance_hq_read());

drop policy if exists financial_events_no_update on public.financial_events;
create policy financial_events_no_update on public.financial_events
for update
using (false);

drop policy if exists financial_events_no_delete on public.financial_events;
create policy financial_events_no_delete on public.financial_events
for delete
using (false);
