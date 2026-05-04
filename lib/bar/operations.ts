import { randomInt, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import type { UserContext } from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import type { BarOrderStatus } from "@/lib/bar/domain";
import {
  assertOrderTransitionAllowed,
  computeOrderTotals,
  computePlatformFeeMinor,
  type PricedLine
} from "@/lib/bar/domain";
import { BarError } from "@/lib/bar/errors";
import { getBarAppBaseUrl } from "@/lib/bar/publicUrl";
import { getStripe, isStripeConfigured } from "@/lib/bar/stripeClient";
import {
  barCustomerCheckoutSchema,
  barMenuItemUpsertSchema,
  barOrderStatusUpdateSchema,
  barVenueUpsertSchema,
  chapterStripePlatformFeeUpdateSchema,
  type BarCustomerCheckoutInput
} from "@/lib/bar/validation";

const PICKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generatePickupCode(): string {
  let out = "";
  for (let i = 0; i < 4; i++) {
    out += PICKUP_ALPHABET[randomInt(PICKUP_ALPHABET.length)]!;
  }
  return out;
}

export type PublicVenuePayload = {
  venue: {
    id: string;
    slug: string;
    displayName: string;
    isOpen: boolean;
    chargesEnabled: boolean;
    acceptingOrders: boolean;
  };
  items: Array<{
    id: string;
    name: string;
    description: string | null;
    priceMinor: number;
    sortOrder: number;
  }>;
};

export async function getPublicVenueWithMenu(
  supabase: SupabaseClient,
  slug: string
): Promise<PublicVenuePayload | null> {
  const normalized = slug.trim().toLowerCase();
  const { data: venue, error: vErr } = await supabase
    .from("bar_venues")
    .select("id, slug, display_name, is_open, chapter_id")
    .eq("slug", normalized)
    .maybeSingle();

  if (vErr || !venue) {
    return null;
  }

  const { data: stripeRow } = await supabase
    .from("bar_chapter_stripe_accounts")
    .select("charges_enabled")
    .eq("chapter_id", venue.chapter_id)
    .maybeSingle();

  const chargesEnabled = Boolean(stripeRow?.charges_enabled);
  const acceptingOrders = Boolean(venue.is_open && chargesEnabled);

  const { data: items, error: iErr } = await supabase
    .from("bar_menu_items")
    .select("id, name, description, price_minor, sort_order, is_available, archived_at")
    .eq("venue_id", venue.id)
    .is("archived_at", null)
    .order("sort_order", { ascending: true });

  if (iErr) {
    return null;
  }

  const visibleItems =
    acceptingOrders && venue.is_open
      ? (items ?? []).filter((r) => r.is_available)
      : [];

  return {
    venue: {
      id: venue.id,
      slug: venue.slug,
      displayName: venue.display_name,
      isOpen: venue.is_open,
      chargesEnabled,
      acceptingOrders
    },
    items: visibleItems.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      priceMinor: Number(r.price_minor),
      sortOrder: r.sort_order
    }))
  };
}

