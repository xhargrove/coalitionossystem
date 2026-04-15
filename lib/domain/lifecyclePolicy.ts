import {
  CHAPTER_FEE_STANDING,
  FINANCE_RECOMMENDED_ACTION,
  type ChapterFeeStanding,
  type FinanceReasonCode,
  type FinanceRecommendedAction
} from "@/lib/domain/financeSemantics";
import { CHAPTER_STATUS, type ChapterStatus } from "@/lib/domain/status";

export const LIFECYCLE_POLICY_STATE = {
  INFORMATIONAL: "informational",
  RESTRICTION_ELIGIBLE: "restriction_eligible",
  SUSPENSION_REVIEW_ELIGIBLE: "suspension_review_eligible",
  BLOCKED: "blocked"
} as const;

export type LifecyclePolicyState =
  (typeof LIFECYCLE_POLICY_STATE)[keyof typeof LIFECYCLE_POLICY_STATE];

export const LIFECYCLE_POLICY_ACTION = {
  NO_ACTION: "no_action",
  APPLY_RESTRICTION: "apply_restriction",
  ESCALATE_SUSPENSION_REVIEW: "escalate_suspension_review",
  REJECT_RECOMMENDATION: "reject_recommendation",
  CLEAR_FINANCE_RESTRICTION: "clear_finance_restriction"
} as const;

export type LifecyclePolicyAction =
  (typeof LIFECYCLE_POLICY_ACTION)[keyof typeof LIFECYCLE_POLICY_ACTION];

export const LIFECYCLE_POLICY_REASON = {
  ARCHIVED_BLOCKED: "archived_blocked",
  OVERRIDE_ACTIVE: "override_active",
  GOOD_STANDING: "good_standing",
  AT_RISK_WARNING: "at_risk_warning",
  DELINQUENT_RESTRICT: "delinquent_restrict",
  DELINQUENT_SUSPEND_REVIEW: "delinquent_suspend_review",
  CHAPTER_ALREADY_RESTRICTED: "chapter_already_restricted",
  CHAPTER_ALREADY_SUSPENDED: "chapter_already_suspended",
  CHAPTER_NOT_FINANCE_RESTRICTED: "chapter_not_finance_restricted"
} as const;

export type LifecyclePolicyReason =
  (typeof LIFECYCLE_POLICY_REASON)[keyof typeof LIFECYCLE_POLICY_REASON];

export type LifecyclePolicyInput = {
  chapterStatus: ChapterStatus;
  standing: ChapterFeeStanding;
  readinessAction: FinanceRecommendedAction;
  readinessReasonCodes: FinanceReasonCode[];
  financeRestrictionActive: boolean;
  overrideActive: boolean;
};

export type LifecyclePolicyEvaluation = {
  state: LifecyclePolicyState;
  recommendedAction: LifecyclePolicyAction;
  allowedActions: LifecyclePolicyAction[];
  policyReasonCodes: LifecyclePolicyReason[];
  manualReviewRequired: boolean;
  overrideAllowed: boolean;
  informationalOnly: boolean;
};

