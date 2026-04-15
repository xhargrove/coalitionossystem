import { describe, expect, it } from "vitest";
import { canActorAssignMembershipRole } from "@/lib/domain/membershipAssignment";
import { ROLE } from "@/lib/domain/roles";

describe("canActorAssignMembershipRole", () => {
  it("blocks chapter_head target role for chapter operator", () => {
    const r = canActorAssignMembershipRole({
      actorIsHq: false,
      actorRole: ROLE.CHAPTER_HEAD,
      targetRole: ROLE.CHAPTER_HEAD
    });
    expect(r.ok).toBe(false);
  });

  it("allows HQ to assign finance_admin", () => {
    const r = canActorAssignMembershipRole({
      actorIsHq: true,
      actorRole: ROLE.SUPER_ADMIN,
      targetRole: ROLE.FINANCE_ADMIN
    });
    expect(r.ok).toBe(true);
  });

  it("allows chapter head to assign contractor", () => {
    const r = canActorAssignMembershipRole({
      actorIsHq: false,
      actorRole: ROLE.CHAPTER_HEAD,
      targetRole: ROLE.CONTRACTOR
    });
    expect(r.ok).toBe(true);
  });
});
