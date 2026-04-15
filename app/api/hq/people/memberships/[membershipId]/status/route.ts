import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { updateMembershipStatus } from "@/lib/server/membershipOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { membershipId: string } }
) {
  try {
    const body = await request.json();
    await updateMembershipStatus(params.membershipId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
