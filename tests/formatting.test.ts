import { describe, expect, it } from "vitest";
import {
  formatMembershipStatus,
  formatRoleLabel,
  rosterAccountEmail,
  rosterPersonLabel
} from "@/lib/product/formatting";

describe("formatting", () => {
  it("title-cases role labels", () => {
    expect(formatRoleLabel("hq_admin")).toBe("Hq Admin");
    expect(formatRoleLabel("chapter_head")).toBe("Chapter Head");
  });

  it("title-cases membership status", () => {
    expect(formatMembershipStatus("active")).toBe("Active");
    expect(formatMembershipStatus("invited")).toBe("Invited");
  });

  it("prefers display name then emails", () => {
    expect(
      rosterPersonLabel({
        display_name: "Alex",
        contact_email: "a@b.co",
        sign_in_email: "x@y.co"
      })
    ).toBe("Alex");
    expect(
      rosterPersonLabel({
        display_name: null,
        contact_email: "a@b.co",
        sign_in_email: "x@y.co"
      })
    ).toBe("x@y.co");
    expect(
      rosterPersonLabel({
        display_name: "  ",
        contact_email: "a@b.co",
        sign_in_email: null
      })
    ).toBe("a@b.co");
  });

  it("resolves account email", () => {
    expect(rosterAccountEmail({ contact_email: "a@b.co", sign_in_email: null })).toBe("a@b.co");
    expect(rosterAccountEmail({ contact_email: "a@b.co", sign_in_email: "x@y.co" })).toBe("x@y.co");
  });
});
