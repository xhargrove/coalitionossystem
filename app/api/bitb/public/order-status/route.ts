import { NextResponse } from "next/server";
import { jsonFromBitbError } from "@/lib/api/mapBitbError";
import { getBitbPublicOrderBySessionId } from "@/lib/bitb/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("session_id")?.trim();
    if (!sessionId) {
      return NextResponse.json({ error: "session_id required" }, { status: 400 });
    }
    const row = await getBitbPublicOrderBySessionId(sessionId);
    if (!row) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json(row);
  } catch (error) {
    return jsonFromBitbError(error);
  }
}
