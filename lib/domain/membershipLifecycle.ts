import { MEMBERSHIP_STATUS, type MembershipStatus } from "@/lib/domain/status";

const allowed: Record<MembershipStatus, ReadonlySet<MembershipStatus>> = {
  [MEMBERSHIP_STATUS.INVITED]: new Set([
    MEMBERSHIP_STATUS.ACTIVE,
    MEMBERSHIP_STATUS.ARCHIVED
  ]),
  [MEMBERSHIP_STATUS.ACTIVE]: new Set([
    MEMBERSHIP_STATUS.SUSPENDED,
    MEMBERSHIP_STATUS.ARCHIVED
  ]),
  [MEMBERSHIP_STATUS.SUSPENDED]: new Set([
    MEMBERSHIP_STATUS.ACTIVE,
    MEMBERSHIP_STATUS.ARCHIVED
  ]),
  [MEMBERSHIP_STATUS.ARCHIVED]: new Set([])
};

/**
 * Central membership status transitions (canonical).
 * "Deactivate" maps to archived (operational offboarding).
 */
export function canTransitionMembershipStatus(
  from: MembershipStatus,
  to: MembershipStatus
): boolean {
  if (from === to) return true;
  return allowed[from]?.has(to) ?? false;
}
