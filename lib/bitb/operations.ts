import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import type { UserContext } from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import { getStripe, isStripeConfigured } from "@/lib/bar/stripeClient";
import { BitbError } from "@/lib/bitb/errors";
import { getBitbAppBaseUrl } from "@/lib/bitb/publicUrl";
import { bitbCheckoutSchema, bitbOfferUpsertSchema } from "@/lib/bitb/validation";

export type BitbPublicDj = { userId: string; stageName: string };

export type BitbPublicMeta = {
  chapterId: string;
  chapterName: string;
  slug: string;
  displayLabel: string;
  servicePriceMinor: number;
  djCommissionMinor: number;
  acceptingOrders: boolean;
  djs: BitbPublicDj[];
};

export async function getBitbPublicMeta(slug: string): Promise<BitbPublicMeta | null> {
  const admin = getSupabaseServiceClient();
  const normalized = slug.trim().toLowerCase();

  const { data: offer, error: oErr } = await admin
    .from("bitb_chapter_offers")
    .select("id, chapter_id, public_slug, display_label, is_enabled, service_price_minor, dj_commission_minor")
    .eq("public_slug", normalized)
    .maybeSingle();

  if (oErr || !offer) {
    return null;
  }

  const { data: chapter } = await admin.from("chapters").select("name").eq("id", offer.chapter_id).maybeSingle();

  const { data: stripeRow } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("charges_enabled")
    .eq("chapter_id", offer.chapter_id)
    .maybeSingle();

  const chargesEnabled = Boolean(stripeRow?.charges_enabled);
  const acceptingOrders = Boolean(offer.is_enabled && chargesEnabled);

  const { data: mems } = await admin
    .from("memberships")
    .select("user_id")
    .eq("chapter_id", offer.chapter_id)
    .eq("role", "dj")
    .eq("status", "active");

  const userIds = (mems ?? []).map((m) => m.user_id as string).filter(Boolean);
  let djs: BitbPublicDj[] = [];

  if (userIds.length > 0) {
    const { data: profs } = await admin
      .from("dj_chapter_profiles")
      .select("user_id, stage_name")
      .eq("chapter_id", offer.chapter_id)
      .in("user_id", userIds);

    const stageByUser = new Map<string, string>();
    for (const p of profs ?? []) {
      const sn = (p.stage_name as string | null)?.trim();
      stageByUser.set(p.user_id as string, sn && sn.length > 0 ? sn : "DJ");
    }

    djs = userIds.map((uid) => ({
      userId: uid,
      stageName: stageByUser.get(uid) ?? "DJ"
    }));
  }

  return {
    chapterId: offer.chapter_id as string,
    chapterName: (chapter?.name as string) ?? "Chapter",
    slug: offer.public_slug as string,
    displayLabel: offer.display_label as string,
    servicePriceMinor: Number(offer.service_price_minor),
    djCommissionMinor: Number(offer.dj_commission_minor),
    acceptingOrders,
    djs
  };
}

export async function createBitbCheckoutSession(input: unknown): Promise<{ checkoutUrl: string; orderId: string }> {
  if (!isStripeConfigured()) {
    throw new BitbError("bitb_stripe_not_configured", "Stripe is not configured on this server.", 503);
  }

  const parsed = bitbCheckoutSchema.parse(input);
  const admin = getSupabaseServiceClient();
  const stripe = getStripe();
  const base = getBitbAppBaseUrl();

  const meta = await getBitbPublicMeta(parsed.slug);
  if (!meta) {
    throw new BitbError("bitb_offer_not_found", "Offer not found.", 404);
  }

  if (!meta.acceptingOrders) {
    throw new BitbError("bitb_offer_disabled", "This offer is not accepting payments right now.", 409);
  }

  if (!meta.djs.some((d) => d.userId === parsed.djUserId)) {
    throw new BitbError("bitb_dj_not_in_chapter", "Selected DJ is not active in this chapter.", 400);
  }

  const { data: stripeAcct, error: sErr } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("stripe_account_id, charges_enabled")
    .eq("chapter_id", meta.chapterId)
    .maybeSingle();

  if (sErr) {
    throw new BitbError("bitb_migration_required", sErr.message, 503);
  }

  if (!stripeAcct?.stripe_account_id || !stripeAcct.charges_enabled) {
    throw new BitbError("bitb_charges_disabled", "Chapter payments are not enabled yet.", 503);
  }

  const { data: offerRow } = await admin
    .from("bitb_chapter_offers")
    .select("id, service_price_minor, dj_commission_minor")
    .eq("chapter_id", meta.chapterId)
    .maybeSingle();

  if (!offerRow) {
    throw new BitbError("bitb_offer_not_found", "Offer missing.", 404);
  }

  const grossMinor = Number(offerRow.service_price_minor);
  const djCommissionMinor = Number(offerRow.dj_commission_minor);

  const orderId = randomUUID();

  const { error: insErr } = await admin.from("bitb_orders").insert({
    id: orderId,
    chapter_id: meta.chapterId,
    offer_id: offerRow.id,
    stripe_account_id_snapshot: stripeAcct.stripe_account_id,
    customer_email: parsed.customerEmail,
    artist_name: parsed.artistName,
    service_date: parsed.serviceDate,
    dj_user_id: parsed.djUserId,
    gross_minor: grossMinor,
    dj_commission_minor: djCommissionMinor,
    status: "pending_payment"
  });

  if (insErr) {
    throw new BitbError("bitb_migration_required", insErr.message, 503);
  }

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      customer_email: parsed.customerEmail,
      client_reference_id: orderId,
      success_url: `${base}/services/bitb/${encodeURIComponent(meta.slug)}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/services/bitb/${encodeURIComponent(meta.slug)}/cancel`,
      metadata: {
        coalition_product: "bitb",
        bitb_order_id: orderId
      },
      payment_intent_data: {
        metadata: {
          coalition_product: "bitb",
          bitb_order_id: orderId
        }
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: grossMinor,
            product_data: {
              name: `${meta.displayLabel} — ${parsed.artistName}`,
              description: `Service date: ${parsed.serviceDate}`
            }
          }
        }
      ]
    },
    { stripeAccount: stripeAcct.stripe_account_id }
  );

  if (!session.url) {
    await admin.from("bitb_orders").delete().eq("id", orderId);
    throw new BitbError("bitb_stripe_not_configured", "Checkout did not return a URL.", 503);
  }

  const { error: upErr } = await admin
    .from("bitb_orders")
    .update({
      stripe_checkout_session_id: session.id,
      updated_at: new Date().toISOString()
    })
    .eq("id", orderId);

  if (upErr) {
    throw new BitbError("bitb_migration_required", upErr.message, 503);
  }

  return { checkoutUrl: session.url, orderId };
}

