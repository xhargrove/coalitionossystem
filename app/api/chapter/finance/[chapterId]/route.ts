import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { getChapterFinanceSnapshot } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { chapterId: string } | Promise<{ chapterId: string }> }
) {
  try {
    const { chapterId } = await resolveRouteParams(params);
    const snapshot = await getChapterFinanceSnapshot(chapterId);
    return NextResponse.json(snapshot);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
