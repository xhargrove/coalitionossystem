import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import {
  assignBookingParticipant,
  cancelBookingAsChapter,
  removeBookingParticipant,
  submitBooking,
  updateBookingDraft
} from "@/lib/server/bookingOperations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: { bookingId: string } | Promise<{ bookingId: string }> }
) {
  try {
    const { bookingId } = await resolveRouteParams(context.params);
    const body = await request.json();
    const action = body?.action as string;

    switch (action) {
      case "update_draft":
        return NextResponse.json({ booking: await updateBookingDraft(bookingId, body.payload) });
      case "submit":
        return NextResponse.json({ booking: await submitBooking(bookingId, body.payload) });
      case "cancel_early":
        return NextResponse.json({ booking: await cancelBookingAsChapter(bookingId, body.payload) });
      case "assign_participant":
        return NextResponse.json(await assignBookingParticipant(bookingId, body.payload));
      case "remove_participant":
        return NextResponse.json(
          await removeBookingParticipant(bookingId, body.payload.participantId as string)
        );
      default:
        return NextResponse.json({ error: "Unknown action", code: "unknown_action" }, { status: 400 });
    }
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
