import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listFinancialEventsForHq } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId") ?? undefined;
    const limitRaw = url.searchParams.get("limit");
    const limit = limitRaw ? Math.min(500, Math.max(1, Number(limitRaw))) : 100;
    const events = await listFinancialEventsForHq(chapterId, limit);
    return NextResponse.json({ events });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