export async function upsertBitbChapterOffer(context: UserContext, body: unknown): Promise<void> {
  const parsed = bitbOfferUpsertSchema.parse(body);
  const m = context.memberships.find(
    (x) => x.chapterId === parsed.chapterId && x.status === "active"
  );
  if (!m || !hasPermission(m.role, "bitb.chapter.manage")) {
    throw new BitbError("bitb_forbidden", "Your role cannot manage Back In the Booth for this chapter.", 403);
  }

  const admin = getSupabaseServiceClient();

  const { data: existing } = await admin
    .from("bitb_chapter_offers")
    .select("id")
    .eq("chapter_id", parsed.chapterId)
    .maybeSingle();

  const label = parsed.displayLabel ?? "Back In the Booth";

  if (existing?.id) {
    const { error } = await admin
      .from("bitb_chapter_offers")
      .update({
        public_slug: parsed.publicSlug,
        display_label: label,
        is_enabled: parsed.isEnabled ?? true,
        updated_at: new Date().toISOString()
      })
      .eq("id", existing.id);

    if (error) {
      throw new BitbError("bitb_migration_required", error.message, 503);
    }
    return;
  }

  const { error } = await admin.from("bitb_chapter_offers").insert({
    chapter_id: parsed.chapterId,
    public_slug: parsed.publicSlug,
    display_label: label,
    is_enabled: parsed.isEnabled ?? true
  });

  if (error) {
    throw new BitbError("bitb_migration_required", error.message, 503);
  }
}

export async function loadChapterBitbWorkspace(
  context: UserContext,
  chapterId: string
): Promise<{
  offer: {
    id: string;
    publicSlug: string;
    displayLabel: string;
    isEnabled: boolean;
    servicePriceMinor: number;
    djCommissionMinor: number;
  } | null;
  djs: Array<{ userId: string; stageName: string; payoutAccountId: string | null }>;
}> {
  const m = context.memberships.find((x) => x.chapterId === chapterId && x.status === "active");
  if (!m || !hasPermission(m.role, "bitb.chapter.manage")) {
    throw new BitbError("bitb_forbidden", "Your role cannot manage BITB for this chapter.", 403);
  }

  const admin = getSupabaseServiceClient();

  const { data: offer } = await admin
    .from("bitb_chapter_offers")
    .select("id, public_slug, display_label, is_enabled, service_price_minor, dj_commission_minor")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  const { data: mems } = await admin
    .from("memberships")
    .select("user_id")
    .eq("chapter_id", chapterId)
    .eq("role", "dj")
    .eq("status", "active");

  const userIds = (mems ?? []).map((x) => x.user_id as string);
  let djs: Array<{ userId: string; stageName: string; payoutAccountId: string | null }> = [];

  if (userIds.length > 0) {
    const { data: profs } = await admin
      .from("dj_chapter_profiles")
      .select("user_id, stage_name, stripe_payout_account_id")
      .eq("chapter_id", chapterId)
      .in("user_id", userIds);

    const byUser = new Map(profs?.map((p) => [p.user_id as string, p]) ?? []);

    djs = userIds.map((uid) => {
      const row = byUser.get(uid);
      const sn = (row?.stage_name as string | null)?.trim();
      return {
        userId: uid,
        stageName: sn && sn.length > 0 ? sn : "DJ",
        payoutAccountId: (row?.stripe_payout_account_id as string | null) ?? null
      };
    });
  }

  return {
    offer: offer
      ? {
          id: offer.id as string,
          publicSlug: offer.public_slug as string,
          displayLabel: offer.display_label as string,
          isEnabled: offer.is_enabled as boolean,
          servicePriceMinor: Number(offer.service_price_minor),
          djCommissionMinor: Number(offer.dj_commission_minor)
        }
      : null,
    djs
  };
}

