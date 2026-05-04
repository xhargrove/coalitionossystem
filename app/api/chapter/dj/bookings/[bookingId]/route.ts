import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { getDjBookingDetail } from "@/lib/server/djPortalOperations";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { bookingId: string } | Promise<{ bookingId: string }> }
) {
  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }
    const { bookingId } = await resolveRouteParams(context.params);
    const detail = await getDjBookingDetail(bookingId, chapterId);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
