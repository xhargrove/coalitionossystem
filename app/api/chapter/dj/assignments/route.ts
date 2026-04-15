import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listDjAssignments } from "@/lib/server/djPortalOperations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }
    const data = await listDjAssignments(chapterId);
    return NextResponse.json(data);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
