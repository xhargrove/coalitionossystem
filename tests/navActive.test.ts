import { describe, expect, it } from "vitest";
import { isProductNavActive } from "@/lib/product/navActive";

describe("isProductNavActive", () => {
  it("matches HQ overview only on /hq", () => {
    expect(isProductNavActive("/hq", "/hq")).toBe(true);
    expect(isProductNavActive("/hq/bookings", "/hq")).toBe(false);
  });

  it("matches chapter overview only on /chapter", () => {
    expect(isProductNavActive("/chapter", "/chapter")).toBe(true);
    expect(isProductNavActive("/chapter/bookings", "/chapter")).toBe(false);
  });

  it("matches DJ workspace paths", () => {
    expect(isProductNavActive("/chapter/dj", "/chapter/dj?chapterId=x")).toBe(true);
    expect(isProductNavActive("/chapter/dj/bookings/abc", "/chapter/dj?chapterId=x")).toBe(true);
    expect(isProductNavActive("/chapter/dj/profile", "/chapter/dj?chapterId=x")).toBe(false);
    expect(isProductNavActive("/chapter/dj/profile", "/chapter/dj/profile?chapterId=x")).toBe(true);
    expect(isProductNavActive("/chapter/dj/activity", "/chapter/dj/activity?chapterId=x")).toBe(true);
    expect(isProductNavActive("/chapter/dj/announcements", "/chapter/dj/announcements?chapterId=x")).toBe(true);
  });

  it("matches nested static routes", () => {
    expect(isProductNavActive("/hq/bookings/123", "/hq/bookings")).toBe(true);
  });

  it("matches bar chapter & HQ bar nav", () => {
    expect(isProductNavActive("/chapter/bar", "/chapter/bar?chapterId=x")).toBe(true);
    expect(isProductNavActive("/chapter/bar/orders", "/chapter/bar?chapterId=x")).toBe(true);
    expect(isProductNavActive("/hq/bar", "/hq/bar")).toBe(true);
  });

  it("matches BITB chapter, HQ, DJ payout, and public services paths", () => {
    expect(isProductNavActive("/chapter/bitb", "/chapter/bitb?chapterId=x")).toBe(true);
    expect(isProductNavActive("/chapter/bitb/orders", "/chapter/bitb?chapterId=x")).toBe(true);
    expect(isProductNavActive("/hq/bitb", "/hq/bitb")).toBe(true);
    expect(isProductNavActive("/chapter/dj/bitb-payout", "/chapter/dj/bitb-payout?chapterId=x")).toBe(
      true
    );
    expect(isProductNavActive("/services/bitb/den", "/services/bitb/den")).toBe(true);
    expect(isProductNavActive("/chapter", "/chapter/bitb?chapterId=x")).toBe(false);
  });
});
