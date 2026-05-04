import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { voidObligation } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: { obligationId: string } | Promise<{ obligationId: string }> }
) {
  try {
    const { obligationId } = await resolveRouteParams(params);
    const result = await voidObligation(obligationId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
