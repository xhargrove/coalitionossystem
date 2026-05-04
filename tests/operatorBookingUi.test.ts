import { describe, expect, it } from "vitest";
import { operatorNotesFieldCapabilities } from "@/lib/domain/operatorBookingUi";
import { ROLE } from "@/lib/domain/roles";

const ctx = (role: (typeof ROLE)[keyof typeof ROLE], chapterId = "c1") => ({
  membershipId: "m1",
  chapterId,
  chapterName: "X",
  chapterStatus: "active" as const,
  role,
  status: "active" as const
});

describe("operatorNotesFieldCapabilities", () => {
  it("chapter head can edit both note fields when granted", () => {
    const ed = ctx(ROLE.CHAPTER_HEAD);
    const caps = operatorNotesFieldCapabilities({ hq: null, editor: ed });
    expect(caps.canEditDjVisible).toBe(true);
    expect(caps.canEditInternal).toBe(true);
  });

  it("finance_admin is not passed as editor — no capabilities", () => {
    const caps = operatorNotesFieldCapabilities({ hq: null, editor: null });
    expect(caps.canEditDjVisible).toBe(false);
    expect(caps.canEditInternal).toBe(false);
  });
});
