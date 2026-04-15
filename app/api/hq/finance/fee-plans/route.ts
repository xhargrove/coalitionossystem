import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { createFeePlan } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const row = await createFeePlan(body);
    return NextResponse.json({ feePlan: row }, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
