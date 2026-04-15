import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { evaluateChapterLifecyclePolicy } from "@/lib/server/lifecyclePolicyOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { chapterId: string; persist?: boolean };
    const result = await evaluateChapterLifecyclePolicy(body.chapterId, body.persist ?? true);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
