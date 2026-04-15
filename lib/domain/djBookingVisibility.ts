import type { AssignmentState } from "@/lib/domain/djAssignmentWorkflow";

/**
 * DJ-safe booking detail: no gross, no full commission breakdown, no HQ-only fields.
 * Own participant commission line + booking payout control state only.
 */
export type DjBookingDetailView = {
  bookingId: string;
  chapterId: string;
  eventTitle: string;
  eventStartsAt: string;
  eventEndsAt: string | null;
  locationText: string;
  bookingStatus: string;
  /** Payout control state for the booking (not disbursement). */
  payoutStatus: string;
  /** Own assignment row (includes assignment_state). */
  myParticipant: {
    id: string;
    assignmentState: AssignmentState;
    participantRole: string;
  };
  /** Participant commission line for this DJ, if approved and line exists. */
  myShareAmountMinor: number | null;
  currency: string;
  /** Whether full booking notes are shown (never HQ-internal; same column as operators). */
  notes: string | null;
  /** Operational notice (chapter status, empty assignments, etc.). */
  notice: string | null;
};
