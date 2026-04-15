import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { assignChapterHead } from "@/lib/server/chapterOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { chapterId: string } }
) {
  try {
    const body = (await request.json()) as { membershipId: string };
    await assignChapterHead(params.chapterId, body.membershipId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
