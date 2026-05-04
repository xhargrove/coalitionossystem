import { NextResponse } from "next/server";

export type BitbErrorCode =
  | "bitb_offer_not_found"
  | "bitb_offer_disabled"
  | "bitb_charges_disabled"
  | "bitb_invalid_input"
  | "bitb_forbidden"
  | "bitb_migration_required"
  | "bitb_stripe_not_configured"
  | "bitb_dj_not_in_chapter"
  | "bitb_stripe_not_configured";

export class BitbError extends Error {
  readonly name = "BitbError";

  constructor(
    public readonly code: BitbErrorCode,
    message: string,
    public readonly statusCode = 400
  ) {
    super(message);
  }

  toResponse(): NextResponse {
    return NextResponse.json({ error: this.message, code: this.code }, { status: this.statusCode });
  }
}

export function isBitbError(value: unknown): value is BitbError {
  return value instanceof BitbError;
}
