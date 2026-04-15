/**
 * Canonical financial semantics for Coalition OS (Phase 4).
 * API routes and UI must not reinterpret these definitions.
 */

import { CHAPTER_STATUS, type ChapterStatus } from "@/lib/domain/status";

/** Lifecycle of a fee obligation (assessment). */
export const FEE_OBLIGATION_STATUS = {
  OPEN: "open",
  PARTIALLY_PAID: "partially_paid",
  PAID: "paid",
  WAIVED: "waived",
  VOIDED: "voided"
} as const;

export type FeeObligationStatus =
  (typeof FEE_OBLIGATION_STATUS)[keyof typeof FEE_OBLIGATION_STATUS];

/** Derived chapter fee standing (operational, not a separate ledger). */
export const CHAPTER_FEE_STANDING = {
  GOOD: "good_standing",
  AT_RISK: "at_risk",
  DELINQUENT: "delinquent",
  UNKNOWN: "unknown"
} as const;

export type ChapterFeeStanding =
  (typeof CHAPTER_FEE_STANDING)[keyof typeof CHAPTER_FEE_STANDING];

/**
 * Restriction-readiness recommendation is separate from lifecycle state.
 * It is an operational signal for future automation, not an automatic mutation.
 */
export const FINANCE_RECOMMENDED_ACTION = {
  NONE: "none",
  WARN: "warn",
  RESTRICT: "restrict",
  SUSPEND_REVIEW: "suspend_review"
} as const;

export type FinanceRecommendedAction =
  (typeof FINANCE_RECOMMENDED_ACTION)[keyof typeof FINANCE_RECOMMENDED_ACTION];

export const FINANCE_REASON_CODE = {
  CHAPTER_ARCHIVED: "chapter_archived",
  NO_ACTIVE_OBLIGATIONS: "no_active_obligations",
  UPCOMING_DUE_WINDOW: "upcoming_due_window",
  OVERDUE_GRACE: "overdue_grace",
  OVERDUE_CRITICAL: "overdue_critical"
} as const;

export type FinanceReasonCode =
  (typeof FINANCE_REASON_CODE)[keyof typeof FINANCE_REASON_CODE];

/** Immutable financial event types (append-only log). */
export const FINANCIAL_EVENT_TYPE = {
  OBLIGATION_CREATED: "obligation_created",
  OBLIGATION_STATUS_CHANGED: "obligation_status_changed",
  PAYMENT_RECORDED: "payment_recorded",
  PAYMENT_ALLOCATED: "payment_allocated",
  OBLIGATION_WAIVED: "obligation_waived",
  OBLIGATION_VOIDED: "obligation_voided"
} as const;

export type FinancialEventType =
  (typeof FINANCIAL_EVENT_TYPE)[keyof typeof FINANCIAL_EVENT_TYPE];

/** Payment record origin (no Stripe integration in this phase). */
export const PAYMENT_METHOD = {
  MANUAL: "manual",
  EXTERNAL: "external"
} as const;

