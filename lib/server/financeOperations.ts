import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import {
  findChapterFinanceRead,
  findHqPermission,
  loadUserContext,
  type UserContext
} from "@/lib/auth/context";
import { getChapterOperationalSemantics } from "@/lib/domain/chapterLifecycle";
import {
  deriveObligationStatusFromAmounts,
  assertAllocationTotals
} from "@/lib/domain/financeDerived";
import {
  CHAPTER_FEE_STANDING,
  deriveChapterFeeStanding,
  deriveRestrictionReadiness,
  FINANCIAL_EVENT_TYPE,
  FEE_OBLIGATION_STATUS,
  type FinanceReasonCode,
  type FinanceRecommendedAction,
  type FeeObligationStatus
} from "@/lib/domain/financeSemantics";
import { CHAPTER_STATUS, type ChapterStatus } from "@/lib/domain/status";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import {
  feeObligationCreateSchema,
  feePlanCreateSchema,
  obligationWaiveSchema,
  paymentRecordSchema
} from "@/lib/validation/finance";

type Supabase = ReturnType<typeof getSupabaseServerClient>;
type ObligationRow = {
  id: string;
  chapter_id: string;
  due_at: string;
  amount_minor: number;
  currency: string;
  waived_amount_minor: number;
  status: string;
  billing_period_start: string;
  billing_period_end: string;
};

type PaymentRow = {
  id: string;
  chapter_id: string;
  amount_minor: number;
  currency: string;
  received_at: string;
};

async function requireContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

async function loadChapter(supabase: Supabase, chapterId: string) {
  const { data, error } = await supabase
    .from("chapters")
    .select("id, status, name")
    .eq("id", chapterId)
    .maybeSingle();

  if (error) {
    throw new ChapterOperationError(error.message, 500, "load_failed");
  }
  if (!data) {
    throw new ChapterOperationError("Chapter not found", 404, "not_found");
  }
  return data as { id: string; status: ChapterStatus; name: string };
}

function getStartOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