export async function createPendingOrderAndCheckoutSession(
  input: BarCustomerCheckoutInput
): Promise<{ checkoutUrl: string; orderId: string }> {
  if (!isStripeConfigured()) {
    throw new BarError("bar_stripe_not_configured", "Stripe is not configured on this server.", 503);
  }

  const parsed = barCustomerCheckoutSchema.parse(input);
  const admin = getSupabaseServiceClient();
  const stripe = getStripe();
  const base = getBarAppBaseUrl();

  const slug = parsed.venueSlug.trim().toLowerCase();

  const { data: venue, error: vErr } = await admin
    .from("bar_venues")
    .select("id, slug, chapter_id, is_open")
    .eq("slug", slug)
    .maybeSingle();

  if (vErr || !venue) {
    throw new BarError("bar_venue_not_found", "Bar venue not found.", 404);
  }

  const { data: stripeAcct, error: sErr } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("stripe_account_id, charges_enabled, platform_fee_bps")
    .eq("chapter_id", venue.chapter_id)
    .maybeSingle();

  if (sErr) {
    throw new BarError("bar_migration_required", sErr.message, 503);
  }

  if (!stripeAcct?.stripe_account_id) {
    throw new BarError("bar_stripe_not_connected", "This chapter has not connected Stripe yet.", 503);
  }

  if (!venue.is_open) {
    throw new BarError("bar_venue_closed", "This bar is closed right now.", 409);
  }

  if (!stripeAcct.charges_enabled) {
    throw new BarError("bar_charges_disabled", "This bar cannot accept payments yet.", 409);
  }

  const menuIds = parsed.lines.map((l) => l.menuItemId);
  const { data: menuRows, error: mErr } = await admin
    .from("bar_menu_items")
    .select("id, name, price_minor, is_available, archived_at")
    .eq("venue_id", venue.id)
    .in("id", menuIds);

  if (mErr || !menuRows || menuRows.length !== new Set(menuIds).size) {
    throw new BarError("bar_invalid_cart", "One or more menu items are invalid.", 400);
  }

  const qtyById = new Map<string, number>();
  for (const line of parsed.lines) {
    qtyById.set(line.menuItemId, (qtyById.get(line.menuItemId) ?? 0) + line.quantity);
  }

  const pricedLines: PricedLine[] = [];
  for (const [menuItemId, quantity] of qtyById) {
    const row = menuRows.find((r) => r.id === menuItemId);
    if (!row || row.archived_at || !row.is_available) {
      throw new BarError("bar_item_unavailable", "One or more items are unavailable.", 409);
    }
    const unit = Number(row.price_minor);
    pricedLines.push({
      menuItemId,
      name: row.name,
      unitPriceMinor: unit,
      quantity,
      lineTotalMinor: unit * quantity
    });
  }

  const { subtotalMinor, totalMinor } = computeOrderTotals(pricedLines);
  const platformFeeBps = Number(stripeAcct.platform_fee_bps ?? 500);
  const applicationFeeMinor = computePlatformFeeMinor(totalMinor, platformFeeBps);

  const orderId = randomUUID();
  const pickupCode = generatePickupCode();

  const { error: orderErr } = await admin.from("bar_orders").insert({
    id: orderId,
    venue_id: venue.id,
    chapter_id: venue.chapter_id,
    stripe_account_id_snapshot: stripeAcct.stripe_account_id,
    customer_name: parsed.customerName ?? null,
    customer_phone: parsed.customerPhone ?? null,
    subtotal_minor: subtotalMinor,
    total_minor: totalMinor,
    application_fee_minor: applicationFeeMinor,
    status: "pending_payment",
    pickup_code: pickupCode
  });

  if (orderErr) {
    throw new BarError("bar_migration_required", orderErr.message, 503);
  }

  const itemRows = pricedLines.flatMap((line) => ({
    order_id: orderId,
    menu_item_id: line.menuItemId,
    name_snapshot: line.name,
    unit_price_minor_snapshot: line.unitPriceMinor,
    quantity: line.quantity,
    line_total_minor: line.lineTotalMinor
  }));

  const { error: itemErr } = await admin.from("bar_order_items").insert(itemRows);

  if (itemErr) {
    await admin.from("bar_orders").delete().eq("id", orderId);
    throw new BarError("bar_migration_required", itemErr.message, 503);
  }

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      client_reference_id: orderId,
      success_url: `${base}/bar/${encodeURIComponent(venue.slug)}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/bar/${encodeURIComponent(venue.slug)}/cancel`,
      metadata: {
        bar_order_id: orderId,
        coalition_bar: "1"
      },
      payment_intent_data:
        applicationFeeMinor > 0
          ? {
              application_fee_amount: applicationFeeMinor,
              metadata: { bar_order_id: orderId }
            }
          : {
              metadata: { bar_order_id: orderId }
            },
      line_items: pricedLines.map((line) => ({
        quantity: line.quantity,
        price_data: {
          currency: "usd",
          unit_amount: line.unitPriceMinor,
          product_data: {
            name: line.name
          }
        }
      }))
    },
    { stripeAccount: stripeAcct.stripe_account_id }
  );

  if (!session.url) {
    await admin.from("bar_orders").delete().eq("id", orderId);
    throw new BarError("bar_stripe_not_configured", "Checkout session did not return a URL.", 503);
  }

  const { error: upErr } = await admin
    .from("bar_orders")
    .update({
      stripe_checkout_session_id: session.id,
      updated_at: new Date().toISOString()
    })
    .eq("id", orderId);

  if (upErr) {
    throw new BarError("bar_migration_required", upErr.message, 503);
  }

  return { checkoutUrl: session.url, orderId };
}

