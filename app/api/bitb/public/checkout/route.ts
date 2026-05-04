import { NextResponse } from "next/server";
import { jsonFromBitbError } from "@/lib/api/mapBitbError";
import { createBitbCheckoutSession } from "@/lib/bitb/operations";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await createBitbCheckoutSession(body);
    return NextResponse.json(result);
  } catch (error) {
    return jsonFromBitbError(error);
  }
}
