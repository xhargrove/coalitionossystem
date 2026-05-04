import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { updateMembershipProfile } from "@/lib/server/membershipOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { membershipId: string } | Promise<{ membershipId: string }> }
) {
  try {
    const body = await request.json();
    const { membershipId } = await resolveRouteParams(params);
    await updateMembershipProfile(membershipId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
