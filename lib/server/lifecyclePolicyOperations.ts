import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { findHqPermission, loadUserContext, type UserContext } from "@/lib/auth/context";
import {
  evaluateLifecyclePolicy,
  LIFECYCLE_POLICY_ACTION,
  type LifecyclePolicyAction
} from "@/lib/domain/lifecyclePolicy";
import { canTransitionChapterStatus } from "@/lib/domain/chapterLifecycle";
import { CHAPTER_STATUS, type ChapterStatus } from "@/lib/domain/status";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import {
  getChapterFinanceSnapshot,
  listChapterFinanceStandingSnapshots
} from "@/lib/server/financeOperations";
import {
  lifecyclePolicyActionSchema,
  lifecyclePolicyOverrideClearSchema,
  lifecyclePolicyOverrideSchema
} from "@/lib/validation/lifecyclePolicy";

type Supabase = ReturnType<typeof getSupabaseServerClient>;

async function requireContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

function requireHqPermission(context: UserContext, permission: Parameters<typeof findHqPermission>[1]) {
  if (!findHqPermission(context, permission)) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
}

async function loadChapterForPolicy(supabase: Supabase, chapterId: string) {
  const { data, error } = await supabase
    .from("chapters")
    .select("id, name, status")
    .eq("id", chapterId)
    .maybeSingle();
  if (error) {
    throw new ChapterOperationError(error.message, 500, "chapter_load_failed");
  }
  if (!data) {
    throw new ChapterOperationError("Chapter not found", 404, "not_found");
  }
  return data as { id: string; name: string; status: ChapterStatus };
}

async function getActiveOverride(supabase: Supabase, chapterId: string) {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("lifecycle_policy_overrides")
    .select("*")
    .eq("chapter_id", chapterId)
    .eq("active", true)
    .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new ChapterOperationError(error.message, 500, "override_load_failed");
  }
  return data;
}

async function getPolicyState(supabase: Supabase, chapterId: string) {
  const { data, error } = await supabase
    .from("lifecycle_policy_chapter_state")
    .select("*")
    .eq("chapter_id", chapterId)
    .maybeSingle();
  if (error) {
    throw new ChapterOperationError(error.message, 500, "policy_state_load_failed");
  }
  return (
    data ?? {
      chapter_id: chapterId,
      finance_restriction_active: false,
      last_applied_action: null
    }
  );
}

async function insertPolicyEvent(
  supabase: Supabase,
  params: {
    chapterId: string;
    eventType:
      | "policy_evaluated"
      | "policy_action_applied"
      | "policy_action_rejected"
      | "policy_action_blocked"
      | "override_created"
      | "override_cleared";
    actorUserId: string;
    payload: Record<string, unknown>;
    evaluationId?: string | null;
    overrideId?: string | null;
  }
) {
  const { error } = await supabase.from("lifecycle_policy_events").insert({
    chapter_id: params.chapterId,
    event_type: params.eventType,
    actor_user_id: params.actorUserId,
    payload: params.payload,
    evaluation_id: params.evaluationId ?? null,
    override_id: params.overrideId ?? null
  });
  if (error) {
    throw new ChapterOperationError(error.message, 500, "audit_event_failed");
  }
}

export async function evaluateChapterLifecyclePolicy(chapterId: string, persist = true) {
  const context = await requireContext();
  requireHqPermission(context, "lifecycle.policy.evaluate");
  const supabase = getSupabaseServerClient();
  const chapter = await loadChapterForPolicy(supabase, chapterId);
  const snapshot = await getChapterFinanceSnapshot(chapterId);
  const override = await getActiveOverride(supabase, chapterId);
  const policyState = await getPolicyState(supabase, chapterId);

  const evaluation = evaluateLifecyclePolicy({
    chapterStatus: chapter.status,
    standing: snapshot.standing,
    readinessAction: snapshot.restrictionReadiness.recommendedAction,
    readinessReasonCodes: snapshot.restrictionReadiness.reasonCodes,
    financeRestrictionActive: Boolean(policyState.finance_restriction_active),
    overrideActive: Boolean(override)
  });

  let evaluationId: string | null = null;
  if (persist) {
    const { data, error } = await supabase
      .from("lifecycle_policy_evaluations")
      .insert({
        chapter_id: chapterId,
        standing: snapshot.standing,
        readiness_action: snapshot.restrictionReadiness.recommendedAction,
        policy_state: evaluation.state,
        recommended_action: evaluation.recommendedAction,
        allowed_actions: evaluation.allowedActions,
        reason_codes: evaluation.policyReasonCodes,
        manual_review_required: evaluation.manualReviewRequired,
        override_allowed: evaluation.overrideAllowed,
        informational_only: evaluation.informationalOnly,
        snapshot_payload: {
          finance: snapshot.metrics,
          restrictionReadiness: snapshot.restrictionReadiness
        },
        created_by: context.userId
      })
      .select("id")
      .single();
    if (error || !data) {
      throw new ChapterOperationError(error?.message ?? "Evaluation insert failed", 500, "eval_persist_failed");
    }
    evaluationId = data.id as string;
    await insertPolicyEvent(supabase, {
      chapterId,
      eventType: "policy_evaluated",
      actorUserId: context.userId,
      evaluationId,
      payload: {
        state: evaluation.state,
        recommendedAction: evaluation.recommendedAction,
        reasonCodes: evaluation.policyReasonCodes
      }
    });
  }

  return {
    chapter,
    snapshot,
    evaluation,
    evaluationId,
    override: override
      ? {
          id: override.id as string,
          reasonCode: override.reason_code as string,
          expiresAt: override.expires_at as string | null
        }
      : null
  };
}

