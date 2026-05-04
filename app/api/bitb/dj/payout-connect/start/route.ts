import { NextResponse } from "next/server";
import { jsonFromBitbError } from "@/lib/api/mapBitbError";
import { findDjPortalMembership, loadUserContext } from "@/lib/auth/context";
import { createDjPayoutOnboardingLink } from "@/lib/bitb/connectDj";
import { isStripeConfigured } from "@/lib/bar/stripeClient";
import { BitbError } from "@/lib/bitb/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isStripeConfigured()) {
      throw new BitbError("bitb_stripe_not_configured", "Stripe is not configured.", 503);
    }
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const chapterId = body.chapterId as string | undefined;
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }

    const dj = findDjPortalMembership(context, chapterId);
    if (!dj) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { url } = await createDjPayoutOnboardingLink(chapterId, context.userId);
    return NextResponse.json({ url });
  } catch (error) {
    return jsonFromBitbError(error);
  }
}
