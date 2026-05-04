import { BOOKING_STATUS, type BookingStatus } from "@/lib/domain/bookingSemantics";

/** Assignment workflow — orthogonal to booking status. */
export const ASSIGNMENT_STATE = {
  PENDING_RESPONSE: "pending_response",
  ACCEPTED: "accepted",
  DECLINED: "declined",
  SUPERSEDED: "superseded",
  REMOVED: "removed",
  COMPLETED: "completed"
} as const;

export type AssignmentState = (typeof ASSIGNMENT_STATE)[keyof typeof ASSIGNMENT_STATE];

/** DJ may accept/decline only while booking is in review queue (before HQ approval). */
export function canDjRespondToAssignment(params: {
  bookingStatus: BookingStatus;
  assignmentState: AssignmentState;
}): boolean {
  if (params.assignmentState !== ASSIGNMENT_STATE.PENDING_RESPONSE) {
    return false;
  }
  const s = params.bookingStatus;
  if (s !== BOOKING_STATUS.SUBMITTED && s !== BOOKING_STATUS.UNDER_REVIEW) {
    return false;
  }
  return true;
}

export function canOperatorMutateAssignment(bookingStatus: BookingStatus): boolean {
  return (
    bookingStatus === BOOKING_STATUS.DRAFT ||
    bookingStatus === BOOKING_STATUS.SUBMITTED ||
    bookingStatus === BOOKING_STATUS.UNDER_REVIEW
  );
}

export function shouldBlockDjPortalForChapterStatus(chapterStatus: string): boolean {
  return chapterStatus === "archived";
}

export function djPortalNoticeForChapterStatus(chapterStatus: string): string | null {
  if (chapterStatus === "suspended") {
    return "This chapter is suspended. Coordinate with HQ; some actions may be unavailable.";
  }
  if (chapterStatus === "restricted") {
    return "This chapter is restricted. Local self-serve changes may be limited.";
  }
  if (chapterStatus === "archived") {
    return "This chapter is archived. Operational data is read-only.";
  }
  return null;
}
