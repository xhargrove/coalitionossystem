import type Stripe from "stripe";
import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import { BarError } from "@/lib/bar/errors";
import { getBarAppBaseUrl } from "@/lib/bar/publicUrl";
import { getStripe } from "@/lib/bar/stripeClient";

function mapRequirements(acct: Stripe.Account): Record<string, unknown> {
  const req = acct.requirements;
  if (!req) {
    return {};
  }
  return {
    currently_due: req.currently_due ?? [],
    past_due: req.past_due ?? [],
    eventually_due: req.eventually_due ?? [],
    disabled_reason: req.disabled_reason ?? null
  };
}

export async function syncStripeAccountRecord(acct: Stripe.Account): Promise<void> {
  const admin = getSupabaseServiceClient();
  const { data: row, error: findErr } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("id")
    .eq("stripe_account_id", acct.id)
    .maybeSingle();

  if (findErr) {
    throw new BarError("bar_migration_required", findErr.message, 503);
  }
  if (!row) {
    return;
  }

  const { error } = await admin
    .from("bar_chapter_stripe_accounts")
    .update({
      charges_enabled: acct.charges_enabled ?? false,
      payouts_enabled: acct.payouts_enabled ?? false,
      details_submitted: acct.details_submitted ?? false,
      requirements: mapRequirements(acct),
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq("stripe_account_id", acct.id);

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
}

export async function ensureExpressAccountAndAccountLink(
  chapterId: string
): Promise<{ url: string }> {
  const stripe = getStripe();
  const admin = getSupabaseServiceClient();
  const base = getBarAppBaseUrl();

  const { data: existing, error: selErr } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("id, stripe_account_id")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (selErr) {
    throw new BarError("bar_migration_required", selErr.message, 503);
  }

  let stripeAccountId = existing?.stripe_account_id ?? null;

  if (!stripeAccountId) {
    const acct = await stripe.accounts.create({
      type: "express",
      country: "US",
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true }
      },
      metadata: { coalition_chapter_id: chapterId }
    });
    stripeAccountId = acct.id;

    const { error: insErr } = await admin.from("bar_chapter_stripe_accounts").insert({
      chapter_id: chapterId,
      stripe_account_id: stripeAccountId,
      charges_enabled: acct.charges_enabled ?? false,
      payouts_enabled: acct.payouts_enabled ?? false,
      details_submitted: acct.details_submitted ?? false,
      requirements: mapRequirements(acct),
      connected_at: new Date().toISOString(),
      last_synced_at: new Date().toISOString()
    });

    if (insErr) {
      throw new BarError("bar_migration_required", insErr.message, 503);
    }
  }

  const refreshUrl = `${base}/chapter/bar/connect?chapterId=${encodeURIComponent(chapterId)}`;
  const returnUrl = `${base}/chapter/bar/connect/return?chapterId=${encodeURIComponent(chapterId)}`;

  const link = await stripe.accountLinks.create({
    account: stripeAccountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: "account_onboarding"
  });

  return { url: link.url };
}

export async function createExpressDashboardLink(chapterId: string): Promise<{ url: string }> {
  const stripe = getStripe();
  const admin = getSupabaseServiceClient();

  const { data: row, error } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("stripe_account_id, charges_enabled")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
  if (!row?.stripe_account_id) {
    throw new BarError("bar_stripe_not_connected", "Connect Stripe before opening the dashboard.", 400);
  }
  if (!row.charges_enabled) {
    throw new BarError("bar_charges_disabled", "Finish Stripe onboarding before opening the dashboard.", 400);
  }

  const login = await stripe.accounts.createLoginLink(row.stripe_account_id);
  return { url: login.url };
}

export async function refreshAccountFromStripe(chapterId: string): Promise<void> {
  const stripe = getStripe();
  const admin = getSupabaseServiceClient();

  const { data: row, error } = await admin
    .from("bar_chapter_stripe_accounts")
    .select("stripe_account_id")
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (error) {
    throw new BarError("bar_migration_required", error.message, 503);
  }
  if (!row?.stripe_account_id) {
    return;
  }

  const acct = await stripe.accounts.retrieve(row.stripe_account_id);
  await syncStripeAccountRecord(acct);
}
