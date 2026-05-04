import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { findHqPermission, loadUserContext } from "@/lib/auth/context";
import { listHqBarChapterRows } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!findHqPermission(context, "bar.hq.view")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const rows = await listHqBarChapterRows();
    return NextResponse.json({ rows });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
