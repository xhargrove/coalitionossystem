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

  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (error instanceof ZodError) {
    const first = error.errors[0];
    const hint = first
      ? `${first.path.length ? `${first.path.join(".")}: ` : ""}${first.message}`
      : "Validation failed";
    return NextResponse.json(
      { error: hint, details: error.flatten() },
      { status: 400 }
    );
  }

  const message = error instanceof Error ? error.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 500 });
}