async function getPaidMinorByObligationIds(
  supabase: Supabase,
  obligationIds: string[]
): Promise<Map<string, number>> {
  if (obligationIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from("payment_allocations")
    .select("obligation_id, amount_minor")
    .in("obligation_id", obligationIds);

  if (error) {
    throw new ChapterOperationError(error.message, 500, "alloc_query_failed");
  }

  const map = new Map<string, number>();
  for (const row of data ?? []) {
    const id = row.obligation_id as string;
    map.set(id, (map.get(id) ?? 0) + Number(row.amount_minor));
  }
  return map;
}

async function insertFinancialEvent(
  supabase: Supabase,
  params: {
    chapterId: string;
    userId: string;
    eventType: string;
    payload: Record<string, unknown>;
    relatedObligationId?: string | null;
    relatedPaymentId?: string | null;
  }
) {
  const { error } = await supabase.from("financial_events").insert({
    chapter_id: params.chapterId,
    actor_user_id: params.userId,
    event_type: params.eventType,
    payload: params.payload,
    related_obligation_id: params.relatedObligationId ?? null,
    related_payment_id: params.relatedPaymentId ?? null
  });
  if (error) {
    throw new ChapterOperationError(
      `Financial event log failed: ${error.message}`,
      500,
      "event_log_failed"
    );
  }
}

function statusFromRow(row: {
  status: string;
  amount_minor: number;
  waived_amount_minor: number;
}): FeeObligationStatus {
  return row.status as FeeObligationStatus;
}

async function recalcObligationRow(
  supabase: Supabase,
  obligationId: string,
  context: { userId: string }
): Promise<{ statusBefore: FeeObligationStatus; statusAfter: FeeObligationStatus }> {
  const { data: row, error } = await supabase
    .from("fee_obligations")
    .select("*")
    .eq("id", obligationId)
    .single();

  if (error || !row) {
    throw new ChapterOperationError("Obligation not found", 404, "not_found");
  }

  const paidMap = await getPaidMinorByObligationIds(supabase, [obligationId]);
  const paidMinor = paidMap.get(obligationId) ?? 0;
  const voided = row.status === FEE_OBLIGATION_STATUS.VOIDED;

  const next = deriveObligationStatusFromAmounts({
    amountMinor: Number(row.amount_minor),
    paidMinor,
    waivedMinor: Number(row.waived_amount_minor),
    voided
  });

  const statusBefore = statusFromRow(row);
  if (next === statusBefore) {
    return { statusBefore, statusAfter: next };
  }

  const { error: upErr } = await supabase
    .from("fee_obligations")
    .update({
      status: next,
      version: Number(row.version) + 1
    })
    .eq("id", obligationId);

  if (upErr) {
    throw new ChapterOperationError(upErr.message, 500, "obligation_update_failed");
  }

  await insertFinancialEvent(supabase, {
    chapterId: row.chapter_id as string,
    userId: context.userId,
    eventType: FINANCIAL_EVENT_TYPE.OBLIGATION_STATUS_CHANGED,
    payload: {
      obligationId,
      from: statusBefore,
      to: next
    },
    relatedObligationId: obligationId
  });

  return { statusBefore, statusAfter: next };
}

export async function createFeePlan(raw: unknown) {
  const parsed = feePlanCreateSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "finance.fee_plan.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data, error } = await supabase
    .from("fee_plans")
    .insert({
      name: parsed.name,
      description: parsed.description ?? null,
      amount_minor: parsed.amountMinor,
      currency: parsed.currency,
      cadence: parsed.cadence,
      active: true
    })
    .select("id")
    .single();

  if (error) {
    throw new ChapterOperationError(error.message, 400, "create_failed");
  }
  return data;
}

export async function createFeeObligation(raw: unknown) {
  const parsed = feeObligationCreateSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "finance.obligation.create")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const chapter = await loadChapter(supabase, parsed.chapterId);

  if (chapter.status === CHAPTER_STATUS.ARCHIVED) {
    throw new ChapterOperationError(
      "Cannot create obligations for an archived chapter",
      400,
      "chapter_archived"
    );
  }

  const start = new Date(parsed.billingPeriodStart);
  const end = new Date(parsed.billingPeriodEnd);
  if (end < start) {
    throw new ChapterOperationError("Invalid billing period", 400, "invalid_period");
  }

  const initialStatus = deriveObligationStatusFromAmounts({
    amountMinor: parsed.amountMinor,
    paidMinor: 0,
    waivedMinor: 0,
    voided: false
  });

  const { data, error } = await supabase
    .from("fee_obligations")
    .insert({
      chapter_id: parsed.chapterId,
      fee_plan_id: parsed.feePlanId ?? null,
      billing_period_start: parsed.billingPeriodStart,
      billing_period_end: parsed.billingPeriodEnd,
      due_at: parsed.dueAt,
      amount_minor: parsed.amountMinor,
      currency: parsed.currency,
      waived_amount_minor: 0,
      status: initialStatus,
      created_by: context.userId
    })
    .select("*")
    .single();

  if (error) {
    throw new ChapterOperationError(error.message, 400, "create_failed");
  }

  await insertFinancialEvent(supabase, {
    chapterId: parsed.chapterId,
    userId: context.userId,
    eventType: FINANCIAL_EVENT_TYPE.OBLIGATION_CREATED,
    payload: {
      obligationId: data.id,
      amountMinor: parsed.amountMinor,
      dueAt: parsed.dueAt,
      billingPeriodStart: parsed.billingPeriodStart,
      billingPeriodEnd: parsed.billingPeriodEnd
    },
    relatedObligationId: data.id as string
  });

  return data;
}

