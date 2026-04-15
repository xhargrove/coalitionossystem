import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { createBooking, listBookingsForChapter } from "@/lib/server/bookingOperations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }
    const bookings = await listBookingsForChapter(chapterId);
    return NextResponse.json({ bookings });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const booking = await createBooking(body);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
