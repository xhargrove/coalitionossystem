import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { voidObligation } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: { obligationId: string } }
) {
  try {
    const result = await voidObligation(params.obligationId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
