import { describe, expect, it } from "vitest";
import { findChapterFinanceRead } from "@/lib/auth/context";
import { deriveObligationStatusFromAmounts, assertAllocationTotals } from "@/lib/domain/financeDerived";
import {
  CHAPTER_FEE_STANDING,
  deriveChapterFeeStanding,
  describeObligationStanding,
  FEE_OBLIGATION_STATUS
} from "@/lib/domain/financeSemantics";
import { hasPermission } from "@/lib/domain/permissions";
import { ROLE } from "@/lib/domain/roles";
import { CHAPTER_STATUS } from "@/lib/domain/status";

describe("deriveObligationStatusFromAmounts", () => {
  it("treats fully waived as waived", () => {
    expect(
      deriveObligationStatusFromAmounts({
        amountMinor: 10000,
        paidMinor: 0,
        waivedMinor: 10000,
        voided: false
      })
    ).toBe(FEE_OBLIGATION_STATUS.WAIVED);
  });

  it("partial payment yields partially_paid", () => {
    expect(
      deriveObligationStatusFromAmounts({
        amountMinor: 10000,
        paidMinor: 3000,
        waivedMinor: 0,
        voided: false
      })
    ).toBe(FEE_OBLIGATION_STATUS.PARTIALLY_PAID);
  });

  it("voided wins over amounts", () => {
    expect(
      deriveObligationStatusFromAmounts({
        amountMinor: 10000,
        paidMinor: 10000,
        waivedMinor: 0,
        voided: true
      })
    ).toBe(FEE_OBLIGATION_STATUS.VOIDED);
  });

  it("marks paid when paid minor meets net due", () => {
    expect(
      deriveObligationStatusFromAmounts({
        amountMinor: 10000,
        paidMinor: 10000,
        waivedMinor: 0,
        voided: false
      })
    ).toBe(FEE_OBLIGATION_STATUS.PAID);
  });
});

describe("deriveChapterFeeStanding", () => {
  it("marks delinquent when unpaid obligation is past due", () => {
    const past = new Date(Date.now() - 86400000);
    expect(
      deriveChapterFeeStanding({
        chapterStatus: CHAPTER_STATUS.ACTIVE,
        obligations: [
          {
            status: FEE_OBLIGATION_STATUS.OPEN,
            dueAt: past,
            amountMinor: 10000,
            paidMinor: 0,
            waivedMinor: 0
          }
        ]
      })
    ).toBe(CHAPTER_FEE_STANDING.DELINQUENT);
  });

  it("does not treat fully waived balance as delinquent", () => {
    const past = new Date(Date.now() - 86400000);
    expect(
      deriveChapterFeeStanding({
        chapterStatus: CHAPTER_STATUS.ACTIVE,
        obligations: [
          {
            status: FEE_OBLIGATION_STATUS.OPEN,
            dueAt: past,
            amountMinor: 10000,
            paidMinor: 0,
            waivedMinor: 10000
          }
        ]
      })
    ).toBe(CHAPTER_FEE_STANDING.GOOD);
  });

  it("archived chapter yields unknown standing", () => {
    expect(
      deriveChapterFeeStanding({
        chapterStatus: CHAPTER_STATUS.ARCHIVED,
        obligations: []
      })
    ).toBe(CHAPTER_FEE_STANDING.UNKNOWN);
  });
});

describe("describeObligationStanding", () => {
  it("classifies open future due as current", () => {
    const future = new Date(Date.now() + 86400000);
    expect(
      describeObligationStanding({
        status: FEE_OBLIGATION_STATUS.OPEN,
        dueAt: future
      })
    ).toBe("current");
  });
});

describe("assertAllocationTotals", () => {
  it("throws when allocation sum mismatches payment", () => {
    expect(() =>
      assertAllocationTotals({ paymentAmountMinor: 100, allocationSumMinor: 99 })
    ).toThrow();
  });
});

describe("finance permissions", () => {
  it("grants finance.payment.record to finance_admin", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "finance.payment.record")).toBe(true);
  });

  it("denies finance.hq.view to compliance_admin", () => {
    expect(hasPermission(ROLE.COMPLIANCE_ADMIN, "finance.hq.view")).toBe(false);
  });

  it("grants chapter finance read to chapter_head", () => {
    expect(hasPermission(ROLE.CHAPTER_HEAD, "finance.chapter.view")).toBe(true);
  });
});

describe("chapter finance scope", () => {
  it("findChapterFinanceRead only matches the same chapter", () => {
    const ctx = {
      userId: "u1",
      memberships: [
        {
          membershipId: "m1",
          chapterId: "10000000-0000-4000-8000-000000000003",
          chapterName: "A",
          chapterStatus: CHAPTER_STATUS.ACTIVE,
          role: ROLE.CHAPTER_HEAD,
          status: "active" as const
        }
      ]
    };
    expect(findChapterFinanceRead(ctx, "10000000-0000-4000-8000-000000000003")).toBeDefined();
    expect(findChapterFinanceRead(ctx, "20000000-0000-4000-8000-000000000003")).toBeUndefined();
  });
});
