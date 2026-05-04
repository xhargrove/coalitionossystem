import { describe, expect, it } from "vitest";
import type { UserContext } from "@/lib/auth/context";
import { mergeCookieSets, isSafeInternalNextPath, type CookieToSet } from "@/lib/auth/httpCookies";
import { resolvePostLoginRedirectPath } from "@/lib/auth/postLoginRedirect";
import { ROLE } from "@/lib/domain/roles";

function membership(
  partial: Pick<
    UserContext["memberships"][number],
    "chapterId" | "chapterName" | "role"
  > & { membershipId?: string }
) {
  return {
    membershipId: partial.membershipId ?? "00000000-0000-4000-8000-0000000000a1",
    chapterId: partial.chapterId,
    chapterName: partial.chapterName,
    chapterStatus: "active" as const,
    role: partial.role,
    status: "active" as const
  };
}

describe("mergeCookieSets", () => {
  it("merges by cookie name so later setAll does not drop earlier names", () => {
    const a: CookieToSet[] = [{ name: "sb-access-token", value: "aa", options: { path: "/" } }];
    const b: CookieToSet[] = [{ name: "sb-refresh-token", value: "bb", options: { path: "/" } }];
    const merged = mergeCookieSets(a, b);
    const byName = Object.fromEntries(merged.map((c) => [c.name, c.value]));
    expect(byName["sb-access-token"]).toBe("aa");
    expect(byName["sb-refresh-token"]).toBe("bb");
  });

  it("last write wins for same cookie name", () => {
    const first: CookieToSet[] = [{ name: "sb-access-token", value: "one", options: {} }];
    const second: CookieToSet[] = [{ name: "sb-access-token", value: "two", options: {} }];
    expect(mergeCookieSets(first, second)).toEqual([{ name: "sb-access-token", value: "two", options: {} }]);
  });
});

describe("isSafeInternalNextPath", () => {
  it("allows same-origin relative paths", () => {
    expect(isSafeInternalNextPath("/hq")).toBe(true);
    expect(isSafeInternalNextPath("/chapter/bookings?x=1")).toBe(true);
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(isSafeInternalNextPath("//evil.com")).toBe(false);
    expect(isSafeInternalNextPath("https://evil.com")).toBe(false);
    expect(isSafeInternalNextPath("http://evil.com/x")).toBe(false);
  });

  it("rejects backslashes and bare words", () => {
    expect(isSafeInternalNextPath("\\evil")).toBe(false);
    expect(isSafeInternalNextPath("relative")).toBe(false);
  });
});

describe("resolvePostLoginRedirectPath", () => {
  it("sends null or empty memberships to needs_membership", () => {
    expect(resolvePostLoginRedirectPath(null)).toBe("/?signed_in=1&needs_membership=1");
    expect(resolvePostLoginRedirectPath({ userId: "u", memberships: [] })).toBe(
      "/?signed_in=1&needs_membership=1"
    );
  });

  it("prefers HQ over chapter when both exist (deterministic)", () => {
    const ctx: UserContext = {
      userId: "u1",
      memberships: [
        membership({
          chapterId: "c1",
          chapterName: "Alpha",
          role: ROLE.CHAPTER_HEAD
        }),
        membership({
          membershipId: "00000000-0000-4000-8000-0000000000b2",
          chapterId: "c2",
          chapterName: "HQ",
          role: ROLE.HQ_ADMIN
        })
      ]
    };
    expect(resolvePostLoginRedirectPath(ctx)).toBe("/hq");
  });

  it("HQ-only lands on /hq", () => {
    const ctx: UserContext = {
      userId: "u1",
      memberships: [
        membership({
          chapterId: "c1",
          chapterName: "X",
          role: ROLE.HQ_ADMIN
        })
      ]
    };
    expect(resolvePostLoginRedirectPath(ctx)).toBe("/hq");
  });

  it("chapter operator lands on /chapter", () => {
    const ctx: UserContext = {
      userId: "u1",
      memberships: [
        membership({
          chapterId: "c1",
          chapterName: "X",
          role: ROLE.CHAPTER_HEAD
        })
      ]
    };
    expect(resolvePostLoginRedirectPath(ctx)).toBe("/chapter");
  });

  it("DJ-only user lands on DJ portal with first chapter id", () => {
    const ctx: UserContext = {
      userId: "u1",
      memberships: [
        membership({
          chapterId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          chapterName: "South",
          role: ROLE.DJ
        })
      ]
    };
    expect(resolvePostLoginRedirectPath(ctx)).toBe(
      "/chapter/dj?chapterId=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    );
  });

  it("memberships but no HQ and no chapter dashboard permission → needs_scope", () => {
    const ctx: UserContext = {
      userId: "u1",
      memberships: [
        {
          ...membership({
            chapterId: "c1",
            chapterName: "X",
            role: ROLE.CHAPTER_HEAD
          }),
          role: "custom_no_scope" as unknown as (typeof ROLE)[keyof typeof ROLE]
        }
      ]
    };
    expect(resolvePostLoginRedirectPath(ctx)).toBe("/?signed_in=1&needs_scope=1");
  });
});

describe("cross-scope predicates (matches app/hq + app/chapter layouts)", () => {
  it("finance_admin chapter membership: no chapter dashboard perm → chapter layout redirects to /hq", async () => {
    const { findChapterViewMembership, findHqMembership } = await import("@/lib/auth/context");
    const ctx: UserContext = {
      userId: "u",
      memberships: [membership({ chapterId: "c", chapterName: "HQ", role: ROLE.FINANCE_ADMIN })]
    };
    expect(findHqMembership(ctx)).toBeDefined();
    expect(findChapterViewMembership(ctx)).toBeUndefined();
  });

  it("chapter_head: no HQ role → hq layout redirects to /chapter", async () => {
    const { findChapterViewMembership, findHqMembership } = await import("@/lib/auth/context");
    const ctx: UserContext = {
      userId: "u",
      memberships: [membership({ chapterId: "c", chapterName: "Ch", role: ROLE.CHAPTER_HEAD })]
    };
    expect(findHqMembership(ctx)).toBeUndefined();
    expect(findChapterViewMembership(ctx)).toBeDefined();
  });
});
