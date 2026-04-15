import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import {
  clearLifecycleOverride,
  createLifecycleOverride
} from "@/lib/server/lifecyclePolicyOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await createLifecycleOverride(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const result = await clearLifecycleOverride(body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
