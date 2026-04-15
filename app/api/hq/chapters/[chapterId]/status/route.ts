import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import type { ChapterStatus } from "@/lib/domain/status";
import { updateChapterStatus } from "@/lib/server/chapterOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { chapterId: string } }
) {
  try {
    const body = (await request.json()) as { status: ChapterStatus };
    await updateChapterStatus(params.chapterId, body.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