export type PaymentMethod = (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

/** Fee plan billing cadence. */
export const FEE_CADENCE = {
  MONTHLY: "monthly",
  QUARTERLY: "quarterly",
  ANNUAL: "annual",
  ONE_TIME: "one_time"
} as const;

export type FeeCadence = (typeof FEE_CADENCE)[keyof typeof FEE_CADENCE];

/**
 * Locked definitions:
 * - Current: obligation with status open/partially_paid and due_at >= now (not yet due).
 * - Due: open/partially_paid and due_at <= now and not paid/waived/voided.
 * - Overdue: due state with due_at < start of today (calendar delinquency for standing).
 * - Paid: status paid (allocations + waivers cover amount).
 * - Partially paid: status partially_paid.
 * - Waived: status waived.
 * - Voided: status voided (no longer collectible).
 * - Delinquent (chapter): has at least one obligation that is due and unpaid (open or partially_paid past due_at).
 */
export function describeObligationStanding(params: {
  status: FeeObligationStatus;
  dueAt: Date;
  now?: Date;
}): "current" | "due" | "overdue" | "paid" | "partial" | "waived" | "voided" {
  const now = params.now ?? new Date();
  const { status, dueAt } = params;

  if (status === FEE_OBLIGATION_STATUS.VOIDED) return "voided";
  if (status === FEE_OBLIGATION_STATUS.WAIVED) return "waived";
  if (status === FEE_OBLIGATION_STATUS.PAID) return "paid";
  if (status === FEE_OBLIGATION_STATUS.PARTIALLY_PAID) return "partial";

  if (status === FEE_OBLIGATION_STATUS.OPEN) {
    if (dueAt.getTime() > now.getTime()) return "current";
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    if (dueAt.getTime() < startOfToday.getTime()) return "overdue";
    return "due";
  }

  return "current";
}

export function deriveChapterFeeStanding(params: {
  chapterStatus: ChapterStatus;
  obligations: Array<{
    status: FeeObligationStatus;
    dueAt: Date;
    amountMinor: number;
    paidMinor: number;
    waivedMinor?: number;
  }>;
  atRiskDays?: number;
  now?: Date;
}): ChapterFeeStanding {
  if (params.chapterStatus === CHAPTER_STATUS.ARCHIVED) {
    return CHAPTER_FEE_STANDING.UNKNOWN;
  }

  const now = params.now ?? new Date();
  const atRiskDays = params.atRiskDays ?? 7;
  const atRiskCutoff = new Date(now.getTime() + atRiskDays * 86400000);

  let hasOverdueUnpaid = false;
  let hasAtRisk = false;

  for (const o of params.obligations) {
    if (
      o.status === FEE_OBLIGATION_STATUS.VOIDED ||
      o.status === FEE_OBLIGATION_STATUS.WAIVED ||
      o.status === FEE_OBLIGATION_STATUS.PAID
    ) {
      continue;
    }

    const waived = o.waivedMinor ?? 0;
    const netDue = Math.max(0, o.amountMinor - waived);
    const remaining = netDue - o.paidMinor;
    if (remaining <= 0) continue;

    if (o.dueAt.getTime() < now.getTime()) {
      hasOverdueUnpaid = true;
    } else if (o.dueAt.getTime() <= atRiskCutoff.getTime()) {
      hasAtRisk = true;
    }
  }

  if (hasOverdueUnpaid) return CHAPTER_FEE_STANDING.DELINQUENT;
  if (hasAtRisk) return CHAPTER_FEE_STANDING.AT_RISK;
  return CHAPTER_FEE_STANDING.GOOD;
}

export type RestrictionReadinessParams = {
  chapterStatus: ChapterStatus;
  standing: ChapterFeeStanding;
  oldestOverdueDate: Date | null;
  overdueCount: number;
  overdueNetUnpaidMinor: number;
  atRiskCount: number;
  now?: Date;
  graceDays?: number;
  criticalDays?: number;
  criticalOverdueMinor?: number;
};

export function deriveRestrictionReadiness(params: RestrictionReadinessParams): {
  recommendedAction: FinanceRecommendedAction;
  reasonCodes: FinanceReasonCode[];
  manualReviewRequired: boolean;
  graceDays: number;
  criticalDays: number;
} {
  const now = params.now ?? new Date();
  const graceDays = params.graceDays ?? 14;
  const criticalDays = params.criticalDays ?? 30;
  const criticalOverdueMinor = params.criticalOverdueMinor ?? 200_00;

  if (params.chapterStatus === CHAPTER_STATUS.ARCHIVED) {
    return {
      recommendedAction: FINANCE_RECOMMENDED_ACTION.NONE,
      reasonCodes: [FINANCE_REASON_CODE.CHAPTER_ARCHIVED],
      manualReviewRequired: false,
      graceDays,
      criticalDays
    };
  }

  if (params.overdueCount === 0 && params.atRiskCount === 0) {
    return {
      recommendedAction: FINANCE_RECOMMENDED_ACTION.NONE,
      reasonCodes: [FINANCE_REASON_CODE.NO_ACTIVE_OBLIGATIONS],
      manualReviewRequired: false,
      graceDays,
      criticalDays
    };
  }

  if (params.standing === CHAPTER_FEE_STANDING.AT_RISK) {
    return {
      recommendedAction: FINANCE_RECOMMENDED_ACTION.WARN,
      reasonCodes: [FINANCE_REASON_CODE.UPCOMING_DUE_WINDOW],
      manualReviewRequired: false,
      graceDays,
      criticalDays
    };
  }

  if (
    params.standing !== CHAPTER_FEE_STANDING.DELINQUENT ||
    !params.oldestOverdueDate
  ) {
    return {
      recommendedAction: FINANCE_RECOMMENDED_ACTION.NONE,
      reasonCodes: [FINANCE_REASON_CODE.NO_ACTIVE_OBLIGATIONS],
      manualReviewRequired: false,
      graceDays,
      criticalDays
    };
  }

  const ageDays = Math.floor(
    (now.getTime() - params.oldestOverdueDate.getTime()) / 86400000
  );

  if (ageDays >= criticalDays || params.overdueNetUnpaidMinor >= criticalOverdueMinor) {
    return {
      recommendedAction: FINANCE_RECOMMENDED_ACTION.SUSPEND_REVIEW,
      reasonCodes: [FINANCE_REASON_CODE.OVERDUE_CRITICAL],
      manualReviewRequired: true,
      graceDays,
      criticalDays
    };
  }

  if (ageDays >= graceDays) {
    return {
      recommendedAction: FINANCE_RECOMMENDED_ACTION.RESTRICT,
      reasonCodes: [FINANCE_REASON_CODE.OVERDUE_GRACE],
      manualReviewRequired: true,
      graceDays,
      criticalDays
    };
  }

  return {
    recommendedAction: FINANCE_RECOMMENDED_ACTION.WARN,
    reasonCodes: [FINANCE_REASON_CODE.OVERDUE_GRACE],
    manualReviewRequired: false,
    graceDays,
    criticalDays
  };
}
