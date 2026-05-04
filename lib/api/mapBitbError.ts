import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { BitbError, isBitbError } from "@/lib/bitb/errors";

export function jsonFromBitbError(error: unknown): NextResponse {
  if (isBitbError(error)) {
    return error.toResponse();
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

  if (error instanceof Error && error.message.includes("SUPABASE_SERVICE_ROLE_KEY")) {
    return NextResponse.json(
      {
        error: "Server is missing Supabase service role configuration.",
        code: "bitb_service_role_required"
      },
      { status: 503 }
    );
  }

  const message = error instanceof Error ? error.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 500 });
}
