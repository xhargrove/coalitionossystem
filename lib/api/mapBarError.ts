import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { BarError, isBarError } from "@/lib/bar/errors";

export function jsonFromBarError(error: unknown): NextResponse {
  if (isBarError(error)) {
    return error.toResponse();
  }

  if (error instanceof Error && error.message.includes("SUPABASE_SERVICE_ROLE_KEY")) {
    return NextResponse.json(
      {
        error: "Server is missing Supabase service role configuration.",
        code: "bar_service_role_required"
      },
      { status: 503 }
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
