import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { handleStripePlatformEvent, verifyStripePlatformSignature } from "@/lib/bar/webhooks";
import { isStripeConfigured } from "@/lib/bar/stripeClient";
import { BarError } from "@/lib/bar/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isStripeConfigured()) {
      throw new BarError("bar_stripe_not_configured", "Stripe is not configured.", 503);
    }
    const raw = await request.text();
    const signature = request.headers.get("stripe-signature");
    const event = verifyStripePlatformSignature(raw, signature);
    await handleStripePlatformEvent(event);
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof Error && error.message === "STRIPE_SECRET_KEY is not configured") {
      return jsonFromBarError(
        new BarError("bar_stripe_not_configured", "Stripe is not configured on this server.", 503)
      );
    }
    return jsonFromBarError(error);
  }
}
