import { describe, expect, it } from "vitest";
import { canViewChapterRosterPii, applyChapterRosterPiiPolicy } from "@/lib/domain/rosterVisibility";
import type { MembershipContext, UserContext } from "@/lib/auth/context";
import { ROLE } from "@/lib/domain/roles";

function chapterActor(role: MembershipContext["role"]): MembershipContext {
  return {
    membershipId: "m1",
    chapterId: "c1",
    chapterName: "Test",
    chapterStatus: "active",
    role,
    status: "active"
  };
}

describe("rosterVisibility", () => {
  it("lets super admins see roster PII", () => {
    const superCtx: UserContext = {
      userId: "u1",
      memberships: [
        {
          membershipId: "hq",
          chapterId: "hq",
          chapterName: "HQ",
          chapterStatus: "active",
          role: ROLE.SUPER_ADMIN,
          status: "active"
        },
        chapterActor(ROLE.STAFF)
      ]
    };
    expect(canViewChapterRosterPii(superCtx, chapterActor(ROLE.STAFF))).toBe(true);
  });

  it("withholds PII from chapter leadership and other chapter roles", () => {
    const ctx: UserContext = { userId: "u1", memberships: [chapterActor(ROLE.CHAPTER_HEAD)] };
    expect(canViewChapterRosterPii(ctx, chapterActor(ROLE.CHAPTER_HEAD))).toBe(false);
    const mgr: UserContext = { userId: "u1", memberships: [chapterActor(ROLE.CHAPTER_MANAGER)] };
    expect(canViewChapterRosterPii(mgr, chapterActor(ROLE.CHAPTER_MANAGER))).toBe(false);
    const staff: UserContext = { userId: "u1", memberships: [chapterActor(ROLE.STAFF)] };
    expect(canViewChapterRosterPii(staff, chapterActor(ROLE.STAFF))).toBe(false);
    const viewer: UserContext = { userId: "u1", memberships: [chapterActor(ROLE.VIEWER)] };
    expect(canViewChapterRosterPii(viewer, chapterActor(ROLE.VIEWER))).toBe(false);
  });

  it("withholds PII from HQ admin without super admin", () => {
    const staff = chapterActor(ROLE.STAFF);
    const ctx: UserContext = {
      userId: "u1",
      memberships: [
        {
          membershipId: "hq",
          chapterId: "hq",
          chapterName: "HQ",
          chapterStatus: "active",
          role: ROLE.HQ_ADMIN,
          status: "active"
        },
        staff
      ]
    };
    expect(canViewChapterRosterPii(ctx, staff)).toBe(false);
  });

  it("strips sensitive fields when apply policy is off", () => {
    const rows = [
      { id: "1", user_id: "uid-1", contact_email: "a@b.c", display_name: "A", role: "dj", status: "active" as const }
    ];
    const out = applyChapterRosterPiiPolicy(rows, false);
    expect(out[0].user_id).toBe("");
    expect(out[0].contact_email).toBeNull();
  });
});
