import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import { BarError } from "@/lib/bar/errors";
import { getStripe } from "@/lib/bar/stripeClient";
import type Stripe from "stripe";

/** Returns true if this was a BITB session (caller should skip bar handling). */
export async function handleBitbCheckoutSessionCompleted(
  session: Stripe.Checkout.Session
): Promise<boolean> {
  if (session.metadata?.coalition_product !== "bitb") {
    return false;
  }

  const orderId = session.metadata?.bitb_order_id ?? session.client_reference_id;
  if (!orderId) {
    return true;
  }

  const admin = getSupabaseServiceClient();
  const stripe = getStripe();

  const pi = session.payment_intent;
  const paymentIntentId = typeof pi === "string" ? pi : pi?.id ?? null;

  const { data: order, error: oErr } = await admin
    .from("bitb_orders")
    .select(
      "id, chapter_id, status, dj_user_id, dj_commission_minor, stripe_account_id_snapshot"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (oErr) {
    throw new BarError("bar_migration_required", oErr.message, 503);
  }
  if (!order) {
    return true;
  }

  if (order.status !== "pending_payment") {
    return true;
  }

  await admin
    .from("bitb_orders")
    .update({
      status: "paid",
      stripe_payment_intent_id: paymentIntentId,
      updated_at: new Date().toISOString()
    })
    .eq("id", orderId);

  const djUserId = order.dj_user_id as string;
  const chapterId = order.chapter_id as string;
  const djCommissionMinor = Number(order.dj_commission_minor);
  const chapterAcct = order.stripe_account_id_snapshot as string;

  const { data: prof } = await admin
    .from("dj_chapter_profiles")
    .select("stripe_payout_account_id")
    .eq("chapter_id", chapterId)
    .eq("user_id", djUserId)
    .maybeSingle();

  const djAcct = prof?.stripe_payout_account_id as string | null;

  if (!djAcct) {
    await admin
      .from("bitb_orders")
      .update({
        dj_payout_status: "skipped_no_payout_account",
        updated_at: new Date().toISOString()
      })
      .eq("id", orderId);
    return true;
  }

  try {
    const transfer = await stripe.transfers.create(
      {
        amount: djCommissionMinor,
        currency: "usd",
        destination: djAcct,
        metadata: {
          bitb_order_id: orderId,
          coalition_product: "bitb"
        }
      },
      { stripeAccount: chapterAcct }
    );

    await admin
      .from("bitb_orders")
      .update({
        stripe_transfer_id: transfer.id,
        dj_payout_status: "complete",
        updated_at: new Date().toISOString()
      })
      .eq("id", orderId);
  } catch {
    await admin
      .from("bitb_orders")
      .update({
        dj_payout_status: "transfer_failed",
        updated_at: new Date().toISOString()
      })
      .eq("id", orderId);
  }

  return true;
}

export async function handleBitbPaymentIntentFailed(pi: Stripe.PaymentIntent): Promise<boolean> {
  if (pi.metadata?.coalition_product !== "bitb") {
    return false;
  }
  const orderId = pi.metadata?.bitb_order_id;
  if (!orderId) {
    return false;
  }

  const admin = getSupabaseServiceClient();
  await admin
    .from("bitb_orders")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "pending_payment");

  return true;
}

export async function handleBitbChargeRefunded(charge: Stripe.Charge): Promise<boolean> {
  const piId = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
  if (!piId) {
    return false;
  }

  const admin = getSupabaseServiceClient();
  const { data: order } = await admin
    .from("bitb_orders")
    .select("id")
    .eq("stripe_payment_intent_id", piId)
    .maybeSingle();

  if (!order) {
    return false;
  }

  await admin
    .from("bitb_orders")
    .update({ status: "refunded", updated_at: new Date().toISOString() })
    .eq("id", order.id as string);

  return true;
}
