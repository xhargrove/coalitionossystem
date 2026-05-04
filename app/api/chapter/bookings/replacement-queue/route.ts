import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listDeclinedAssignmentsNeedingReplacement } from "@/lib/server/bookingExecutionOperations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const chapterId = new URL(request.url).searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }
    const result = await listDeclinedAssignmentsNeedingReplacement(chapterId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
