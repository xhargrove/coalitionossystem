-- Simulated DJ partner ledger (no banking): records artist bookings & email blast sales with fixed economics.

create table if not exists public.dj_simulated_financial_activity (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_type text not null,
  preset_id text not null,
  event_or_campaign_label text not null,
  artist_or_detail text,
  gross_amount_minor bigint not null,
  dj_commission_minor bigint not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint dj_sim_activity_type check (activity_type in ('artist_booking', 'email_blast')),
  constraint dj_sim_gross_positive check (gross_amount_minor > 0),
  constraint dj_sim_commission_bounds check (
    dj_commission_minor >= 0 and dj_commission_minor <= gross_amount_minor
  )
);

create index if not exists idx_dj_sim_activity_user_chapter
  on public.dj_simulated_financial_activity(user_id, chapter_id, created_at desc);

alter table public.dj_simulated_financial_activity enable row level security;

drop policy if exists dj_sim_activity_select_own on public.dj_simulated_financial_activity;
create policy dj_sim_activity_select_own on public.dj_simulated_financial_activity
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists dj_sim_activity_insert_own on public.dj_simulated_financial_activity;
create policy dj_sim_activity_insert_own on public.dj_simulated_financial_activity
for insert
to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = dj_simulated_financial_activity.chapter_id
      and m.role = 'dj'
      and m.status = 'active'
  )
);

grant select, insert on public.dj_simulated_financial_activity to authenticated;

comment on table public.dj_simulated_financial_activity is
  'Illustrative ledger only — no payouts executed in-app. Rows use preset economics from application validation.';