export async function getOrderPublicStatusBySessionId(sessionId: string): Promise<{
  status: BarOrderStatus;
  pickupCode: string | null;
  displayName: string;
} | null> {
  const admin = getSupabaseServiceClient();
  const { data: order, error } = await admin
    .from("bar_orders")
    .select("status, pickup_code, venue_id")
    .eq("stripe_checkout_session_id", sessionId)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  const { data: venueRow } = await admin
    .from("bar_venues")
    .select("display_name")
    .eq("id", order.venue_id)
    .maybeSingle();

  const displayName = venueRow?.display_name ?? "Bar";

  return {
    status: order.status as BarOrderStatus,
    pickupCode: order.pickup_code,
    displayName
  };
}

function requireChapterBarRoles(
  context: UserContext,
  chapterId: string,
  need: "menu" | "orders" | "stripe"
): void {
  const m = context.memberships.find((x) => x.chapterId === chapterId && x.status === "active");
  if (!m) {
    throw new BarError("bar_forbidden", "No active membership for this chapter.", 403);
  }
  if (need === "stripe") {
    if (!hasPermission(m.role, "bar.stripe.connect")) {
      throw new BarError("bar_forbidden", "Your role cannot manage Stripe for this chapter.", 403);
    }
    return;
  }
  if (need === "menu") {
    if (!hasPermission(m.role, "bar.menu.manage")) {
      throw new BarError("bar_forbidden", "Your role cannot edit the bar menu.", 403);
    }
    return;
  }
  if (!hasPermission(m.role, "bar.orders.fulfill")) {
    throw new BarError("bar_forbidden", "Your role cannot update bar orders.", 403);
  }
}

export async function upsertBarVenue(context: UserContext, body: unknown): Promise<void> {
  const parsed = barVenueUpsertSchema.parse(body);
  requireChapterBarRoles(context, parsed.chapterId, "menu");

  const supabase = getSupabaseServiceClient();
  const { data: existing } = await supabase
    .from("bar_venues")
    .select("id")
    .eq("chapter_id", parsed.chapterId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("bar_venues")
      .update({
        slug: parsed.slug,
        display_name: parsed.displayName,
        is_open: parsed.isOpen,
        updated_at: new Date().toISOString()
      })
      .eq("id", existing.id);

    if (error) {
      throw new BarError("bar_migration_required", error.message, 503);
    }
    return;
  }

  const { error } = await supabase.from("bar_venues").insert({
    chapter_id: parsed.chapterId,
    slug: parsed.slug,
    display_name: parsed.displayName,
    is_open: parsed.isOpen
  });

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
}

export async function createMenuItem(context: UserContext, body: unknown): Promise<{ id: string }> {
  const parsed = barMenuItemUpsertSchema.parse(body);
  requireChapterBarRoles(context, parsed.chapterId, "menu");

  const admin = getSupabaseServiceClient();
  const { data: venue, error: vErr } = await admin
    .from("bar_venues")
    .select("id")
    .eq("chapter_id", parsed.chapterId)
    .maybeSingle();

  if (vErr || !venue) {
    throw new BarError("bar_venue_not_found", "Create a bar venue first.", 400);
  }

  const { data: row, error } = await admin
    .from("bar_menu_items")
    .insert({
      venue_id: venue.id,
      name: parsed.name,
      description: parsed.description ?? null,
      price_minor: parsed.priceMinor,
      sort_order: parsed.sortOrder ?? 0,
      is_available: parsed.isAvailable ?? true
    })
    .select("id")
    .single();

  if (error || !row) {
    throw new BarError("bar_migration_required", error?.message ?? "Insert failed", 503);
  }

  return { id: row.id as string };
}

export async function updateMenuItem(
  context: UserContext,
  itemId: string,
  body: unknown
): Promise<void> {
  const parsed = barMenuItemUpsertSchema.parse(body);
  requireChapterBarRoles(context, parsed.chapterId, "menu");

  const admin = getSupabaseServiceClient();
  const { data: venue } = await admin
    .from("bar_venues")
    .select("id")
    .eq("chapter_id", parsed.chapterId)
    .maybeSingle();

  if (!venue) {
    throw new BarError("bar_venue_not_found", "Bar venue missing.", 400);
  }

  const { error } = await admin
    .from("bar_menu_items")
    .update({
      name: parsed.name,
      description: parsed.description ?? null,
      price_minor: parsed.priceMinor,
      sort_order: parsed.sortOrder ?? 0,
      is_available: parsed.isAvailable ?? true,
      updated_at: new Date().toISOString()
    })
    .eq("id", itemId)
    .eq("venue_id", venue.id);

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
}

