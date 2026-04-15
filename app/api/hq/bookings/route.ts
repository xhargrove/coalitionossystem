import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { createBooking, listBookingsForHq } from "@/lib/server/bookingOperations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const bookings = await listBookingsForHq();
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