function resolveTargetStatus(action: LifecyclePolicyAction): ChapterStatus | null {
  if (action === LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION) return CHAPTER_STATUS.RESTRICTED;
  if (action === LIFECYCLE_POLICY_ACTION.CLEAR_FINANCE_RESTRICTION) return CHAPTER_STATUS.ACTIVE;
  return null;
}

export async function applyLifecyclePolicyAction(raw: unknown) {
  const parsed = lifecyclePolicyActionSchema.parse(raw);
  const context = await requireContext();
  requireHqPermission(context, "lifecycle.policy.apply");
  const supabase = getSupabaseServerClient();
  const chapter = await loadChapterForPolicy(supabase, parsed.chapterId);
  const policyEval = await evaluateChapterLifecyclePolicy(parsed.chapterId, true);
  const evaluationId = policyEval.evaluationId;

  if (!policyEval.evaluation.allowedActions.includes(parsed.action)) {
    await insertPolicyEvent(supabase, {
      chapterId: parsed.chapterId,
      eventType: "policy_action_blocked",
      actorUserId: context.userId,
      evaluationId,
      payload: {
        attemptedAction: parsed.action,
        allowedActions: policyEval.evaluation.allowedActions,
        notes: parsed.notes ?? null
      }
    });
    throw new ChapterOperationError("Action is not allowed by policy evaluation", 409, "action_blocked");
  }

  if (
    parsed.action === LIFECYCLE_POLICY_ACTION.NO_ACTION ||
    parsed.action === LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION ||
    parsed.action === LIFECYCLE_POLICY_ACTION.ESCALATE_SUSPENSION_REVIEW
  ) {
    await insertPolicyEvent(supabase, {
      chapterId: parsed.chapterId,
      eventType:
        parsed.action === LIFECYCLE_POLICY_ACTION.REJECT_RECOMMENDATION
          ? "policy_action_rejected"
          : "policy_action_applied",
      actorUserId: context.userId,
      evaluationId,
      payload: { action: parsed.action, notes: parsed.notes ?? null }
    });
    return { ok: true as const, action: parsed.action, statusMutated: false };
  }

  const nextStatus = resolveTargetStatus(parsed.action);
  if (!nextStatus) {
    throw new ChapterOperationError("Unsupported action", 400, "invalid_action");
  }

  if (!canTransitionChapterStatus(chapter.status, nextStatus)) {
    await insertPolicyEvent(supabase, {
      chapterId: parsed.chapterId,
      eventType: "policy_action_blocked",
      actorUserId: context.userId,
      evaluationId,
      payload: {
        action: parsed.action,
        fromStatus: chapter.status,
        toStatus: nextStatus,
        reason: "invalid_transition"
      }
    });
    throw new ChapterOperationError("Policy action would violate chapter transition rules", 409, "invalid_transition");
  }

  const { error: chapterErr } = await supabase
    .from("chapters")
    .update({ status: nextStatus })
    .eq("id", parsed.chapterId);
  if (chapterErr) {
    throw new ChapterOperationError(chapterErr.message, 400, "status_update_failed");
  }

  if (
    parsed.action === LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION ||
    parsed.action === LIFECYCLE_POLICY_ACTION.CLEAR_FINANCE_RESTRICTION
  ) {
    const { error: policyStateErr } = await supabase.from("lifecycle_policy_chapter_state").upsert({
      chapter_id: parsed.chapterId,
      finance_restriction_active: parsed.action === LIFECYCLE_POLICY_ACTION.APPLY_RESTRICTION,
      last_applied_action: parsed.action,
      updated_by: context.userId,
      updated_at: new Date().toISOString()
    });
    if (policyStateErr) {
      throw new ChapterOperationError(policyStateErr.message, 500, "policy_state_failed");
    }
  }

  await insertPolicyEvent(supabase, {
    chapterId: parsed.chapterId,
    eventType: "policy_action_applied",
    actorUserId: context.userId,
    evaluationId,
    payload: {
      action: parsed.action,
      fromStatus: chapter.status,
      toStatus: nextStatus,
      notes: parsed.notes ?? null
    }
  });

  return { ok: true as const, action: parsed.action, statusMutated: true, nextStatus };
}

