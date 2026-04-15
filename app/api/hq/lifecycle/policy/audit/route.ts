import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listLifecyclePolicyAudit } from "@/lib/server/lifecyclePolicyOperations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId") ?? undefined;
    const limitRaw = Number(url.searchParams.get("limit") ?? "200");
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 500)) : 200;
    const events = await listLifecyclePolicyAudit(chapterId, limit);
    return NextResponse.json({ events });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
