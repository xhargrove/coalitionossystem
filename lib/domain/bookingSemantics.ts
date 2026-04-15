/**
 * Canonical booking + payout semantics for Coalition OS booking revenue operations.
 * Separate from chapter fee finance (fee_plans / fee_obligations).
 */

export const BOOKING_STATUS = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  UNDER_REVIEW: "under_review",
  APPROVED: "approved",
  CONFIRMED: "confirmed",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  REJECTED: "rejected"
} as const;

export type BookingStatus = (typeof BOOKING_STATUS)[keyof typeof BOOKING_STATUS];

export const BOOKING_PAYOUT_STATUS = {
  NONE: "none",
  PENDING: "pending",
  APPROVED: "approved",
  HELD: "held",
  PAID: "paid",
  CANCELLED: "cancelled"
} as const;

export type BookingPayoutStatus =
  (typeof BOOKING_PAYOUT_STATUS)[keyof typeof BOOKING_PAYOUT_STATUS];

export const COMMISSION_LINE_TYPE = {
  HQ: "hq",
  CHAPTER: "chapter",
  PARTICIPANT: "participant"
} as const;

export type CommissionLineType =
  (typeof COMMISSION_LINE_TYPE)[keyof typeof COMMISSION_LINE_TYPE];

export const COMMISSION_BASIS = {
  GROSS: "gross"
} as const;

export type CommissionBasis = (typeof COMMISSION_BASIS)[keyof typeof COMMISSION_BASIS];

export const PARTICIPANT_ROLE = {
  TALENT: "talent",
  STAFF: "staff",
  OTHER: "other"
} as const;

export type ParticipantRole = (typeof PARTICIPANT_ROLE)[keyof typeof PARTICIPANT_ROLE];
