import { NextResponse } from "next/server";
import { jsonFromChapterError } from "@/lib/api/mapChapterError";
import { createChapter, listChaptersForHq } from "@/lib/server/chapterOperations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const chapters = await listChaptersForHq();
    return NextResponse.json({ chapters });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const chapter = await createChapter(body);
    return NextResponse.json({ chapter }, { status: 201 });
  } catch (error) {
    return jsonFromChapterError(error);
  }
}
