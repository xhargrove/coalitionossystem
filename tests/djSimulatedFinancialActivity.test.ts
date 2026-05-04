import { describe, expect, it } from "vitest";
import {
  DJ_SIM_FINANCIAL_PRESETS,
  commissionBasisPoints,
  findDjSimPresetById,
  formatBasisPointsAsPercent
} from "@/lib/domain/djSimulatedFinancialActivity";

describe("DJ simulated financial presets", () => {
  it("New Music Mondays is 25% to DJ", () => {
    const p = findDjSimPresetById("new_music_mondays")!;
    expect(p.grossMinor).toBe(300_00);
    expect(p.djCommissionMinor).toBe(75_00);
    const bps = commissionBasisPoints(p.grossMinor, p.djCommissionMinor);
    expect(bps).toBe(2500);
    expect(formatBasisPointsAsPercent(bps)).toBe("25%");
  });

  it("Email blast standard is 20% to DJ", () => {
    const p = findDjSimPresetById("email_blast_standard")!;
    expect(p.grossMinor).toBe(250_00);
    expect(p.djCommissionMinor).toBe(50_00);
    const bps = commissionBasisPoints(p.grossMinor, p.djCommissionMinor);
    expect(bps).toBe(2000);
    expect(formatBasisPointsAsPercent(bps)).toBe("20%");
  });

  it("has exactly two presets", () => {
    expect(DJ_SIM_FINANCIAL_PRESETS.length).toBe(2);
  });
});
