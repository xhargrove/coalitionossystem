import { describe, expect, it } from "vitest";
import {
  evaluateLifecyclePolicy,
  LIFECYCLE_POLICY_ACTION,
  LIFECYCLE_POLICY_STATE
} from "@/lib/domain/lifecyclePolicy";
import { CHAPTER_FEE_STANDING, FINANCE_RECOMMENDED_ACTION } from "@/lib/domain/financeSemantics";
import { CHAPTER_STATUS } from "@/lib/domain/status";
import { hasPermission } from "@/lib/domain/permissions";
import { ROLE } from "@/lib/domain/roles";

describe("lifecycle policy evaluation semantics", () => {
  it("returns informational state for at_risk warning", () => {
    const result = evaluateLifecyclePolicy({
      chapterStatus: CHAPTER_STATUS.ACTIVE,
      standing: CHAPTER_FEE_STANDING.AT_RISK,
      readinessAction: FINANCE_RECOMMENDED_ACTION.WARN,
      readinessReasonCodes: [],
      financeRestrictionActive: false,
      overrideActive: false
    });
    expect(result.state).toBe(LIFECYCLE_POLICY_STATE.INFORMATIONAL);
    expect(result.informationalOnly).toBe(true);
    expect(result.allowedActions).toContain(LIFECYCLE_POLICY_ACTION.NO_ACTION);
  });

  it("returns restriction-eligible for delinquent restrict recommendation", () => {
    const result = evaluateLifecyclePolicy({
      chapterStatus: CHAPTER_STATUS.ACTIVE,
      standing: CHAPTER_FEE_STANDING.DELINQUENT,
      readinessAction: FINANCE_RECOMMENDED_ACTION.RESTRICT,
      readinessReasonCodes: [],
      financeRestrictionActive: false,
      overrideActive: false
    });
    expect(result.state).toBe(LIFECYCLE_POLICY_STATE.RESTRICTION_ELIGIBLE);
    expect(result.recommendedAction).toBe(LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION);
    expect(result.manualReviewRequired).toBe(true);
  });

  it("returns suspension-review-eligible for critical delinquency", () => {
    const result = evaluateLifecyclePolicy({
      chapterStatus: CHAPTER_STATUS.RESTRICTED,
      standing: CHAPTER_FEE_STANDING.DELINQUENT,
      readinessAction: FINANCE_RECOMMENDED_ACTION.SUSPEND_REVIEW,
      readinessReasonCodes: [],
      financeRestrictionActive: true,
      overrideActive: false
    });
    expect(result.state).toBe(LIFECYCLE_POLICY_STATE.SUSPENSION_REVIEW_ELIGIBLE);
    expect(result.recommendedAction).toBe(LIFECYCLE_POLICY_ACTION.ESCALATE_SUSPENSION_REVIEW);
    expect(result.manualReviewRequired).toBe(true);
  });

  it("blocks policy actions for archived chapters", () => {
    const result = evaluateLifecyclePolicy({
      chapterStatus: CHAPTER_STATUS.ARCHIVED,
      standing: CHAPTER_FEE_STANDING.DELINQUENT,
      readinessAction: FINANCE_RECOMMENDED_ACTION.SUSPEND_REVIEW,
      readinessReasonCodes: [],
      financeRestrictionActive: false,
      overrideActive: false
    });
    expect(result.state).toBe(LIFECYCLE_POLICY_STATE.BLOCKED);
    expect(result.allowedActions).toEqual([LIFECYCLE_POLICY_ACTION.NO_ACTION]);
  });

  it("keeps recommendation informational when override is active", () => {
    const result = evaluateLifecyclePolicy({
      chapterStatus: CHAPTER_STATUS.ACTIVE,
      standing: CHAPTER_FEE_STANDING.DELINQUENT,
      readinessAction: FINANCE_RECOMMENDED_ACTION.RESTRICT,
      readinessReasonCodes: [],
      financeRestrictionActive: false,
      overrideActive: true
    });
    expect(result.state).toBe(LIFECYCLE_POLICY_STATE.INFORMATIONAL);
    expect(result.recommendedAction).toBe(LIFECYCLE_POLICY_ACTION.NO_ACTION);
  });
});

describe("lifecycle policy permissions", () => {
  it("hq_admin can apply lifecycle policy actions", () => {
    expect(hasPermission(ROLE.HQ_ADMIN, "lifecycle.policy.apply")).toBe(true);
  });

  it("finance_admin cannot apply lifecycle policy actions", () => {
    expect(hasPermission(ROLE.FINANCE_ADMIN, "lifecycle.policy.apply")).toBe(false);
  });

  it("chapter roles cannot manage overrides", () => {
    expect(hasPermission(ROLE.CHAPTER_HEAD, "lifecycle.override.manage")).toBe(false);
  });
});
