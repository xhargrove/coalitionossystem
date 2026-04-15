import { describe, expect, it } from "vitest";
import { canTransitionMembershipStatus } from "@/lib/domain/membershipLifecycle";
import { MEMBERSHIP_STATUS } from "@/lib/domain/status";

describe("membership lifecycle", () => {
  it("allows invited to active", () => {
    expect(
      canTransitionMembershipStatus(MEMBERSHIP_STATUS.INVITED, MEMBERSHIP_STATUS.ACTIVE)
    ).toBe(true);
  });

  it("allows active to suspended", () => {
    expect(
      canTransitionMembershipStatus(MEMBERSHIP_STATUS.ACTIVE, MEMBERSHIP_STATUS.SUSPENDED)
    ).toBe(true);
  });

  it("forbids archived to active", () => {
    expect(
      canTransitionMembershipStatus(MEMBERSHIP_STATUS.ARCHIVED, MEMBERSHIP_STATUS.ACTIVE)
    ).toBe(false);
  });
});
