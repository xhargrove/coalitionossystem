import {
  minimumOrgHqShareMinorUnits,
  orgRetentionPercentDisplay
} from "@/lib/domain/chapterEventFeePolicy";
import { COMMISSION_LINE_TYPE, type CommissionLineType } from "@/lib/domain/bookingSemantics";

export type CommissionLineInput = {
  lineType: CommissionLineType;
  membershipId?: string | null;
  amountMinor: number;
};

/**
 * Validates that commission lines sum exactly to gross (minor units) and structure is coherent.
 * Canonical integrity check — call before persisting splits.
 */
export function assertCommissionLinesMatchGross(params: {
  grossAmountMinor: number;
  lines: CommissionLineInput[];
}): void {
  const { grossAmountMinor, lines } = params;
  if (!Number.isInteger(grossAmountMinor) || grossAmountMinor <= 0) {
    throw new Error("grossAmountMinor must be a positive integer (minor units).");
  }
  if (lines.length === 0) {
    throw new Error("At least one commission line is required.");
  }
  let sum = 0;
  let hqCount = 0;
  let chapterCount = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.amountMinor) || line.amountMinor <= 0) {
      throw new Error("Each commission line amount must be a positive integer (minor units).");
    }
    if (line.lineType === COMMISSION_LINE_TYPE.PARTICIPANT) {
      if (!line.membershipId) {
        throw new Error("Participant lines require membershipId.");
      }
    } else if (line.membershipId) {
      throw new Error("HQ and chapter lines must not include membershipId.");
    }
    if (line.lineType === COMMISSION_LINE_TYPE.HQ) hqCount += 1;
    if (line.lineType === COMMISSION_LINE_TYPE.CHAPTER) chapterCount += 1;
    sum += line.amountMinor;
  }
  if (hqCount !== 1 || chapterCount !== 1) {
    throw new Error("Commission split must include exactly one HQ line and one chapter line (plus optional participant lines).");
  }
  if (sum !== grossAmountMinor) {
    throw new Error("Commission lines must sum to gross booking amount.");
  }
}

/**
 * After gross integrity checks: if the chapter did not attest prepaid per-event fee, HQ (org) lines must cover at least
 * {@link minimumOrgHqShareMinorUnits} so the organization retains the policy share of gross revenue.
 */
export function assertCommissionLinesMeetPerEventFeeRetention(params: {
  grossAmountMinor: number;
  chapterPerEventFeePrepaid: boolean;
  lines: CommissionLineInput[];
}): void {
  assertCommissionLinesMatchGross({
    grossAmountMinor: params.grossAmountMinor,
    lines: params.lines
  });
  if (params.chapterPerEventFeePrepaid) {
    return;
  }
  let hqSum = 0;
  for (const line of params.lines) {
    if (line.lineType === COMMISSION_LINE_TYPE.HQ) {
      hqSum += line.amountMinor;
    }
  }
  const minHq = minimumOrgHqShareMinorUnits(params.grossAmountMinor);
  if (hqSum < minHq) {
    throw new Error(
      `When the per-event fee is not prepaid, organization (HQ) commission lines must total at least ${minHq} minor units (${orgRetentionPercentDisplay()} of ${params.grossAmountMinor} gross). Current HQ total: ${hqSum}.`
    );
  }
}