export async function createLifecycleOverride(raw: unknown) {
  const parsed = lifecyclePolicyOverrideSchema.parse(raw);
  const context = await requireContext();
  requireHqPermission(context, "lifecycle.override.manage");
  const supabase = getSupabaseServerClient();
  await loadChapterForPolicy(supabase, parsed.chapterId);

  const { data, error } = await supabase
    .from("lifecycle_policy_overrides")
    .insert({
      chapter_id: parsed.chapterId,
      reason_code: parsed.reasonCode,
      notes: parsed.notes ?? null,
      active: true,
      created_by: context.userId,
      expires_at: parsed.expiresAt ?? null
    })
    .select("id")
    .single();
  if (error || !data) {
    throw new ChapterOperationError(error?.message ?? "Override failed", 400, "override_failed");
  }

  await insertPolicyEvent(supabase, {
    chapterId: parsed.chapterId,
    eventType: "override_created",
    actorUserId: context.userId,
    overrideId: data.id as string,
    payload: {
      reasonCode: parsed.reasonCode,
      notes: parsed.notes ?? null,
      expiresAt: parsed.expiresAt ?? null
    }
  });

  return { id: data.id as string };
}

export async function clearLifecycleOverride(raw: unknown) {
  const parsed = lifecyclePolicyOverrideClearSchema.parse(raw);
  const context = await requireContext();
  requireHqPermission(context, "lifecycle.override.manage");
  const supabase = getSupabaseServerClient();

  const active = await getActiveOverride(supabase, parsed.chapterId);
  if (!active) {
    throw new ChapterOperationError("No active override for chapter", 404, "override_not_found");
  }

  const { error } = await supabase
    .from("lifecycle_policy_overrides")
    .update({ active: false })
    .eq("id", active.id);
  if (error) {
    throw new ChapterOperationError(error.message, 400, "override_clear_failed");
  }

  await insertPolicyEvent(supabase, {
    chapterId: parsed.chapterId,
    eventType: "override_cleared",
    actorUserId: context.userId,
    overrideId: active.id as string,
    payload: { notes: parsed.notes ?? null }
  });

  return { ok: true as const };
}

export async function listLifecyclePolicyQueue() {
  const context = await requireContext();
  requireHqPermission(context, "lifecycle.policy.view");
  const supabase = getSupabaseServerClient();
  const snapshots = await listChapterFinanceStandingSnapshots();
  const queue = [];

  for (const row of snapshots) {
    const chapterId = row.chapter.id;
    const chapter = await loadChapterForPolicy(supabase, chapterId);
    const override = await getActiveOverride(supabase, chapterId);
    const policyState = await getPolicyState(supabase, chapterId);
    const evaluation = evaluateLifecyclePolicy({
      chapterStatus: chapter.status,
      standing: row.standing,
      readinessAction: row.restrictionReadiness.recommendedAction,
      readinessReasonCodes: row.restrictionReadiness.reasonCodes,
      financeRestrictionActive: Boolean(policyState.finance_restriction_active),
      overrideActive: Boolean(override)
    });
    queue.push({
      chapter,
      standing: row.standing,
      restrictionReadiness: row.restrictionReadiness,
      policy: evaluation,
      override: override
        ? {
            id: override.id as string,
            reasonCode: override.reason_code as string,
            expiresAt: override.expires_at as string | null
          }
        : null
    });
  }

  return queue;
}

export async function listLifecyclePolicyAudit(chapterId?: string, limit = 200) {
  const context = await requireContext();
  requireHqPermission(context, "lifecycle.audit.view");
  const supabase = getSupabaseServerClient();
  let query = supabase
    .from("lifecycle_policy_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (chapterId) {
    query = query.eq("chapter_id", chapterId);
  }
  const { data, error } = await query;
  if (error) {
    throw new ChapterOperationError(error.message, 500, "audit_list_failed");
  }
  return data ?? [];
}
