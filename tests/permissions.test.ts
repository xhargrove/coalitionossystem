import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/domain/permissions";
import { ROLE } from "@/lib/domain/roles";

describe("HQ vs chapter permissions", () => {
  it("finance admin cannot create chapters", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "chapter.create")).toBe(false);
  });

  it("hq admin can manage chapters", () => {
    expect(hasPermission(ROLE.HQ_ADMIN, "chapter.manage")).toBe(true);
  });

  it("chapter head can roster manage", () => {
    expect(hasPermission(ROLE.CHAPTER_HEAD, "chapter.roster.manage")).toBe(true);
  });

  it("viewer cannot roster manage", () => {
    expect(hasPermission(ROLE.VIEWER, "chapter.roster.manage")).toBe(false);
  });

  it("finance admin can view restriction readiness", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "finance.restriction_readiness.view")).toBe(true);
  });

  it("chapter head can view chapter finance history", () => {
    expect(hasPermission(ROLE.CHAPTER_HEAD, "finance.history.view")).toBe(true);
  });

  it("finance admin cannot apply lifecycle policy actions", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "lifecycle.policy.apply")).toBe(false);
  });

  it("finance admin cannot access HQ bookings surface", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "bookings.hq.view")).toBe(false);
  });

  it("finance admin has no DJ portal permissions", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "dj.portal.view")).toBe(false);
    expect(hasPermission(ROLE.FINANCE_ADMIN, "dj.assignment.respond")).toBe(false);
  });

  it("DJ role has portal and payout visibility but not HQ bookings", () => {
    expect(hasPermission(ROLE.DJ, "dj.portal.view")).toBe(true);
    expect(hasPermission(ROLE.DJ, "dj.payout.view")).toBe(true);
    expect(hasPermission(ROLE.DJ, "bookings.hq.view")).toBe(false);
    expect(hasPermission(ROLE.DJ, "bookings.create")).toBe(false);
  });

  it("hq admin has bookings HQ and assignment manage", () => {
    expect(hasPermission(ROLE.HQ_ADMIN, "bookings.hq.view")).toBe(true);
    expect(hasPermission(ROLE.HQ_ADMIN, "bookings.assignment.manage")).toBe(true);
  });
});
