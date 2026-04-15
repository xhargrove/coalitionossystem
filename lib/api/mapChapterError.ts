import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { isChapterOperationError } from "@/lib/server/chapterErrors";

export function jsonFromChapterError(error: unknown): NextResponse {
  if (isChapterOperationError(error)) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", details: error.flatten() },
      { status: 400 }
    );
  }

  const message = error instanceof Error ? error.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 500 });
}
