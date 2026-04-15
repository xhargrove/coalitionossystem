import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { djRespondToAssignment } from "@/lib/server/djPortalOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await djRespondToAssignment(body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
