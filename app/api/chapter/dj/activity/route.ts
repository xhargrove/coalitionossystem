import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { createDjSimulatedActivity } from "@/lib/server/djSimulatedActivityOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const row = await createDjSimulatedActivity(body);
    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