export async function recordPayment(raw: unknown) {
  const parsed = paymentRecordSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "finance.payment.record")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  assertAllocationTotals({
    paymentAmountMinor: parsed.amountMinor,
    allocationSumMinor: parsed.allocations.reduce((s, a) => s + a.amountMinor, 0)
  });

  const chapter = await loadChapter(supabase, parsed.chapterId);
  if (chapter.status === CHAPTER_STATUS.ARCHIVED) {
    throw new ChapterOperationError(
      "Cannot record payments for an archived chapter",
      400,
      "chapter_archived"
    );
  }

  const { data, error } = await supabase.rpc("record_finance_payment_atomic", {
    p_chapter_id: parsed.chapterId,
    p_amount_minor: parsed.amountMinor,
    p_currency: parsed.currency,
    p_received_at: parsed.receivedAt,
    p_method: parsed.method,
    p_reference_note: parsed.referenceNote ?? null,
    p_actor_user_id: context.userId,
    p_allocations: parsed.allocations
  });

  if (error) {
    throw new ChapterOperationError(
      `Atomic payment failed: ${error.message}`,
      400,
      "payment_atomic_failed"
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  const paymentId = row?.payment_id as string | undefined;
  if (!paymentId) {
    throw new ChapterOperationError(
      "Atomic payment returned no payment id",
      500,
      "payment_atomic_invalid"
    );
  }

  return { paymentId };
}

export async function waiveObligation(obligationId: string, raw: unknown) {
  const parsed = obligationWaiveSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "finance.adjustment.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  if (parsed.waivedAmountMinor === 0) {
    throw new ChapterOperationError("Waived amount must be positive", 400, "invalid_waiver");
  }
  const supabase = getSupabaseServerClient();

  const { data: row, error } = await supabase
    .from("fee_obligations")
    .select("*")
    .eq("id", obligationId)
    .single();

  if (error || !row) {
    throw new ChapterOperationError("Obligation not found", 404, "not_found");
  }

  const chapter = await loadChapter(supabase, row.chapter_id as string);
  if (chapter.status === CHAPTER_STATUS.ARCHIVED) {
    throw new ChapterOperationError("Chapter is archived", 400, "chapter_archived");
  }

  if (
    row.status === FEE_OBLIGATION_STATUS.VOIDED ||
    row.status === FEE_OBLIGATION_STATUS.PAID
  ) {
    throw new ChapterOperationError("Invalid obligation state", 400, "invalid_state");
  }

  const amountMinor = Number(row.amount_minor);
  if (parsed.waivedAmountMinor > amountMinor) {
    throw new ChapterOperationError("Waived amount exceeds obligation", 400, "invalid_waiver");
  }

  const paidMap = await getPaidMinorByObligationIds(supabase, [obligationId]);
  const paidMinor = paidMap.get(obligationId) ?? 0;
  const statusBefore = statusFromRow(row);

  const nextStatus = deriveObligationStatusFromAmounts({
    amountMinor,
    paidMinor,
    waivedMinor: parsed.waivedAmountMinor,
    voided: false
  });

  const { error: upErr } = await supabase
    .from("fee_obligations")
    .update({
      waived_amount_minor: parsed.waivedAmountMinor,
      status: nextStatus,
      version: Number(row.version) + 1
    })
    .eq("id", obligationId);

  if (upErr) {
    throw new ChapterOperationError(upErr.message, 500, "update_failed");
  }

  const eventType =
    nextStatus === FEE_OBLIGATION_STATUS.WAIVED
      ? FINANCIAL_EVENT_TYPE.OBLIGATION_WAIVED
      : FINANCIAL_EVENT_TYPE.OBLIGATION_STATUS_CHANGED;

  await insertFinancialEvent(supabase, {
    chapterId: row.chapter_id as string,
    userId: context.userId,
    eventType,
    payload: {
      obligationId,
      waivedAmountMinor: parsed.waivedAmountMinor,
      from: statusBefore,
      to: nextStatus
    },
    relatedObligationId: obligationId
  });

  return { ok: true as const };
}

