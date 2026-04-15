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
