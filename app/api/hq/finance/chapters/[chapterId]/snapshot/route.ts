import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { getChapterFinanceSnapshot } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { chapterId: string } }
) {
  try {
    const snapshot = await getChapterFinanceSnapshot(params.chapterId);
    return NextResponse.json(snapshot);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
