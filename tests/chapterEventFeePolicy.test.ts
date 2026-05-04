import { describe, expect, it } from "vitest";
import {
  ORG_REVENUE_SHARE_WHEN_PER_EVENT_FEE_NOT_PREPAID,
  chapterHeadPerEventFeePolicySummary,
  minimumOrgHqShareMinorUnits,
  orgRetentionPercentDisplay
} from "@/lib/domain/chapterEventFeePolicy";

describe("chapter event fee policy", () => {
  it("fixes org retention at 20% when per-event fee is not prepaid", () => {
    expect(ORG_REVENUE_SHARE_WHEN_PER_EVENT_FEE_NOT_PREPAID).toBe(0.2);
    expect(orgRetentionPercentDisplay()).toBe("20%");
  });

  it("includes retention language in the chapter-head summary", () => {
    const s = chapterHeadPerEventFeePolicySummary();
    expect(s).toContain("20%");
    expect(s.toLowerCase()).toContain("per-event");
  });

  it("computes minimum HQ minor units as ceil(20% of gross)", () => {
    expect(minimumOrgHqShareMinorUnits(100_00)).toBe(20_00);
    expect(minimumOrgHqShareMinorUnits(101)).toBe(21);
    expect(minimumOrgHqShareMinorUnits(6)).toBe(2);
  });
});
