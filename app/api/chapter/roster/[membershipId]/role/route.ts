import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import type { Role } from "@/lib/domain/roles";
import { updateLocalRosterRole } from "@/lib/server/chapterOperations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { membershipId: string } | Promise<{ membershipId: string }> }
) {
  try {
    const body = (await request.json()) as { role: Role };
    const { membershipId } = await resolveRouteParams(params);
    await updateLocalRosterRole(membershipId, body.role);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
