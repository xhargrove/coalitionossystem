import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { loadUserContext } from "@/lib/auth/context";
import { createExpressDashboardLink } from "@/lib/bar/connect";
import { isStripeConfigured } from "@/lib/bar/stripeClient";
import { BarError } from "@/lib/bar/errors";
import { hasPermission } from "@/lib/domain/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isStripeConfigured()) {
      throw new BarError("bar_stripe_not_configured", "Stripe is not configured on this server.", 503);
    }
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const chapterId = body.chapterId as string;
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }

    const m = context.memberships.find(
      (x) => x.chapterId === chapterId && x.status === "active"
    );
    if (!m || !hasPermission(m.role, "bar.stripe.connect")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { url } = await createExpressDashboardLink(chapterId);
    return NextResponse.json({ url });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
