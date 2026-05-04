import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { waiveObligation } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { obligationId: string } | Promise<{ obligationId: string }> }
) {
  try {
    const body = await request.json();
    const { obligationId } = await resolveRouteParams(params);
    const result = await waiveObligation(obligationId, body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
