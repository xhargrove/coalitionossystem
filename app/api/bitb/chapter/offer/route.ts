import { NextResponse } from "next/server";
import { jsonFromBitbError } from "@/lib/api/mapBitbError";
import { loadUserContext } from "@/lib/auth/context";
import { upsertBitbChapterOffer } from "@/lib/bitb/operations";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    await upsertBitbChapterOffer(context, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromBitbError(error);
  }
}
