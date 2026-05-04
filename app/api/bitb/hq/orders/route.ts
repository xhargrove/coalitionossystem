import { NextResponse } from "next/server";
import { jsonFromBitbError } from "@/lib/api/mapBitbError";
import { findHqPermission, loadUserContext } from "@/lib/auth/context";
import { listBitbOrdersForHq } from "@/lib/bitb/operations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await loadUserContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!findHqPermission(context, "bitb.hq.view")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const orders = await listBitbOrdersForHq();
    return NextResponse.json({ orders });
  } catch (error) {
    return jsonFromBitbError(error);
  }
}
