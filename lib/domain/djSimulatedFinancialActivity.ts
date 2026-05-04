/**
 * Preset economics for simulated DJ activity (no banking).
 * Amounts are USD minor units (cents).
 */

export type DjSimActivityType = "artist_booking" | "email_blast";

export type DjSimActivityPreset = {
  id: string;
  activityType: DjSimActivityType;
  /** Display name for the program / package */
  eventLabel: string;
  grossMinor: number;
  djCommissionMinor: number;
  /** Short copy for UI */
  summary: string;
};

/** Fixed presets — server rejects inserts that do not match these economics. */
export const DJ_SIM_FINANCIAL_PRESETS: readonly DjSimActivityPreset[] = [
  {
    id: "new_music_mondays",
    activityType: "artist_booking",
    eventLabel: "New Music Mondays",
    grossMinor: 300_00,
    djCommissionMinor: 75_00,
    summary: "$300 performance fee · $75 DJ commission (25%)"
  },
  {
    id: "email_blast_standard",
    activityType: "email_blast",
    eventLabel: "Email blast",
    grossMinor: 250_00,
    djCommissionMinor: 50_00,
    summary: "$250 package · $50 DJ commission (20%)"
  }
] as const;

export function findDjSimPresetById(presetId: string): DjSimActivityPreset | undefined {
  return DJ_SIM_FINANCIAL_PRESETS.find((p) => p.id === presetId);
}

/** Integer basis points (2500 = 25.00%) for stable display. */
export function commissionBasisPoints(grossMinor: number, djCommissionMinor: number): number {
  if (grossMinor <= 0) return 0;
  return Math.round((10000 * djCommissionMinor) / grossMinor);
}

export function formatBasisPointsAsPercent(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)}%`;
}
