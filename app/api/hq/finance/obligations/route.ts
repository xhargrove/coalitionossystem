import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { createFeeObligation, listObligationsForHq } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId") ?? undefined;
    const rows = await listObligationsForHq(chapterId);
    return NextResponse.json({ obligations: rows });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const row = await createFeeObligation(body);
    return NextResponse.json({ obligation: row }, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
