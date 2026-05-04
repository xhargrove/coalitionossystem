import type Stripe from "stripe";
import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import { getStripe } from "@/lib/bar/stripeClient";
import { BitbError } from "@/lib/bitb/errors";
import { getBitbAppBaseUrl } from "@/lib/bitb/publicUrl";

/**
 * Creates or resumes Stripe Express onboarding so the DJ can receive Connect transfers
 * from the chapter account for Back In the Booth commissions.
 */
export async function createDjPayoutOnboardingLink(
  chapterId: string,
  userId: string
): Promise<{ url: string }> {
  const stripe = getStripe();
  const admin = getSupabaseServiceClient();
  const base = getBitbAppBaseUrl();

  const { data: profile, error: pErr } = await admin
    .from("dj_chapter_profiles")
    .select("id, stripe_payout_account_id")
    .eq("chapter_id", chapterId)
    .eq("user_id", userId)
    .maybeSingle();

  if (pErr) {
    throw new BitbError("bitb_migration_required", pErr.message, 503);
  }
  if (!profile) {
    throw new BitbError(
      "bitb_forbidden",
      "Complete your DJ profile for this chapter before connecting payouts.",
      400
    );
  }

  let acctId = profile.stripe_payout_account_id as string | null;

  if (!acctId) {
    const acct = await stripe.accounts.create({
      type: "express",
      country: "US",
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true }
      },
      metadata: {
        coalition_dj_payout: "1",
        coalition_user_id: userId,
        coalition_chapter_id: chapterId
      }
    });
    acctId = acct.id;

    const { error: uErr } = await admin
      .from("dj_chapter_profiles")
      .update({ stripe_payout_account_id: acctId })
      .eq("chapter_id", chapterId)
      .eq("user_id", userId);

    if (uErr) {
      throw new BitbError("bitb_migration_required", uErr.message, 503);
    }
  }

  const refreshUrl = `${base}/chapter/dj/bitb-payout?chapterId=${encodeURIComponent(chapterId)}`;
  const returnUrl = `${base}/chapter/dj/bitb-payout/return?chapterId=${encodeURIComponent(chapterId)}`;

  const link = await stripe.accountLinks.create({
    account: acctId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: "account_onboarding"
  });

  return { url: link.url };
}

export async function refreshDjPayoutAccountFromStripe(chapterId: string, userId: string): Promise<void> {
  const stripe = getStripe();
  const admin = getSupabaseServiceClient();

  const { data: profile, error } = await admin
    .from("dj_chapter_profiles")
    .select("stripe_payout_account_id")
    .eq("chapter_id", chapterId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new BitbError("bitb_migration_required", error.message, 503);
  }

  const acctId = profile?.stripe_payout_account_id as string | undefined;
  if (!acctId) {
    return;
  }

  const acct = await stripe.accounts.retrieve(acctId);

  await admin
    .from("dj_chapter_profiles")
    .update({
      stripe_payout_onboarding_completed_at: acct.details_submitted ? new Date().toISOString() : null
    })
    .eq("chapter_id", chapterId)
    .eq("user_id", userId);
}

export async function syncDjPayoutAccountFromPlatformWebhook(acct: Stripe.Account): Promise<void> {
  if (acct.metadata?.coalition_dj_payout !== "1") {
    return;
  }

  const userId = acct.metadata?.coalition_user_id as string | undefined;
  const chapterId = acct.metadata?.coalition_chapter_id as string | undefined;
  if (!userId || !chapterId) {
    return;
  }

  const admin = getSupabaseServiceClient();
  await admin
    .from("dj_chapter_profiles")
    .update({
      stripe_payout_account_id: acct.id,
      stripe_payout_onboarding_completed_at: acct.details_submitted ? new Date().toISOString() : null
    })
    .eq("user_id", userId)
    .eq("chapter_id", chapterId);
}
