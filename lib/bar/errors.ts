import { NextResponse } from "next/server";

export type BarErrorCode =
  | "bar_stripe_not_configured"
  | "bar_stripe_not_connected"
  | "bar_charges_disabled"
  | "bar_venue_closed"
  | "bar_venue_not_found"
  | "bar_item_unavailable"
  | "bar_invalid_cart"
  | "bar_invalid_status_transition"
  | "bar_forbidden"
  | "bar_service_role_required"
  | "bar_migration_required"
  | "bar_webhook_invalid_signature";

export class BarError extends Error {
  readonly name = "BarError";

  constructor(
    public readonly code: BarErrorCode,
    message: string,
    public readonly statusCode = 400
  ) {
    super(message);
  }

  toResponse(): NextResponse {
    return NextResponse.json({ error: this.message, code: this.code }, { status: this.statusCode });
  }
}

export function isBarError(value: unknown): value is BarError {
  return value instanceof BarError;
}
