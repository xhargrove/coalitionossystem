import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { getBookingDetail } from "@/lib/server/bookingOperations";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: { bookingId: string } }
) {
  try {
    const { bookingId } = context.params;
    const detail = await getBookingDetail(bookingId);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