export async function getBitbPublicOrderBySessionId(sessionId: string): Promise<{
  status: string;
  displayLabel: string;
  artistName: string;
  serviceDate: string;
  customerEmail: string;
  grossMinor: number;
  djPayoutStatus: string | null;
} | null> {
  const admin = getSupabaseServiceClient();
  const { data: order, error } = await admin
    .from("bitb_orders")
    .select("status, artist_name, service_date, customer_email, gross_minor, dj_payout_status, offer_id")
    .eq("stripe_checkout_session_id", sessionId)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  let displayLabel = "Back In the Booth";
  if (order.offer_id) {
    const { data: off } = await admin
      .from("bitb_chapter_offers")
      .select("display_label")
      .eq("id", order.offer_id as string)
      .maybeSingle();
    if (off?.display_label) {
      displayLabel = off.display_label as string;
    }
  }

  return {
    status: order.status as string,
    displayLabel,
    artistName: order.artist_name as string,
    serviceDate: order.service_date as string,
    customerEmail: order.customer_email as string,
    grossMinor: Number(order.gross_minor),
    djPayoutStatus: (order.dj_payout_status as string | null) ?? null
  };
}

export async function listBitbOrdersForChapter(
  context: UserContext,
  chapterId: string
): Promise<
  Array<{
    id: string;
    customerEmail: string;
    artistName: string;
    serviceDate: string;
    grossMinor: number;
    djCommissionMinor: number;
    status: string;
    djPayoutStatus: string | null;
    createdAt: string;
  }>
> {
  const m = context.memberships.find((x) => x.chapterId === chapterId && x.status === "active");
  if (!m || !hasPermission(m.role, "bitb.chapter.manage")) {
    throw new BitbError("bitb_forbidden", "Your role cannot view BITB orders for this chapter.", 403);
  }

  const admin = getSupabaseServiceClient();
  const { data: rows, error } = await admin
    .from("bitb_orders")
    .select(
      "id, customer_email, artist_name, service_date, gross_minor, dj_commission_minor, status, dj_payout_status, created_at"
    )
    .eq("chapter_id", chapterId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    throw new BitbError("bitb_migration_required", error.message, 503);
  }

  return (rows ?? []).map((o) => ({
    id: o.id as string,
    customerEmail: o.customer_email as string,
    artistName: o.artist_name as string,
    serviceDate: o.service_date as string,
    grossMinor: Number(o.gross_minor),
    djCommissionMinor: Number(o.dj_commission_minor),
    status: o.status as string,
    djPayoutStatus: (o.dj_payout_status as string | null) ?? null,
    createdAt: o.created_at as string
  }));
}

export async function listBitbOrdersForHq(): Promise<
  Array<{
    id: string;
    chapterId: string;
    chapterName: string;
    customerEmail: string;
    artistName: string;
    serviceDate: string;
    grossMinor: number;
    djCommissionMinor: number;
    status: string;
    djPayoutStatus: string | null;
    createdAt: string;
  }>
> {
  const admin = getSupabaseServiceClient();
  const { data: orders, error } = await admin
    .from("bitb_orders")
    .select(
      "id, chapter_id, customer_email, artist_name, service_date, gross_minor, dj_commission_minor, status, dj_payout_status, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    throw new BitbError("bitb_migration_required", error.message, 503);
  }

  const chapterIds = [...new Set((orders ?? []).map((o) => o.chapter_id as string))];
  const names = new Map<string, string>();
  if (chapterIds.length > 0) {
    const { data: ch } = await admin.from("chapters").select("id, name").in("id", chapterIds);
    for (const c of ch ?? []) {
      names.set(c.id as string, c.name as string);
    }
  }

  return (orders ?? []).map((o) => ({
    id: o.id as string,
    chapterId: o.chapter_id as string,
    chapterName: names.get(o.chapter_id as string) ?? "—",
    customerEmail: o.customer_email as string,
    artistName: o.artist_name as string,
    serviceDate: o.service_date as string,
    grossMinor: Number(o.gross_minor),
    djCommissionMinor: Number(o.dj_commission_minor),
    status: o.status as string,
    djPayoutStatus: (o.dj_payout_status as string | null) ?? null,
    createdAt: o.created_at as string
  }));
}
