/**
 * Coalition policy: chapter-led events and chapter-head fees.
 * Settlement mechanics are enforced via HQ finance workflows and bookings commission math later;
 * this module is the single source for rates and wording shown in product UI.
 */

/** When the per-event fee is not paid before the event, org retains this fraction of total event revenue. */
export const ORG_REVENUE_SHARE_WHEN_PER_EVENT_FEE_NOT_PREPAID = 0.2;

/**
 * Minimum total of `hq` commission lines (minor units) when the chapter did not prepay the per-event fee.
 * Matches DB: `ceil(gross * 20 / 100)`.
 */
export function minimumOrgHqShareMinorUnits(grossMinor: number): number {
  if (!Number.isInteger(grossMinor) || grossMinor <= 0) {
    throw new Error("grossMinor must be a positive integer (minor units).");
  }
  return Math.ceil((grossMinor * 20) / 100);
}

export function orgRetentionPercentDisplay(): string {
  return `${Math.round(ORG_REVENUE_SHARE_WHEN_PER_EVENT_FEE_NOT_PREPAID * 100)}%`;
}

/** Short paragraph for chapter leadership surfaces (finance, operations). */
export function chapterHeadPerEventFeePolicySummary(): string {
  return `Chapter Heads must pay the required per-event fee before organizing an event. If that fee is not paid in advance, the organization retains ${orgRetentionPercentDisplay()} of total revenue generated from the event instead of the prepaid fee path.`;
}