export function evaluateLifecyclePolicy(
  input: LifecyclePolicyInput
): LifecyclePolicyEvaluation {
  if (input.chapterStatus === CHAPTER_STATUS.ARCHIVED) {
    return {
      state: LIFECYCLE_POLICY_STATE.BLOCKED,
      recommendedAction: LIFECYCLE_POLICY_ACTION.NO_ACTION,
      allowedActions: [LIFECYCLE_POLICY_ACTION.NO_ACTION],
      policyReasonCodes: [LIFECYCLE_POLICY_REASON.ARCHIVED_BLOCKED],
      manualReviewRequired: false,
      overrideAllowed: false,
      informationalOnly: true
    };
  }

  if (input.overrideActive) {
    return {
      state: LIFECYCLE_POLICY_STATE.INFORMATIONAL,
      recommendedAction: LIFECYCLE_POLICY_ACTION.NO_ACTION,
      allowedActions: [LIFECYCLE_POLICY_ACTION.NO_ACTION, LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION],
      policyReasonCodes: [LIFECYCLE_POLICY_REASON.OVERRIDE_ACTIVE],
      manualReviewRequired: true,
      overrideAllowed: true,
      informationalOnly: true
    };
  }

  if (
    input.standing === CHAPTER_FEE_STANDING.GOOD ||
    input.standing === CHAPTER_FEE_STANDING.UNKNOWN
  ) {
    const canClear =
      input.financeRestrictionActive && input.chapterStatus === CHAPTER_STATUS.RESTRICTED;
    return {
      state: LIFECYCLE_POLICY_STATE.INFORMATIONAL,
      recommendedAction: LIFECYCLE_POLICY_ACTION.NO_ACTION,
      allowedActions: canClear
        ? [LIFECYCLE_POLICY_ACTION.NO_ACTION, LIFECYCLE_POLICY_ACTION.CLEAR_FINANCE_RESTRICTION]
        : [LIFECYCLE_POLICY_ACTION.NO_ACTION],
      policyReasonCodes: [LIFECYCLE_POLICY_REASON.GOOD_STANDING],
      manualReviewRequired: false,
      overrideAllowed: true,
      informationalOnly: true
    };
  }

  if (
    input.standing === CHAPTER_FEE_STANDING.AT_RISK ||
    input.readinessAction === FINANCE_RECOMMENDED_ACTION.WARN
  ) {
    return {
      state: LIFECYCLE_POLICY_STATE.INFORMATIONAL,
      recommendedAction: LIFECYCLE_POLICY_ACTION.NO_ACTION,
      allowedActions: [LIFECYCLE_POLICY_ACTION.NO_ACTION, LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION],
      policyReasonCodes: [LIFECYCLE_POLICY_REASON.AT_RISK_WARNING],
      manualReviewRequired: false,
      overrideAllowed: true,
      informationalOnly: true
    };
  }

  if (
    input.standing === CHAPTER_FEE_STANDING.DELINQUENT &&
    input.readinessAction === FINANCE_RECOMMENDED_ACTION.SUSPEND_REVIEW
  ) {
    const alreadySuspended = input.chapterStatus === CHAPTER_STATUS.SUSPENDED;
    return {
      state: LIFECYCLE_POLICY_STATE.SUSPENSION_REVIEW_ELIGIBLE,
      recommendedAction: LIFECYCLE_POLICY_ACTION.ESCALATE_SUSPENSION_REVIEW,
      allowedActions: alreadySuspended
        ? [LIFECYCLE_POLICY_ACTION.NO_ACTION, LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION]
        : [LIFECYCLE_POLICY_ACTION.ESCALATE_SUSPENSION_REVIEW, LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION],
      policyReasonCodes: alreadySuspended
        ? [LIFECYCLE_POLICY_REASON.CHAPTER_ALREADY_SUSPENDED]
        : [LIFECYCLE_POLICY_REASON.DELINQUENT_SUSPEND_REVIEW],
      manualReviewRequired: true,
      overrideAllowed: true,
      informationalOnly: false
    };
  }

  const alreadyRestricted = input.chapterStatus === CHAPTER_STATUS.RESTRICTED;
  return {
    state: LIFECYCLE_POLICY_STATE.RESTRICTION_ELIGIBLE,
    recommendedAction: LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION,
    allowedActions: alreadyRestricted
      ? [LIFECYCLE_POLICY_ACTION.NO_ACTION, LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION]
      : [LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION, LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION],
    policyReasonCodes: alreadyRestricted
      ? [LIFECYCLE_POLICY_REASON.CHAPTER_ALREADY_RESTRICTED]
      : [LIFECYCLE_POLICY_REASON.DELINQUENT_RESTRICT],
    manualReviewRequired: true,
    overrideAllowed: true,
    informationalOnly: false
  };
}
