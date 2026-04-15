import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listLifecyclePolicyQueue } from "@/lib/server/lifecyclePolicyOperations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const queue = await listLifecyclePolicyQueue();
    return NextResponse.json({ queue });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
