import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listChapterFinanceStandingSnapshots } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshots = await listChapterFinanceStandingSnapshots();
    return NextResponse.json({ snapshots });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
