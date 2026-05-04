import { describe, expect, it } from "vitest";
import { chapterNameFromBookingRow, rollupBookingStatuses } from "@/lib/server/bookingSurfaceHelpers";

describe("rollupBookingStatuses", () => {
  it("counts by status", () => {
    expect(
      rollupBookingStatuses([
        { status: "draft" },
        { status: "submitted" },
        { status: "submitted" }
      ])
    ).toEqual({ draft: 1, submitted: 2 });
  });
});

describe("chapterNameFromBookingRow", () => {
  it("reads embedded chapter name", () => {
    expect(chapterNameFromBookingRow({ chapters: { name: "Austin" } })).toBe("Austin");
  });

  it("handles array embed", () => {
    expect(chapterNameFromBookingRow({ chapters: [{ name: "X" }] })).toBe("X");
  });

  it("returns null when missing", () => {
    expect(chapterNameFromBookingRow({})).toBeNull();
  });
});
