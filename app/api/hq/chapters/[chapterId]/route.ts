import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { updateChapterProfile } from "@/lib/server/chapterOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { chapterId: string } }
) {
  try {
    const body = await request.json();
    await updateChapterProfile(params.chapterId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
