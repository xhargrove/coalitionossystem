import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { loadUserContext } from "@/lib/auth/context";
import { upsertBarVenue } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    await upsertBarVenue(context, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
