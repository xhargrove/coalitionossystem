import { z } from "zod";
import { LIFECYCLE_POLICY_ACTION } from "@/lib/domain/lifecyclePolicy";

export const lifecyclePolicyActionSchema = z.object({
  chapterId: z.string().uuid(),
  action: z.enum([
    LIFECYCLE_POLICY_ACTION.NO_ACTION,
    LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION,
    LIFECYCLE_POLICY_ACTION.ESCALATE_SUSPENSION_REVIEW,
    LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION,
    LIFECYCLE_POLICY_ACTION.CLEAR_FINANCE_RESTRICTION
  ]),
  notes: z.string().max(2000).optional()
});

export const lifecyclePolicyOverrideSchema = z.object({
  chapterId: z.string().uuid(),
  reasonCode: z.string().min(2).max(120),
  notes: z.string().max(2000).optional(),
  expiresAt: z.string().datetime({ offset: true }).optional()
});

export const lifecyclePolicyOverrideClearSchema = z.object({
  chapterId: z.string().uuid(),
  notes: z.string().max(2000).optional()
});