export async function archiveMenuItem(
  context: UserContext,
  chapterId: string,
  itemId: string
): Promise<void> {
  requireChapterBarRoles(context, chapterId, "menu");

  const admin = getSupabaseServiceClient();
  const { data: venue } = await admin
    .from("bar_venues")
    .select("id")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (!venue) {
    throw new BarError("bar_venue_not_found", "Bar venue missing.", 400);
  }

  const { error } = await admin
    .from("bar_menu_items")
    .update({
      archived_at: new Date().toISOString(),
      is_available: false,
      updated_at: new Date().toISOString()
    })
    .eq("id", itemId)
    .eq("venue_id", venue.id);

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
}

export async function setBarOrderStatus(context: UserContext, body: unknown): Promise<void> {
  const parsed = barOrderStatusUpdateSchema.parse(body);
  requireChapterBarRoles(context, parsed.chapterId, "orders");

  const admin = getSupabaseServiceClient();
  const { data: order, error: oErr } = await admin
    .from("bar_orders")
    .select("id, status, chapter_id")
    .eq("id", parsed.orderId)
    .maybeSingle();

  if (oErr || !order || order.chapter_id !== parsed.chapterId) {
    throw new BarError("bar_forbidden", "Order not found for this chapter.", 404);
  }

  const from = order.status as BarOrderStatus;
  const to = parsed.status as BarOrderStatus;
  assertOrderTransitionAllowed(from, to);

  const { error } = await admin
    .from("bar_orders")
    .update({
      status: to,
      updated_at: new Date().toISOString()
    })
    .eq("id", order.id);

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
}

export async function listOrdersForChapter(
  context: UserContext,
  chapterId: string
): Promise<
  Array<{
    id: string;
    status: BarOrderStatus;
    pickupCode: string;
    totalMinor: number;
    createdAt: string;
    items: Array<{ name: string; quantity: number }>;
  }>
> {
  requireChapterBarRoles(context, chapterId, "orders");

  const admin = getSupabaseServiceClient();
  const { data: orders, error } = await admin
    .from("bar_orders")
    .select("id, status, pickup_code, total_minor, created_at")
    .eq("chapter_id", chapterId)
    .in("status", ["paid", "ready"])
    .order("created_at", { ascending: true });

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }

  const orderIds = (orders ?? []).map((o) => o.id);
  if (orderIds.length === 0) {
    return [];
  }

  const { data: lines, error: lErr } = await admin
    .from("bar_order_items")
    .select("order_id, name_snapshot, quantity")
    .in("order_id", orderIds);

  if (lErr) {
    throw new BarError("bar_migration_required", lErr.message, 503);
  }

  const byOrder = new Map<string, Array<{ name: string; quantity: number }>>();
  for (const line of lines ?? []) {
    const arr = byOrder.get(line.order_id) ?? [];
    arr.push({ name: line.name_snapshot, quantity: line.quantity });
    byOrder.set(line.order_id, arr);
  }

  return (orders ?? []).map((o) => ({
    id: o.id,
    status: o.status as BarOrderStatus,
    pickupCode: o.pickup_code,
    totalMinor: Number(o.total_minor),
    createdAt: o.created_at,
    items: byOrder.get(o.id) ?? []
  }));
}

