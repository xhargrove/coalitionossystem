import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { loadUserContext } from "@/lib/auth/context";
import { archiveMenuItem, updateMenuItem } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { itemId: string } | Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await resolveRouteParams(params);
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    await updateMenuItem(context, itemId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromBarError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { itemId: string } | Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await resolveRouteParams(params);
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId query required" }, { status: 400 });
    }
    await archiveMenuItem(context, chapterId, itemId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
