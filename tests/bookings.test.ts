import { describe, expect, it } from "vitest";
import {
  assertCommissionLinesMatchGross,
  assertCommissionLinesMeetPerEventFeeRetention
} from "@/lib/domain/bookingCommission";
import {
  BOOKING_PAYOUT_STATUS,
  BOOKING_STATUS,
  COMMISSION_LINE_TYPE
} from "@/lib/domain/bookingSemantics";
import {
  canAssignParticipants,
  canTransitionBookingStatus,
  canTransitionPayoutStatus
} from "@/lib/domain/bookingLifecycle";

describe("assertCommissionLinesMatchGross", () => {
  it("accepts hq + chapter + participant summing to gross", () => {
    assertCommissionLinesMatchGross({
      grossAmountMinor: 100_00,
      lines: [
        { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 20_00 },
        { lineType: COMMISSION_LINE_TYPE.CHAPTER, amountMinor: 70_00 },
        {
          lineType: COMMISSION_LINE_TYPE.PARTICIPANT,
          membershipId: "10000000-0000-4000-8000-000000000001",
          amountMinor: 10_00
        }
      ]
    });
    expect(true).toBe(true);
  });

  it("rejects when sum mismatches gross", () => {
    expect(() =>
      assertCommissionLinesMatchGross({
        grossAmountMinor: 100_00,
        lines: [
          { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 20_00 },
          { lineType: COMMISSION_LINE_TYPE.CHAPTER, amountMinor: 70_00 }
        ]
      })
    ).toThrow();
  });

  it("requires exactly one hq and one chapter line", () => {
    expect(() =>
      assertCommissionLinesMatchGross({
        grossAmountMinor: 100_00,
        lines: [
          { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 50_00 },
          { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 50_00 }
        ]
      })
    ).toThrow();
  });
});

describe("assertCommissionLinesMeetPerEventFeeRetention", () => {
  const lines100 = [
    { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 20_00 },
    { lineType: COMMISSION_LINE_TYPE.CHAPTER, amountMinor: 70_00 },
    {
      lineType: COMMISSION_LINE_TYPE.PARTICIPANT,
      membershipId: "10000000-0000-4000-8000-000000000001",
      amountMinor: 10_00
    }
  ];

  it("allows any coherent split when per-event fee is prepaid", () => {
    assertCommissionLinesMeetPerEventFeeRetention({
      grossAmountMinor: 100_00,
      chapterPerEventFeePrepaid: true,
      lines: [
        { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 5_00 },
        { lineType: COMMISSION_LINE_TYPE.CHAPTER, amountMinor: 85_00 },
        {
          lineType: COMMISSION_LINE_TYPE.PARTICIPANT,
          membershipId: "10000000-0000-4000-8000-000000000001",
          amountMinor: 10_00
        }
      ]
    });
    expect(true).toBe(true);
  });

  it("requires HQ line >= 20% of gross when fee not prepaid", () => {
    assertCommissionLinesMeetPerEventFeeRetention({
      grossAmountMinor: 100_00,
      chapterPerEventFeePrepaid: false,
      lines: lines100
    });
    expect(() =>
      assertCommissionLinesMeetPerEventFeeRetention({
        grossAmountMinor: 100_00,
        chapterPerEventFeePrepaid: false,
        lines: [
          { lineType: COMMISSION_LINE_TYPE.HQ, amountMinor: 19_99 },
          { lineType: COMMISSION_LINE_TYPE.CHAPTER, amountMinor: 70_01 },
          {
            lineType: COMMISSION_LINE_TYPE.PARTICIPANT,
            membershipId: "10000000-0000-4000-8000-000000000001",
            amountMinor: 10_00
          }
        ]
      })
    ).toThrow();
  });
});

describe("booking lifecycle transitions", () => {
  it("allows draft → submitted", () => {
    expect(canTransitionBookingStatus(BOOKING_STATUS.DRAFT, BOOKING_STATUS.SUBMITTED)).toBe(true);
  });

  it("blocks approved → submitted", () => {
    expect(canTransitionBookingStatus(BOOKING_STATUS.APPROVED, BOOKING_STATUS.SUBMITTED)).toBe(false);
  });

  it("allows participant assignment only before approval", () => {
    expect(canAssignParticipants(BOOKING_STATUS.DRAFT)).toBe(true);
    expect(canAssignParticipants(BOOKING_STATUS.APPROVED)).toBe(false);
  });
});

describe("payout transitions", () => {
  it("allows pending → paid", () => {
    expect(
      canTransitionPayoutStatus(BOOKING_PAYOUT_STATUS.PENDING, BOOKING_PAYOUT_STATUS.PAID)
    ).toBe(true);
  });

  it("blocks none → paid", () => {
    expect(
      canTransitionPayoutStatus(BOOKING_PAYOUT_STATUS.NONE, BOOKING_PAYOUT_STATUS.PAID)
    ).toBe(false);
  });
});
