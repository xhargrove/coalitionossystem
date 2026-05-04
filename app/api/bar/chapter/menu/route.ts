import { NextResponse } from "next/server";
import { jsonFromBarError } from "@/lib/api/mapBarError";
import { loadUserContext } from "@/lib/auth/context";
import { createMenuItem } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const { id } = await createMenuItem(context, body);
    return NextResponse.json({ id });
  } catch (error) {
    return jsonFromBarError(error);
  }
}
