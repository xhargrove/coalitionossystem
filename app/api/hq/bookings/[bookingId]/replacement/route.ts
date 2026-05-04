import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { performBookingReplacement } from "@/lib/server/bookingExecutionOperations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: { bookingId: string } | Promise<{ bookingId: string }> }
) {
  try {
    const body = await request.json();
    const { bookingId } = await resolveRouteParams(context.params);
    await performBookingReplacement(bookingId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
