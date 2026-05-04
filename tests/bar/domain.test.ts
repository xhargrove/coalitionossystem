import { describe, expect, it } from "vitest";
import {
  assertOrderTransitionAllowed,
  computeOrderTotals,
  computePlatformFeeMinor
} from "@/lib/bar/domain";
import { BarError } from "@/lib/bar/errors";

describe("bar domain", () => {
  it("computes subtotal from priced lines", () => {
    const { subtotalMinor, totalMinor } = computeOrderTotals([
      { menuItemId: "1", name: "A", unitPriceMinor: 100, quantity: 2, lineTotalMinor: 200 }
    ]);
    expect(subtotalMinor).toBe(200);
    expect(totalMinor).toBe(200);
  });

  it("ceilings platform fee bps", () => {
    expect(computePlatformFeeMinor(100, 500)).toBe(5);
    expect(computePlatformFeeMinor(101, 500)).toBe(6);
    expect(computePlatformFeeMinor(100, 0)).toBe(0);
  });

  it("rejects invalid bps in fee helper", () => {
    expect(() => computePlatformFeeMinor(100, 10001)).toThrow(BarError);
  });

  it("allows paid → ready → fulfilled", () => {
    assertOrderTransitionAllowed("paid", "ready");
    assertOrderTransitionAllowed("ready", "fulfilled");
  });

  it("blocks terminal transitions", () => {
    expect(() => assertOrderTransitionAllowed("fulfilled", "paid")).toThrow(BarError);
  });
});
