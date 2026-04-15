import { describe, expect, it } from "vitest";
import {
  ASSIGNMENT_STATE,
  canDjRespondToAssignment,
  canOperatorMutateAssignment,
  shouldBlockDjPortalForChapterStatus
} from "@/lib/domain/djAssignmentWorkflow";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";

describe("DJ assignment workflow", () => {
  it("allows respond only in pending_response and reviewable booking statuses", () => {
    expect(
      canDjRespondToAssignment({
        bookingStatus: BOOKING_STATUS.SUBMITTED,
        assignmentState: ASSIGNMENT_STATE.PENDING_RESPONSE
      })
    ).toBe(true);

    expect(
      canDjRespondToAssignment({
        bookingStatus: BOOKING_STATUS.APPROVED,
        assignmentState: ASSIGNMENT_STATE.PENDING_RESPONSE
      })
    ).toBe(false);
  });

  it("blocks respond when already accepted", () => {
    expect(
      canDjRespondToAssignment({
        bookingStatus: BOOKING_STATUS.SUBMITTED,
        assignmentState: ASSIGNMENT_STATE.ACCEPTED
      })
    ).toBe(false);
  });

  it("operators cannot mutate assignments after booking is approved", () => {
    expect(canOperatorMutateAssignment(BOOKING_STATUS.APPROVED)).toBe(false);
    expect(canOperatorMutateAssignment(BOOKING_STATUS.SUBMITTED)).toBe(true);
  });

  it("archived chapter blocks portal operations", () => {
    expect(shouldBlockDjPortalForChapterStatus("archived")).toBe(true);
    expect(shouldBlockDjPortalForChapterStatus("active")).toBe(false);
  });
});
