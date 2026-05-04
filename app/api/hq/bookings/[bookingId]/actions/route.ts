import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import {
  hqApproveBooking,
  hqCancelBooking,
  hqCompleteBooking,
  hqConfirmBooking,
  hqMoveToUnderReview,
  hqRejectBooking,
  setBookingPayoutStatus,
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
      case "under_review":
        return NextResponse.json({ booking: await hqMoveToUnderReview(bookingId, body.payload) });
      case "approve":
        return NextResponse.json({ booking: await hqApproveBooking(bookingId, body.payload) });
      case "reject":
        return NextResponse.json({ booking: await hqRejectBooking(bookingId, body.payload) });
      case "confirm":
        return NextResponse.json({ booking: await hqConfirmBooking(bookingId, body.payload) });
      case "complete":
        return NextResponse.json({ booking: await hqCompleteBooking(bookingId, body.payload) });
      case "hq_cancel":
        return NextResponse.json({ booking: await hqCancelBooking(bookingId, body.payload) });
      case "payout":
        return NextResponse.json({ booking: await setBookingPayoutStatus(bookingId, body.payload) });
      default:
        return NextResponse.json({ error: "Unknown action", code: "unknown_action" }, { status: 400 });
    }
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
