import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import { assertOrderTransitionAllowed, type BarOrderStatus } from "@/lib/bar/domain";
import { syncStripeAccountRecord } from "@/lib/bar/connect";
import { BarError } from "@/lib/bar/errors";
import { getStripe } from "@/lib/bar/stripeClient";
import {
  handleBitbChargeRefunded,
  handleBitbCheckoutSessionCompleted,
  handleBitbPaymentIntentFailed
} from "@/lib/bitb/webhookHandlers";
import { syncDjPayoutAccountFromPlatformWebhook } from "@/lib/bitb/connectDj";
import type Stripe from "stripe";

async function insertDedupe(stripeEventId: string): Promise<boolean> {
  const admin = getSupabaseServiceClient();
  const { error } = await admin.from("bar_stripe_webhook_events").insert({
    stripe_event_id: stripeEventId
  });
  if (!error) {
    return true;
  }
  // Unique violation → duplicate
  if (error.code === "23505") {
    return false;
  }
  throw new BarError("bar_migration_required", error.message, 503);
}

async function appendOrderEvent(orderId: string, eventType: string, payload: Record<string, unknown>) {
  const admin = getSupabaseServiceClient();
  await admin.from("bar_order_events").insert({
    order_id: orderId,
    event_type: eventType,
    actor_user_id: null,
    payload
  });
}

export async function handleStripePlatformEvent(event: Stripe.Event): Promise<void> {
  const ok = await insertDedupe(event.id);
  if (!ok) {
    return;
  }

  if (event.type === "account.updated") {
    const acct = event.data.object as Stripe.Account;
    await syncStripeAccountRecord(acct);
    await syncDjPayoutAccountFromPlatformWebhook(acct);
  }
}

export async function handleStripeConnectEvent(event: Stripe.Event): Promise<void> {
  const ok = await insertDedupe(event.id);
  if (!ok) {
    return;
  }

  const admin = getSupabaseServiceClient();

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const bitb = await handleBitbCheckoutSessionCompleted(session);
    if (bitb) {
      return;
    }

    const orderId = session.metadata?.bar_order_id ?? session.client_reference_id;
    if (!orderId) {
      return;
    }

    const pi = session.payment_intent;
    const paymentIntentId = typeof pi === "string" ? pi : pi?.id ?? null;

    const { data: order } = await admin
      .from("bar_orders")
      .select("id, status")
      .eq("id", orderId)
      .maybeSingle();

    if (!order) {
      return;
    }

    const from = order.status as BarOrderStatus;
    try {
      assertOrderTransitionAllowed(from, "paid");
    } catch {
      return;
    }

    const { error } = await admin
      .from("bar_orders")
      .update({
        status: "paid",
        stripe_payment_intent_id: paymentIntentId,
        updated_at: new Date().toISOString()
      })
      .eq("id", orderId);

    if (error) {
      throw new BarError("bar_migration_required", error.message, 503);
    }

    await appendOrderEvent(orderId, "checkout.session.completed", {
      stripe_event_id: event.id,
      session_id: session.id,
      payment_intent_id: paymentIntentId
    });
    return;
  }

  if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    const bitbPi = await handleBitbPaymentIntentFailed(pi);
    if (bitbPi) {
      return;
    }

    const orderId = pi.metadata?.bar_order_id;
    if (!orderId) {
      return;
    }

    const { data: order } = await admin
      .from("bar_orders")
      .select("id, status")
      .eq("id", orderId)
      .maybeSingle();

    if (!order) {
      return;
    }

    const from = order.status as BarOrderStatus;
    try {
      assertOrderTransitionAllowed(from, "cancelled");
    } catch {
      return;
    }

    await admin
      .from("bar_orders")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", orderId);

    await appendOrderEvent(orderId, "payment_intent.payment_failed", {
      stripe_event_id: event.id
    });
    return;
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const bitbRefund = await handleBitbChargeRefunded(charge);
    if (bitbRefund) {
      return;
    }

    const piId = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
    if (!piId) {
      return;
    }

    const { data: order } = await admin
      .from("bar_orders")
      .select("id, status")
      .eq("stripe_payment_intent_id", piId)
      .maybeSingle();

    if (!order) {
      return;
    }

    const from = order.status as BarOrderStatus;
    try {
      assertOrderTransitionAllowed(from, "refunded");
    } catch {
      return;
    }

    await admin
      .from("bar_orders")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .eq("id", order.id);

    await appendOrderEvent(order.id as string, "charge.refunded", {
      stripe_event_id: event.id,
      charge_id: charge.id
    });
  }
}

export function verifyStripePlatformSignature(
  rawBody: Buffer | string,
  signature: string | null
): Stripe.Event {
  const secret = process.env.STRIPE_PLATFORM_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new BarError("bar_stripe_not_configured", "Platform webhook secret not configured.", 503);
  }
  if (!signature) {
    throw new BarError("bar_webhook_invalid_signature", "Missing Stripe-Signature header.", 400);
  }
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}

export function verifyStripeConnectSignature(
  rawBody: Buffer | string,
  signature: string | null
): Stripe.Event {
  const secret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new BarError("bar_stripe_not_configured", "Connect webhook secret not configured.", 503);
  }
  if (!signature) {
    throw new BarError("bar_webhook_invalid_signature", "Missing Stripe-Signature header.", 400);
  }
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}
