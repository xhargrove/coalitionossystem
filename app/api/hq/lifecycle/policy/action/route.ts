import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { applyLifecyclePolicyAction } from "@/lib/server/lifecyclePolicyOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await applyLifecyclePolicyAction(body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
