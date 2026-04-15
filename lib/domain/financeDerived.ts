import { FEE_OBLIGATION_STATUS, type FeeObligationStatus } from "@/lib/domain/financeSemantics";

/**
 * Pure derivation of obligation status from amounts (minor units, same currency).
 */
export function deriveObligationStatusFromAmounts(params: {
  amountMinor: number;
  paidMinor: number;
  waivedMinor: number;
  voided: boolean;
}): FeeObligationStatus {
  if (params.voided) return FEE_OBLIGATION_STATUS.VOIDED;
  if (params.waivedMinor >= params.amountMinor && params.amountMinor > 0) {
    return FEE_OBLIGATION_STATUS.WAIVED;
  }
  const netDue = params.amountMinor - params.waivedMinor;
  if (netDue <= 0) return FEE_OBLIGATION_STATUS.PAID;
  if (params.paidMinor >= netDue) return FEE_OBLIGATION_STATUS.PAID;
  if (params.paidMinor > 0) return FEE_OBLIGATION_STATUS.PARTIALLY_PAID;
  return FEE_OBLIGATION_STATUS.OPEN;
}

export function assertAllocationTotals(params: {
  paymentAmountMinor: number;
  allocationSumMinor: number;
}): void {
  if (params.allocationSumMinor !== params.paymentAmountMinor) {
    throw new Error("Payment allocations must sum to the payment amount.");
  }
}

export function assertPositiveMinor(n: number, field: string): void {
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${field} must be a positive integer (minor units).`);
  }
}
