import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { loadUserContext } from "@/lib/auth/context";
import { setBarOrderStatus } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { orderId: string } | Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await resolveRouteParams(params);
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    await setBarOrderStatus(context, { ...body, orderId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
