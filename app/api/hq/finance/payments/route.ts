import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { recordPayment } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await recordPayment(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