export async function loadChapterBarWorkspace(
  context: UserContext,
  chapterId: string
): Promise<{
  venue: { id: string; slug: string; displayName: string; isOpen: boolean } | null;
  stripe: {
    stripeAccountId: string | null;
    chargesEnabled: boolean;
    payoutsEnabled: boolean;
    detailsSubmitted: boolean;
    platformFeeBps: number;
    requirements: Record<string, unknown>;
  } | null;
  items: Array<{
    id: string;
    name: string;
    description: string | null;
    priceMinor: number;
    sortOrder: number;
    isAvailable: boolean;
    archivedAt: string | null;
  }>;
}> {
  const canMenu = context.memberships.some(
    (m) =>
      m.chapterId === chapterId &&
      m.status === "active" &&
      hasPermission(m.role, "bar.menu.manage")
  );
  const canOrders = context.memberships.some(
    (m) =>
      m.chapterId === chapterId &&
      m.status === "active" &&
      hasPermission(m.role, "bar.orders.fulfill")
  );
  const canStripe = context.memberships.some(
    (m) =>
      m.chapterId === chapterId &&
      m.status === "active" &&
      hasPermission(m.role, "bar.stripe.connect")
  );
  if (!canMenu && !canOrders && !canStripe) {
    throw new BarError("bar_forbidden", "Your role cannot access bar tools for this chapter.", 403);
  }

  const admin = getSupabaseServiceClient();

  const { data: venue } = await admin
    .from("bar_venues")
    .select("id, slug, display_name, is_open")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  const { data: stripeRow } = await admin
    .from("bar_chapter_stripe_accounts")
    .select(
      "stripe_account_id, charges_enabled, payouts_enabled, details_submitted, platform_fee_bps, requirements"
    )
    .eq("chapter_id", chapterId)
    .maybeSingle();

  let items: Array<{
    id: string;
    name: string;
    description: string | null;
    priceMinor: number;
    sortOrder: number;
    isAvailable: boolean;
    archivedAt: string | null;
  }> = [];

  if (venue) {
    const { data: rawItems } = await admin
      .from("bar_menu_items")
      .select("id, name, description, price_minor, sort_order, is_available, archived_at")
      .eq("venue_id", venue.id)
      .order("sort_order", { ascending: true });

    items =
      rawItems?.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        priceMinor: Number(r.price_minor),
        sortOrder: r.sort_order,
        isAvailable: r.is_available,
        archivedAt: r.archived_at
      })) ?? [];
  }

  return {
    venue: venue
      ? {
          id: venue.id,
          slug: venue.slug,
          displayName: venue.display_name,
          isOpen: venue.is_open
        }
      : null,
    stripe: stripeRow
      ? {
          stripeAccountId: stripeRow.stripe_account_id,
          chargesEnabled: stripeRow.charges_enabled,
          payoutsEnabled: stripeRow.payouts_enabled,
          detailsSubmitted: stripeRow.details_submitted,
          platformFeeBps: Number(stripeRow.platform_fee_bps),
          requirements: (stripeRow.requirements ?? {}) as Record<string, unknown>
        }
      : null,
    items
  };
}

export async function updateHqChapterPlatformFee(chapterId: string, body: unknown): Promise<void> {
  const parsed = chapterStripePlatformFeeUpdateSchema.parse(body);
  const admin = getSupabaseServiceClient();

  const { data: row, error: selErr } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("id")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (selErr) {
    throw new BarError("bar_migration_required", selErr.message, 503);
  }
  if (!row) {
    throw new BarError(
      "bar_stripe_not_connected",
      "This chapter has not started Stripe Connect onboarding yet — there is no account row to update.",
      400
    );
  }

  const { error } = await admin
    .from("bar_chapter_stripe_accounts")
    .update({
      platform_fee_bps: parsed.platformFeeBps,
      updated_at: new Date().toISOString()
    })
    .eq("chapter_id", chapterId);

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
}

export type HqBarChapterRow = {
  chapterId: string;
  chapterName: string;
  slug: string | null;
  isOpen: boolean | null;
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  platformFeeBps: number | null;
};

export async function listHqBarChapterRows(): Promise<HqBarChapterRow[]> {
  const admin = getSupabaseServiceClient();
  const { data: chapters, error } = await admin.from("chapters").select("id, name").order("name");

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }

  const rows: HqBarChapterRow[] = [];

  for (const ch of chapters ?? []) {
    const { data: venue } = await admin
      .from("bar_venues")
      .select("slug, is_open")
      .eq("chapter_id", ch.id)
      .maybeSingle();

    const { data: stripeRow } = await admin
      .from("bar_chapter_stripe_accounts")
      .select("stripe_account_id, charges_enabled, payouts_enabled, platform_fee_bps")
      .eq("chapter_id", ch.id)
      .maybeSingle();

    rows.push({
      chapterId: ch.id as string,
      chapterName: ch.name as string,
      slug: venue?.slug ?? null,
      isOpen: venue?.is_open ?? null,
      stripeAccountId: stripeRow?.stripe_account_id ?? null,
      chargesEnabled: stripeRow?.charges_enabled ?? false,
      payoutsEnabled: stripeRow?.payouts_enabled ?? false,
      platformFeeBps: stripeRow?.platform_fee_bps != null ? Number(stripeRow.platform_fee_bps) : null
    });
  }

  return rows;
}
