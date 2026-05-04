-- Back In The Booth (BITB) — separate from bar_* tables; chapter Connect checkout + DJ commission transfer.

create table if not exists public.bitb_chapter_offers (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null unique references public.chapters(id) on delete cascade,
  public_slug text not null unique,
  display_label text not null default 'Back In the Booth',
  is_enabled boolean not null default true,
  service_price_minor bigint not null default 20000,
  dj_commission_minor bigint not null default 10000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bitb_slug_lower check (public_slug = lower(public_slug) and public_slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  constraint bitb_prices_positive check (service_price_minor > 0 and dj_commission_minor > 0),
  constraint bitb_commission_lte_service check (dj_commission_minor <= service_price_minor)
);

create index if not exists bitb_chapter_offers_chapter_id_idx on public.bitb_chapter_offers (chapter_id);

create table if not exists public.bitb_orders (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  offer_id uuid not null references public.bitb_chapter_offers(id) on delete restrict,
  stripe_account_id_snapshot text not null,
  customer_email text not null,
  artist_name text not null,
  service_date date not null,
  dj_user_id uuid not null references auth.users(id) on delete restrict,
  gross_minor bigint not null,
  dj_commission_minor bigint not null,
  status text not null default 'pending_payment',
  dj_payout_status text,
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  stripe_transfer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bitb_orders_status_check check (
    status in ('pending_payment', 'paid', 'cancelled', 'refunded')
  ),
  constraint bitb_orders_dj_payout_check check (
    dj_payout_status is null
    or dj_payout_status in ('complete', 'skipped_no_payout_account', 'transfer_failed')
  )
);

create unique index if not exists bitb_orders_checkout_session_unique
  on public.bitb_orders (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

create index if not exists bitb_orders_chapter_id_idx on public.bitb_orders (chapter_id);

alter table public.dj_chapter_profiles
  add column if not exists stripe_payout_account_id text;

alter table public.dj_chapter_profiles
  add column if not exists stripe_payout_onboarding_completed_at timestamptz;

alter table public.bitb_chapter_offers enable row level security;
alter table public.bitb_orders enable row level security;

-- Chapter operators manage offer for their chapter.
create policy bitb_offers_staff_all
  on public.bitb_chapter_offers
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bitb_chapter_offers.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  )
  with check (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bitb_chapter_offers.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

-- Public read offer row when enabled and chapter can charge (same Stripe readiness as bar).
create policy bitb_offers_public_select
  on public.bitb_chapter_offers
  for select
  to anon, authenticated
  using (
    is_enabled
    and exists (
      select 1
      from public.bar_chapter_stripe_accounts s
      where s.chapter_id = bitb_chapter_offers.chapter_id
        and s.charges_enabled
    )
  );

create policy bitb_orders_chapter_select
  on public.bitb_orders
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bitb_orders.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

grant select, insert, update, delete on public.bitb_chapter_offers to authenticated;
grant select on public.bitb_orders to authenticated;

grant select on public.bitb_chapter_offers to anon;
