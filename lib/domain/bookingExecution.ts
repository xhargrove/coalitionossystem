import {
  BOOKING_STATUS,
  type BookingStatus
} from "@/lib/domain/bookingSemantics";

/** Booking states where a declined talent row may be replaced (operational continuity). */
export function canReassignDeclinedParticipant(bookingStatus: BookingStatus): boolean {
  return (
    bookingStatus === BOOKING_STATUS.SUBMITTED ||
    bookingStatus === BOOKING_STATUS.UNDER_REVIEW ||
    bookingStatus === BOOKING_STATUS.APPROVED ||
    bookingStatus === BOOKING_STATUS.CONFIRMED
  );
}
