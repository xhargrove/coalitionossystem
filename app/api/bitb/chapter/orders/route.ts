import { NextResponse } from "next/server";
import { jsonFromBitbError } from "@/lib/api/mapBitbError";
import { loadUserContext } from "@/lib/auth/context";
import { listBitbOrdersForChapter } from "@/lib/bitb/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const chapterId = new URL(request.url).searchParams.get("chapterId");
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId required" }, { status: 400 });
    }
    const orders = await listBitbOrdersForChapter(context, chapterId);
    return NextResponse.json({ orders });
  } catch (error) {
    return jsonFromBitbError(error);
  }
}
