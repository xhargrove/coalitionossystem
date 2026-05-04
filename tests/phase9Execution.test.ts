import { describe, expect, it } from "vitest";
import { resolveDjPortalChapterId, type UserContext } from "@/lib/auth/context";
import { canReassignDeclinedParticipant } from "@/lib/domain/bookingExecution";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { hasPermission } from "@/lib/domain/permissions";
import { ROLE } from "@/lib/domain/roles";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";
import {
  bookingOperatorNotesPatchSchema,
  bookingReplacementSchema
} from "@/lib/validation/bookingExecution";

const baseCtx = (memberships: UserContext["memberships"]): UserContext => ({
  userId: "u1",
  memberships
});

describe("Phase 9 — reassignment booking states", () => {
  it("allows replacement in submitted through confirmed", () => {
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.SUBMITTED)).toBe(true);
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.UNDER_REVIEW)).toBe(true);
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.APPROVED)).toBe(true);
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.CONFIRMED)).toBe(true);
  });

  it("blocks replacement in terminal or draft states", () => {
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.DRAFT)).toBe(false);
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.COMPLETED)).toBe(false);
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.CANCELLED)).toBe(false);
    expect(canReassignDeclinedParticipant(BOOKING_STATUS.REJECTED)).toBe(false);
  });
});

describe("Phase 9 — assignment_state includes superseded", () => {
  it("exposes superseded constant", () => {
    expect(ASSIGNMENT_STATE.SUPERSEDED).toBe("superseded");
  });
});

describe("Phase 9 — permissions", () => {
  it("grants reassign + notes to chapter operators, not finance_admin", () => {
    expect(hasPermission(ROLE.CHAPTER_HEAD, "bookings.reassign")).toBe(true);
    expect(hasPermission(ROLE.CHAPTER_HEAD, "bookings.notes.internal.view")).toBe(true);
    expect(hasPermission(ROLE.FINANCE_ADMIN, "bookings.reassign")).toBe(false);
    expect(hasPermission(ROLE.FINANCE_ADMIN, "bookings.notes.internal.view")).toBe(false);
  });

  it("grants multi-chapter select to DJs only among portal roles", () => {
    expect(hasPermission(ROLE.DJ, "dj.portal.multi_chapter.select")).toBe(true);
    expect(hasPermission(ROLE.STAFF, "dj.portal.multi_chapter.select")).toBe(false);
  });
});

describe("Phase 9 — multi-chapter DJ resolution", () => {
  const oneDj = baseCtx([
    {
      membershipId: "m1",
      chapterId: "c1",
      chapterName: "A",
      chapterStatus: "active",
      role: ROLE.DJ,
      status: "active"
    }
  ]);

  const twoDj = baseCtx([
    {
      membershipId: "m1",
      chapterId: "c1",
      chapterName: "A",
      chapterStatus: "active",
      role: ROLE.DJ,
      status: "active"
    },
    {
      membershipId: "m2",
      chapterId: "c2",
      chapterName: "B",
      chapterStatus: "active",
      role: ROLE.DJ,
      status: "active"
    }
  ]);

  it("selects sole DJ chapter without query param", () => {
    const r = resolveDjPortalChapterId(oneDj, undefined);
    expect(r.ok && r.chapterId).toBe("c1");
  });

  it("requires explicit chapter when multiple DJ memberships", () => {
    const r = resolveDjPortalChapterId(twoDj, undefined);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("chapter_context_required");
  });

  it("accepts matching chapterId query when multiple", () => {
    const r = resolveDjPortalChapterId(twoDj, "c2");
    expect(r.ok && r.chapterId).toBe("c2");
  });
});

describe("Phase 9 — validation", () => {
  it("parses replacement payload", () => {
    const parsed = bookingReplacementSchema.parse({
      declinedParticipantId: "550e8400-e29b-41d4-a716-446655440000",
      membershipId: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      participantRole: "talent"
    });
    expect(parsed.participantRole).toBe("talent");
  });

  it("requires at least one notes field in operator patch", () => {
    expect(() => bookingOperatorNotesPatchSchema.parse({})).toThrow();
    expect(() =>
      bookingOperatorNotesPatchSchema.parse({ notesDjVisible: "x" })
    ).not.toThrow();
  });
});