export async function voidObligation(obligationId: string) {
  const context = await requireContext();
  if (!findHqPermission(context, "finance.adjustment.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data: row, error } = await supabase
    .from("fee_obligations")
    .select("*")
    .eq("id", obligationId)
    .single();

  if (error || !row) {
    throw new ChapterOperationError("Obligation not found", 404, "not_found");
  }

  const chapter = await loadChapter(supabase, row.chapter_id as string);
  if (chapter.status === CHAPTER_STATUS.ARCHIVED) {
    throw new ChapterOperationError("Chapter is archived", 400, "chapter_archived");
  }

  if (
    row.status !== FEE_OBLIGATION_STATUS.OPEN &&
    row.status !== FEE_OBLIGATION_STATUS.PARTIALLY_PAID
  ) {
    throw new ChapterOperationError("Cannot void this obligation", 400, "invalid_state");
  }

  const paidMap = await getPaidMinorByObligationIds(supabase, [obligationId]);
  if ((paidMap.get(obligationId) ?? 0) > 0) {
    throw new ChapterOperationError(
      "Cannot void an obligation that has payment allocations",
      400,
      "has_payments"
    );
  }

  const statusBefore = statusFromRow(row);

  const { error: upErr } = await supabase
    .from("fee_obligations")
    .update({
      status: FEE_OBLIGATION_STATUS.VOIDED,
      version: Number(row.version) + 1
    })
    .eq("id", obligationId);

  if (upErr) {
    throw new ChapterOperationError(upErr.message, 500, "update_failed");
  }

  await insertFinancialEvent(supabase, {
    chapterId: row.chapter_id as string,
    userId: context.userId,
    eventType: FINANCIAL_EVENT_TYPE.OBLIGATION_VOIDED,
    payload: { obligationId, from: statusBefore },
    relatedObligationId: obligationId
  });

  return { ok: true as const };
}

async function listObligationRowsForChapter(supabase: Supabase, chapterId: string) {
  const { data, error } = await supabase
    .from("fee_obligations")
    .select("*")
    .eq("chapter_id", chapterId)
    .order("due_at", { ascending: true });

  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }
  return (data ?? []) as ObligationRow[];
}

async function listPaymentRowsForChapter(
  supabase: Supabase,
  chapterId: string,
  since?: Date
): Promise<PaymentRow[]> {
  let query = supabase
    .from("payment_records")
    .select("id, chapter_id, amount_minor, currency, received_at")
    .eq("chapter_id", chapterId)
    .order("received_at", { ascending: false });

  if (since) {
    query = query.gte("received_at", since.toISOString());
  }

  const { data, error } = await query;
  if (error) {
    throw new ChapterOperationError(error.message, 500, "payment_list_failed");
  }
  return (data ?? []) as PaymentRow[];
}

function buildFinanceSnapshotFromRows(params: {
  chapter: { id: string; name: string; status: ChapterStatus };
  obligations: ObligationRow[];
  paidByObligation: Map<string, number>;
  paymentsThisPeriodMinor: number;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const sem = getChapterOperationalSemantics(params.chapter.status);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  let openCount = 0;
  let dueCount = 0;
  let overdueCount = 0;
  let netUnpaidMinor = 0;
  let overdueNetUnpaidMinor = 0;
  let waivedMinor = 0;
  let voidedMinor = 0;
  let atRiskCount = 0;
  let oldestOverdueDate: Date | null = null;
  const triggeringObligationIds: string[] = [];

  const obligations = params.obligations.map((row) => {
    const paidMinor = params.paidByObligation.get(row.id) ?? 0;
    const amountMinor = Number(row.amount_minor);
    const waivedAmountMinor = Number(row.waived_amount_minor);
    const dueAt = new Date(row.due_at);
    const netDue = Math.max(0, amountMinor - waivedAmountMinor);
    const remainingMinor = Math.max(0, netDue - paidMinor);
    const status = row.status as FeeObligationStatus;

    if (status === FEE_OBLIGATION_STATUS.WAIVED) {
      waivedMinor += amountMinor;
    }
    if (status === FEE_OBLIGATION_STATUS.VOIDED) {
      voidedMinor += amountMinor;
    }
    if (
      status === FEE_OBLIGATION_STATUS.OPEN ||
      status === FEE_OBLIGATION_STATUS.PARTIALLY_PAID
    ) {
      openCount += 1;
      netUnpaidMinor += remainingMinor;
      if (dueAt.getTime() <= now.getTime()) {
        dueCount += 1;
        if (remainingMinor > 0) {
          triggeringObligationIds.push(row.id);
        }
      }
      if (dueAt.getTime() < startOfToday.getTime() && remainingMinor > 0) {
        overdueCount += 1;
        overdueNetUnpaidMinor += remainingMinor;
        if (!oldestOverdueDate || dueAt.getTime() < oldestOverdueDate.getTime()) {
          oldestOverdueDate = dueAt;
        }
      } else if (remainingMinor > 0) {
        const daysAhead = (dueAt.getTime() - now.getTime()) / 86400000;
        if (daysAhead >= 0 && daysAhead <= 7) {
          atRiskCount += 1;
        }
      }
    }

    return {
      ...row,
      paid_minor: paidMinor,
      remaining_minor: remainingMinor
    };
  });

  const standing = deriveChapterFeeStanding({
    chapterStatus: params.chapter.status,
    obligations: obligations.map((o) => ({
      status: o.status as FeeObligationStatus,
      dueAt: new Date(o.due_at),
      amountMinor: Number(o.amount_minor),
      paidMinor: Number(o.paid_minor),
      waivedMinor: Number(o.waived_amount_minor)
    }))
  });

  const readiness = deriveRestrictionReadiness({
    chapterStatus: params.chapter.status,
    standing,
    oldestOverdueDate,
    overdueCount,
    overdueNetUnpaidMinor,
    atRiskCount
  });

  const oldestOverdueMaybe = oldestOverdueDate as Date | null;
  const oldestOverdueIso = oldestOverdueMaybe
    ? oldestOverdueMaybe.toISOString()
    : null;

  return {
    chapter: {
      id: params.chapter.id,
      name: params.chapter.name,
      status: params.chapter.status,
      operational: sem.futureOperationalPosture
    },
    standing,
    standingLabel:
      standing === CHAPTER_FEE_STANDING.UNKNOWN
        ? "Unknown (chapter archived or insufficient data)"
        : standing,
    metrics: {
      openCount,
      dueCount,
      overdueCount,
      netUnpaidMinor,
      overdueNetUnpaidMinor,
      paidThisPeriodMinor: params.paymentsThisPeriodMinor,
      waivedMinor,
      voidedMinor,
      oldestOverdueDate: oldestOverdueIso
    },
    restrictionReadiness: {
      recommendedAction: readiness.recommendedAction as FinanceRecommendedAction,
      reasonCodes: readiness.reasonCodes as FinanceReasonCode[],
      triggeringObligationIds,
      oldestOverdueDate: oldestOverdueIso,
      netOverdueMinor: overdueNetUnpaidMinor,
      manualReviewRequired: readiness.manualReviewRequired,
      graceDays: readiness.graceDays,
      criticalDays: readiness.criticalDays
    },
    obligations,
    blockedMessage:
      sem.futureOperationalPosture === "closed"
        ? "This chapter is archived; financial activity is read-only."
        : sem.futureOperationalPosture === "blocked"
          ? "This chapter is suspended; coordinate with HQ before expecting operational changes."
          : null
  };
}

export async function listObligationsForHq(chapterId?: string) {
  const context = await requireContext();
  if (!findHqPermission(context, "finance.hq.view")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  let query = supabase
    .from("fee_obligations")
    .select("*, chapter:chapters(name)")
    .order("due_at", { ascending: false });

  if (chapterId) {
    query = query.eq("chapter_id", chapterId);
  }

  const { data, error } = await query;

  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }

  const rows = data ?? [];
  const ids = rows.map((r) => r.id as string);
  const paidMap = await getPaidMinorByObligationIds(supabase, ids);

  return rows.map((r) => ({
    ...r,
    paid_minor: paidMap.get(r.id as string) ?? 0
  }));
}

export async function listFinancialEventsForHq(chapterId?: string, limit = 100) {
  const context = await requireContext();
  if (!findHqPermission(context, "finance.history.view")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  let query = supabase
    .from("financial_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (chapterId) {
    query = query.eq("chapter_id", chapterId);
  }

  const { data, error } = await query;
  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }
  return data ?? [];
}

export async function getChapterFinanceSnapshot(chapterId: string) {
  const context = await requireContext();
  const hq = findHqPermission(context, "finance.standing.view");
  const chapterRead = !!findChapterFinanceRead(context, chapterId);

  if (!hq && !chapterRead) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const supabase = getSupabaseServerClient();
  const chapter = await loadChapter(supabase, chapterId);

  const obligations = await listObligationRowsForChapter(supabase, chapterId);
  const ids = obligations.map((r) => r.id as string);
  const paidMap = await getPaidMinorByObligationIds(supabase, ids);
  const paymentsSince = getStartOfUtcMonth(new Date());
  const periodPayments = await listPaymentRowsForChapter(supabase, chapterId, paymentsSince);
  const paymentsThisPeriodMinor = periodPayments.reduce(
    (sum, row) => sum + Number(row.amount_minor),
    0
  );

  const { data: events, error: evErr } = await supabase
    .from("financial_events")
    .select("id, event_type, payload, created_at, related_obligation_id, related_payment_id")
    .eq("chapter_id", chapterId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (evErr) {
    throw new ChapterOperationError(evErr.message, 500, "events_failed");
  }

  const snapshot = buildFinanceSnapshotFromRows({
    chapter,
    obligations,
    paidByObligation: paidMap,
    paymentsThisPeriodMinor
  });
  return { ...snapshot, events: events ?? [] };
}

export async function listChapterFinanceStandingSnapshots() {
  const context = await requireContext();
  if (!findHqPermission(context, "finance.restriction_readiness.view")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data: chapters, error: chapterErr } = await supabase
    .from("chapters")
    .select("id, name, status")
    .order("name", { ascending: true });
  if (chapterErr) {
    throw new ChapterOperationError(chapterErr.message, 500, "list_failed");
  }

  const snapshots = [];
  for (const chapter of chapters ?? []) {
    const obligations = await listObligationRowsForChapter(supabase, chapter.id as string);
    const obligationIds = obligations.map((r) => r.id);
    const paidMap = await getPaidMinorByObligationIds(supabase, obligationIds);
    const periodPayments = await listPaymentRowsForChapter(
      supabase,
      chapter.id as string,
      getStartOfUtcMonth(new Date())
    );
    const snapshot = buildFinanceSnapshotFromRows({
      chapter: {
        id: chapter.id as string,
        name: chapter.name as string,
        status: chapter.status as ChapterStatus
      },
      obligations,
      paidByObligation: paidMap,
      paymentsThisPeriodMinor: periodPayments.reduce(
        (sum, row) => sum + Number(row.amount_minor),
        0
      )
    });
    snapshots.push({
      chapter: snapshot.chapter,
      standing: snapshot.standing,
      metrics: snapshot.metrics,
      restrictionReadiness: snapshot.restrictionReadiness
    });
  }

  return snapshots;
}
