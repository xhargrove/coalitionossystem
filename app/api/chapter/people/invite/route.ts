import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { inviteMember } from "@/lib/server/membershipOperations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await inviteMember(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
