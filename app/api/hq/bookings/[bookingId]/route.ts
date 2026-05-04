import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { getBookingDetail } from "@/lib/server/bookingOperations";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: { bookingId: string } | Promise<{ bookingId: string }> }
) {
  try {
    const { bookingId } = await resolveRouteParams(context.params);
    const detail = await getBookingDetail(bookingId);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
