import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { getOrderPublicStatusBySessionId } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("session_id")?.trim();
    if (!sessionId) {
      return NextResponse.json({ error: "session_id required" }, { status: 400 });
    }

    const row = await getOrderPublicStatusBySessionId(sessionId);
    if (!row) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({
      status: row.status,
      pickupCode: row.pickupCode,
      displayName: row.displayName
    });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
