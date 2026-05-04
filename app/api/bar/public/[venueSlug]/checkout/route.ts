import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { createPendingOrderAndCheckoutSession } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { venueSlug: string } | Promise<{ venueSlug: string }> }
) {
  try {
    const { venueSlug } = await resolveRouteParams(params);
    const body = await request.json();
    const result = await createPendingOrderAndCheckoutSession({
      venueSlug,
      lines: body.lines,
      customerName: body.customerName,
      customerPhone: body.customerPhone
    });
    return NextResponse.json({
      checkoutUrl: result.checkoutUrl,
      orderId: result.orderId
    });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
