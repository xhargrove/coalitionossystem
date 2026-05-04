import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { loadUserContext } from "@/lib/auth/context";
import { listOrdersForChapter } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL(request.url);
    const chapterId = url.searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }
    const orders = await listOrdersForChapter(context, chapterId);
    return NextResponse.json({ orders });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
