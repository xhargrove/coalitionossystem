import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { waiveObligation } from "@/lib/server/financeOperations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { obligationId: string } }
) {
  try {
    const body = await request.json();
    const result = await waiveObligation(params.obligationId, body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
