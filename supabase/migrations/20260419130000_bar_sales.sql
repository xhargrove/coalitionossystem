-- Bar sales module (separate from bookings/finance domain tables).
-- Prefix: bar_*

create table if not exists public.bar_chapter_stripe_accounts (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null unique references public.chapters(id) on delete cascade,
  stripe_account_id text not null,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  requirements jsonb not null default '{}'::jsonb,
  platform_fee_bps smallint not null default 500,
  connected_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bar_chapter_stripe_accounts_fee_bps check (platform_fee_bps >= 0 and platform_fee_bps <= 10000)
);

create index if not exists bar_chapter_stripe_accounts_stripe_account_id_idx
  on public.bar_chapter_stripe_accounts (stripe_account_id);

create table if not exists public.bar_venues (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null unique references public.chapters(id) on delete cascade,
  slug text not null unique,
  display_name text not null,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bar_venues_slug_lower check (slug = lower(slug) and slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$')
);

create index if not exists bar_venues_chapter_id_idx on public.bar_venues (chapter_id);

create table if not exists public.bar_menu_items (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.bar_venues(id) on delete cascade,
  name text not null,
  description text,
  price_minor bigint not null,
  is_available boolean not null default true,
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bar_menu_items_price_positive check (price_minor > 0)
);

create index if not exists bar_menu_items_venue_id_idx on public.bar_menu_items (venue_id);

create table if not exists public.bar_orders (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.bar_venues(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  stripe_account_id_snapshot text not null,
  customer_name text,
  customer_phone text,
  subtotal_minor bigint not null,
  total_minor bigint not null,
  application_fee_minor bigint not null default 0,
  status text not null default 'pending_payment',
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  pickup_code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bar_orders_status_check check (
    status in ('pending_payment', 'paid', 'ready', 'fulfilled', 'cancelled', 'refunded')
  ),
  constraint bar_orders_totals_nonneg check (
    subtotal_minor >= 0 and total_minor >= 0 and application_fee_minor >= 0
  )
);

create index if not exists bar_orders_chapter_id_idx on public.bar_orders (chapter_id);
create index if not exists bar_orders_venue_id_idx on public.bar_orders (venue_id);
create unique index if not exists bar_orders_checkout_session_unique
  on public.bar_orders (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

create table if not exists public.bar_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.bar_orders(id) on delete cascade,
  menu_item_id uuid references public.bar_menu_items(id) on delete set null,
  name_snapshot text not null,
  unit_price_minor_snapshot bigint not null,
  quantity int not null,
  line_total_minor bigint not null,
  constraint bar_order_items_qty check (quantity > 0),
  constraint bar_order_items_prices_nonneg check (
    unit_price_minor_snapshot > 0 and line_total_minor > 0
  )
);

create index if not exists bar_order_items_order_id_idx on public.bar_order_items (order_id);

create table if not exists public.bar_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.bar_orders(id) on delete cascade,
  event_type text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists bar_order_events_order_id_idx on public.bar_order_events (order_id);

create table if not exists public.bar_stripe_webhook_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text not null unique,
  received_at timestamptz not null default now()
);

alter table public.bar_chapter_stripe_accounts enable row level security;
alter table public.bar_venues enable row level security;
alter table public.bar_menu_items enable row level security;
alter table public.bar_orders enable row level security;
alter table public.bar_order_items enable row level security;
alter table public.bar_order_events enable row level security;
alter table public.bar_stripe_webhook_events enable row level security;

-- Chapter operators (head/manager) can read Stripe Connect snapshot for their chapter.
create policy bar_chapter_stripe_accounts_select_chapter
  on public.bar_chapter_stripe_accounts
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_chapter_stripe_accounts.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

-- Public read (QR lands on a slug; customers must see name + closed state even before Stripe is ready).
create policy bar_venues_public_select
  on public.bar_venues
  for select
  to anon, authenticated
  using (true);

-- Staff read venues for their chapter (includes draft slugs when Stripe not ready — via bypass policy below).

create policy bar_venues_staff_select
  on public.bar_venues
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_venues.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

create policy bar_venues_staff_insert
  on public.bar_venues
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_venues.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

create policy bar_venues_staff_update
  on public.bar_venues
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_venues.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  )
  with check (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_venues.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

-- Menu: public read when parent venue is publicly visible (same as bar_venues_public_select via join).
create policy bar_menu_items_public_select
  on public.bar_menu_items
  for select
  to anon, authenticated
  using (
    archived_at is null
    and is_available
    and exists (
      select 1
      from public.bar_venues v
      join public.bar_chapter_stripe_accounts s on s.chapter_id = v.chapter_id
      where v.id = bar_menu_items.venue_id
        and v.is_open
        and s.charges_enabled
    )
  );

create policy bar_menu_items_staff_all
  on public.bar_menu_items
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.bar_venues v
      join public.memberships m
        on m.chapter_id = v.chapter_id
      where v.id = bar_menu_items.venue_id
        and m.user_id = auth.uid()
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  )
  with check (
    exists (
      select 1
      from public.bar_venues v
      join public.memberships m
        on m.chapter_id = v.chapter_id
      where v.id = bar_menu_items.venue_id
        and m.user_id = auth.uid()
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

-- Orders: chapter staff read/update status for their chapter (API still validates permissions).
create policy bar_orders_chapter_select
  on public.bar_orders
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_orders.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

create policy bar_orders_chapter_update
  on public.bar_orders
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_orders.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  )
  with check (
    exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.chapter_id = bar_orders.chapter_id
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

create policy bar_order_items_chapter_select
  on public.bar_order_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.bar_orders o
      join public.memberships m
        on m.chapter_id = o.chapter_id
      where o.id = bar_order_items.order_id
        and m.user_id = auth.uid()
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

create policy bar_order_events_chapter_select
  on public.bar_order_events
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.bar_orders o
      join public.memberships m
        on m.chapter_id = o.chapter_id
      where o.id = bar_order_events.order_id
        and m.user_id = auth.uid()
        and m.status = 'active'
        and m.role in ('chapter_head', 'chapter_manager')
    )
  );

-- Webhook dedupe: service role only (no user policies).

grant select on public.bar_chapter_stripe_accounts to authenticated;
grant select, insert, update, delete on public.bar_venues to authenticated;
grant select, insert, update, delete on public.bar_menu_items to authenticated;
grant select, update on public.bar_orders to authenticated;
grant select on public.bar_order_items to authenticated;
grant select on public.bar_order_events to authenticated;

grant select on public.bar_venues to anon;
grant select on public.bar_menu_items to anon;
