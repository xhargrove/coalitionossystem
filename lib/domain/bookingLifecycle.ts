import {
  BOOKING_PAYOUT_STATUS,
  BOOKING_STATUS,
  type BookingPayoutStatus,
  type BookingStatus
} from "@/lib/domain/bookingSemantics";

const bookingTransitions: Record<BookingStatus, ReadonlySet<BookingStatus>> = {
  [BOOKING_STATUS.DRAFT]: new Set([
    BOOKING_STATUS.SUBMITTED,
    BOOKING_STATUS.CANCELLED
  ]),
  [BOOKING_STATUS.SUBMITTED]: new Set([
    BOOKING_STATUS.UNDER_REVIEW,
    BOOKING_STATUS.APPROVED,
    BOOKING_STATUS.REJECTED,
    BOOKING_STATUS.CANCELLED
  ]),
  [BOOKING_STATUS.UNDER_REVIEW]: new Set([
    BOOKING_STATUS.APPROVED,
    BOOKING_STATUS.REJECTED,
    BOOKING_STATUS.CANCELLED
  ]),
  [BOOKING_STATUS.APPROVED]: new Set([
    BOOKING_STATUS.CONFIRMED,
    BOOKING_STATUS.CANCELLED
  ]),
  [BOOKING_STATUS.CONFIRMED]: new Set([BOOKING_STATUS.COMPLETED]),
  [BOOKING_STATUS.COMPLETED]: new Set([]),
  [BOOKING_STATUS.CANCELLED]: new Set([]),
  [BOOKING_STATUS.REJECTED]: new Set([])
};

export function canTransitionBookingStatus(from: BookingStatus, to: BookingStatus): boolean {
  if (from === to) return true;
  return bookingTransitions[from]?.has(to) ?? false;
}

const payoutTransitions: Record<BookingPayoutStatus, ReadonlySet<BookingPayoutStatus>> = {
  [BOOKING_PAYOUT_STATUS.NONE]: new Set([
    BOOKING_PAYOUT_STATUS.PENDING,
    BOOKING_PAYOUT_STATUS.CANCELLED
  ]),
  [BOOKING_PAYOUT_STATUS.PENDING]: new Set([
    BOOKING_PAYOUT_STATUS.APPROVED,
    BOOKING_PAYOUT_STATUS.PAID,
    BOOKING_PAYOUT_STATUS.HELD,
    BOOKING_PAYOUT_STATUS.CANCELLED
  ]),
  [BOOKING_PAYOUT_STATUS.APPROVED]: new Set([
    BOOKING_PAYOUT_STATUS.PAID,
    BOOKING_PAYOUT_STATUS.HELD,
    BOOKING_PAYOUT_STATUS.CANCELLED
  ]),
  [BOOKING_PAYOUT_STATUS.HELD]: new Set([
    BOOKING_PAYOUT_STATUS.PENDING,
    BOOKING_PAYOUT_STATUS.APPROVED,
    BOOKING_PAYOUT_STATUS.CANCELLED
  ]),
  [BOOKING_PAYOUT_STATUS.PAID]: new Set([]),
  [BOOKING_PAYOUT_STATUS.CANCELLED]: new Set([])
};

export function canTransitionPayoutStatus(
  from: BookingPayoutStatus,
  to: BookingPayoutStatus
): boolean {
  if (from === to) return true;
  return payoutTransitions[from]?.has(to) ?? false;
}

export function canEditBookingFinancialFields(status: BookingStatus): boolean {
  return status === BOOKING_STATUS.DRAFT;
}

export function canAssignParticipants(status: BookingStatus): boolean {
  return (
    status === BOOKING_STATUS.DRAFT ||
    status === BOOKING_STATUS.SUBMITTED ||
    status === BOOKING_STATUS.UNDER_REVIEW
  );
}

export function isTerminalBookingStatus(status: BookingStatus): boolean {
  return (
    status === BOOKING_STATUS.COMPLETED ||
    status === BOOKING_STATUS.CANCELLED ||
    status === BOOKING_STATUS.REJECTED
  );
}
