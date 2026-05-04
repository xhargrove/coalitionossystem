import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { assignChapterHead } from "@/lib/server/chapterOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { chapterId: string } | Promise<{ chapterId: string }> }
) {
  try {
    const body = (await request.json()) as { membershipId: string };
    const { chapterId } = await resolveRouteParams(params);
    await assignChapterHead(chapterId, body.membershipId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
