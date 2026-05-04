import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { findHqPermission, loadUserContext } from "@/lib/auth/context";
import { updateHqChapterPlatformFee } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { chapterId: string } | Promise<{ chapterId: string }> }
) {
  try {
    const { chapterId } = await resolveRouteParams(params);
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!findHqPermission(context, "bar.hq.view")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await request.json();
    await updateHqChapterPlatformFee(chapterId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
