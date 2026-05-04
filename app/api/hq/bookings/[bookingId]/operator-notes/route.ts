import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { patchBookingOperatorNotes } from "@/lib/server/bookingExecutionOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: { bookingId: string } | Promise<{ bookingId: string }> }
) {
  try {
    const body = await request.json();
    const { bookingId } = await resolveRouteParams(context.params);
    await patchBookingOperatorNotes(bookingId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
