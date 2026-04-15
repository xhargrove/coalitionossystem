import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { listMembershipsHqDirectory } from "@/lib/server/membershipOperations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const memberships = await listMembershipsHqDirectory();
    return NextResponse.json({ memberships });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
