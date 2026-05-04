import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import {
  findBookingsChapterView,
  findChapterBookingEditor,
  findHqBookingsView,
  findHqPermission,
  loadUserContext,
  type UserContext
} from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import { assertCommissionLinesMeetPerEventFeeRetention } from "@/lib/domain/bookingCommission";
import {
  BOOKING_PAYOUT_STATUS,
  BOOKING_STATUS,
  type BookingPayoutStatus,
  type BookingStatus
} from "@/lib/domain/bookingSemantics";
import {
  canAssignParticipants,
  canTransitionBookingStatus,
  canTransitionPayoutStatus
} from "@/lib/domain/bookingLifecycle";
import { CHAPTER_STATUS } from "@/lib/domain/status";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { PARTICIPANT_ROLE } from "@/lib/domain/bookingSemantics";
import {
  bookingApproveSchema,
  bookingCreateSchema,
  bookingDraftUpdateSchema,
  bookingPayoutUpdateSchema,
  bookingRejectSchema,
  bookingTransitionActionSchema,
  participantAssignSchema
} from "@/lib/validation/bookings";

type Supabase = ReturnType<typeof getSupabaseServerClient>;

async function requireContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

async function loadChapterRow(supabase: Supabase, chapterId: string) {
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
  return data as { id: string; status: string; name: string };
}

async function loadBookingRow(supabase: Supabase, bookingId: string) {
  const { data, error } = await supabase.from("bookings").select("*").eq("id", bookingId).maybeSingle();
  if (error) {
    throw new ChapterOperationError(error.message, 500, "load_failed");
  }
  if (!data) {
    throw new ChapterOperationError("Booking not found", 404, "not_found");
  }
  return data as Record<string, unknown>;
}

function assertChapterOperationalForBooking(chapterStatus: string) {
  if (chapterStatus === CHAPTER_STATUS.ARCHIVED) {
    throw new ChapterOperationError("Chapter is archived", 400, "chapter_archived");
  }
}

async function assertBookingReadable(context: UserContext, booking: Record<string, unknown>) {
  const chapterId = booking.chapter_id as string;
  const hq = findHqBookingsView(context);
  const ch = findBookingsChapterView(context, chapterId);
  if (!hq && !ch) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
}

async function insertBookingEvent(
  supabase: Supabase,
  params: {
    bookingId: string;
    chapterId: string;
    userId: string;
    eventType: string;
    payload: Record<string, unknown>;
  }
) {
  const { error } = await supabase.from("booking_events").insert({
    booking_id: params.bookingId,
    chapter_id: params.chapterId,
    actor_user_id: params.userId,
    event_type: params.eventType,
    payload: params.payload
  });
  if (error) {
    throw new ChapterOperationError(`Audit log failed: ${error.message}`, 500, "audit_failed");
  }
}

export async function createBooking(raw: unknown) {
  const parsed = bookingCreateSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();

  const chapter = await loadChapterRow(supabase, parsed.chapterId);
  assertChapterOperationalForBooking(chapter.status);

  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, parsed.chapterId);

  const canHqCreate =
    !!hq && hasPermission(hq.role, "bookings.create") && hasPermission(hq.role, "bookings.hq.view");
  const canChapterCreate = !!editor && editor.chapterId === parsed.chapterId;

  if (!canHqCreate && !canChapterCreate) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const { data, error } = await supabase
    .from("bookings")
    .insert({
      chapter_id: parsed.chapterId,
      created_by_user_id: context.userId,
      status: BOOKING_STATUS.DRAFT,
      payout_status: BOOKING_PAYOUT_STATUS.NONE,
      client_name: parsed.clientName,
      event_title: parsed.eventTitle,
      event_starts_at: parsed.eventStartsAt,
      event_ends_at: parsed.eventEndsAt ?? null,
      location_text: parsed.locationText,
      contact_email: parsed.contactEmail ?? null,
      contact_phone: parsed.contactPhone ?? null,
      gross_amount_minor: parsed.grossAmountMinor,
      currency: parsed.currency,
      commission_basis: parsed.commissionBasis,
      notes: parsed.notes ?? null,
      chapter_per_event_fee_prepaid: parsed.chapterPerEventFeePrepaid ?? false
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ChapterOperationError(error?.message ?? "Create failed", 400, "create_failed");
  }

  if (parsed.notesInternal != null && parsed.notesInternal !== "") {
    const canInternal =
      (!!hq && hasPermission(hq.role, "bookings.notes.internal.manage")) ||
      (!!editor && hasPermission(editor.role, "bookings.notes.internal.manage"));
    if (!canInternal) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
    const { error: nErr } = await supabase.from("booking_internal_notes").insert({
      booking_id: data.id as string,
      body: parsed.notesInternal,
      updated_by_user_id: context.userId
    });
    if (nErr) {
      throw new ChapterOperationError(nErr.message, 400, "internal_notes_failed");
    }
  }

  return data;
}

export async function updateBookingDraft(bookingId: string, raw: unknown) {
  const parsed = bookingDraftUpdateSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  await assertBookingReadable(context, row);

  const status = row.status as BookingStatus;
  if (status !== BOOKING_STATUS.DRAFT) {
    throw new ChapterOperationError("Only draft bookings can be edited", 409, "invalid_state");
  }
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch — reload and retry", 409, "version_mismatch");
  }

  const chapterId = row.chapter_id as string;
  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const canHq = !!hq && hasPermission(hq.role, "bookings.create");
  const canChapter = !!editor;
  if (!canHq && !canChapter) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const chapter = await loadChapterRow(supabase, chapterId);
  assertChapterOperationalForBooking(chapter.status);

  const patch: Record<string, unknown> = {
    version: Number(row.version) + 1,
    updated_at: new Date().toISOString()
  };
  if (parsed.clientName !== undefined) patch.client_name = parsed.clientName;
  if (parsed.eventTitle !== undefined) patch.event_title = parsed.eventTitle;
  if (parsed.eventStartsAt !== undefined) patch.event_starts_at = parsed.eventStartsAt;
  if (parsed.eventEndsAt !== undefined) patch.event_ends_at = parsed.eventEndsAt;
  if (parsed.locationText !== undefined) patch.location_text = parsed.locationText;
  if (parsed.contactEmail !== undefined) patch.contact_email = parsed.contactEmail;
  if (parsed.contactPhone !== undefined) patch.contact_phone = parsed.contactPhone;
  if (parsed.grossAmountMinor !== undefined) patch.gross_amount_minor = parsed.grossAmountMinor;
  if (parsed.currency !== undefined) patch.currency = parsed.currency;
  if (parsed.notes !== undefined) patch.notes = parsed.notes;
  if (parsed.chapterPerEventFeePrepaid !== undefined) {
    patch.chapter_per_event_fee_prepaid = parsed.chapterPerEventFeePrepaid;
  }

  const { data, error } = await supabase
    .from("bookings")
    .update(patch)
    .eq("id", bookingId)
    .eq("version", parsed.expectedVersion)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new ChapterOperationError(error.message, 400, "update_failed");
  }
  if (!data) {
    throw new ChapterOperationError("Version mismatch — reload and retry", 409, "version_mismatch");
  }

  if (parsed.notesInternal !== undefined) {
    const canInternal =
      (!!hq && hasPermission(hq.role, "bookings.notes.internal.manage")) ||
      (!!editor && hasPermission(editor.role, "bookings.notes.internal.manage"));
    if (!canInternal) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
    const { error: nErr } = await supabase.from("booking_internal_notes").upsert(
      {
        booking_id: bookingId,
        body: parsed.notesInternal,
        updated_at: new Date().toISOString(),
        updated_by_user_id: context.userId
      },
      { onConflict: "booking_id" }
    );
    if (nErr) {
      throw new ChapterOperationError(nErr.message, 400, "internal_notes_failed");
    }
  }

  const shouldAudit =
    (canHq && findHqPermission(context, "bookings.hq.view")) || canChapter;
  if (shouldAudit) {
    await insertBookingEvent(supabase, {
      bookingId,
      chapterId,
      userId: context.userId,
      eventType: "booking_updated",
      payload: { fields: Object.keys(patch) }
    });
  }

  return data;
}

export async function submitBooking(bookingId: string, raw: unknown) {
  const parsed = bookingTransitionActionSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }
  const chapterId = row.chapter_id as string;
  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const canSubmit =
    (!!hq && hasPermission(hq.role, "bookings.submit")) ||
    (!!editor && hasPermission(editor.role, "bookings.submit"));
  if (!canSubmit) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const { error } = await supabase.rpc("booking_chapter_submit_draft_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "submit_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function cancelBookingAsChapter(bookingId: string, raw: unknown) {
  const parsed = bookingTransitionActionSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }
  const chapterId = row.chapter_id as string;
  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const can =
    (!!hq && hasPermission(hq.role, "bookings.hq.view")) ||
    (!!editor && hasPermission(editor.role, "bookings.submit"));
  if (!can) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const status = row.status as BookingStatus;
  if (!canTransitionBookingStatus(status, BOOKING_STATUS.CANCELLED)) {
    throw new ChapterOperationError("Invalid transition", 409, "invalid_transition");
  }
  if (status !== BOOKING_STATUS.DRAFT && status !== BOOKING_STATUS.SUBMITTED) {
    throw new ChapterOperationError("Chapter can only cancel draft or submitted bookings", 409, "invalid_transition");
  }

  const { error } = await supabase.rpc("booking_chapter_cancel_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "cancel_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function hqMoveToUnderReview(bookingId: string, raw: unknown) {
  const parsed = bookingTransitionActionSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.review")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }
  const from = row.status as BookingStatus;
  if (!canTransitionBookingStatus(from, BOOKING_STATUS.UNDER_REVIEW)) {
    throw new ChapterOperationError("Invalid transition", 409, "invalid_transition");
  }

  const { error } = await supabase.rpc("booking_hq_transition_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_target_status: BOOKING_STATUS.UNDER_REVIEW,
    p_rejection_reason: "",
    p_target_payout: null
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "transition_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function hqApproveBooking(bookingId: string, raw: unknown) {
  const parsed = bookingApproveSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.approve")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }

  const gross = Number(row.gross_amount_minor);
  const chapterPerEventFeePrepaid = Boolean(row.chapter_per_event_fee_prepaid);
  assertCommissionLinesMeetPerEventFeeRetention({
    grossAmountMinor: gross,
    chapterPerEventFeePrepaid,
    lines: parsed.commissionLines.map((l) => ({
      lineType: l.lineType,
      membershipId: l.membershipId,
      amountMinor: l.amountMinor
    }))
  });

  const rpcLines = parsed.commissionLines.map((l) => ({
    lineType: l.lineType,
    amountMinor: l.amountMinor,
    membershipId: l.membershipId ?? null
  }));

  const { error } = await supabase.rpc("booking_hq_approve_with_commission_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_lines: rpcLines
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "approve_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function hqRejectBooking(bookingId: string, raw: unknown) {
  const parsed = bookingRejectSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.approve")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }

  const { error } = await supabase.rpc("booking_hq_transition_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_target_status: BOOKING_STATUS.REJECTED,
    p_rejection_reason: parsed.reason,
    p_target_payout: null
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "reject_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function hqConfirmBooking(bookingId: string, raw: unknown) {
  const parsed = bookingTransitionActionSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.approve")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }

  const { error } = await supabase.rpc("booking_hq_transition_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_target_status: BOOKING_STATUS.CONFIRMED,
    p_rejection_reason: "",
    p_target_payout: null
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "transition_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function hqCompleteBooking(bookingId: string, raw: unknown) {
  const parsed = bookingTransitionActionSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.approve")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }

  const { error } = await supabase.rpc("booking_hq_transition_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_target_status: BOOKING_STATUS.COMPLETED,
    p_rejection_reason: "",
    p_target_payout: null
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "transition_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function hqCancelBooking(bookingId: string, raw: unknown) {
  const parsed = bookingTransitionActionSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.approve")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }

  const { error } = await supabase.rpc("booking_hq_transition_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_target_status: BOOKING_STATUS.CANCELLED,
    p_rejection_reason: "",
    p_target_payout: "cancelled"
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "cancel_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function setBookingPayoutStatus(bookingId: string, raw: unknown) {
  const parsed = bookingPayoutUpdateSchema.parse(raw);
  const context = await requireContext();
  if (!findHqPermission(context, "bookings.payout.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  if (Number(row.version) !== parsed.expectedVersion) {
    throw new ChapterOperationError("Version mismatch", 409, "version_mismatch");
  }

  const from = row.payout_status as BookingPayoutStatus;
  const to = parsed.payoutStatus as BookingPayoutStatus;
  if (!canTransitionPayoutStatus(from, to)) {
    throw new ChapterOperationError("Invalid payout transition", 409, "invalid_payout_transition");
  }

  const bookingStatus = row.status as BookingStatus;
  if (
    to !== BOOKING_PAYOUT_STATUS.CANCELLED &&
    bookingStatus !== BOOKING_STATUS.APPROVED &&
    bookingStatus !== BOOKING_STATUS.CONFIRMED &&
    bookingStatus !== BOOKING_STATUS.COMPLETED
  ) {
    throw new ChapterOperationError("Booking must be approved or beyond for payout operations", 409, "invalid_state");
  }

  const { error } = await supabase.rpc("booking_hq_set_payout_atomic", {
    p_booking_id: bookingId,
    p_actor_user_id: context.userId,
    p_expected_version: parsed.expectedVersion,
    p_new_payout: to
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "payout_failed");
  }
  return loadBookingRow(supabase, bookingId);
}

export async function assignBookingParticipant(bookingId: string, raw: unknown) {
  const parsed = participantAssignSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  await assertBookingReadable(context, row);

  const status = row.status as BookingStatus;
  if (!canAssignParticipants(status)) {
    throw new ChapterOperationError("Participants cannot be assigned in this state", 409, "invalid_state");
  }

  const chapterId = row.chapter_id as string;
  const hq = findHqBookingsView(context);
  const chapterEditor = findChapterBookingEditor(context, chapterId);

  const { data: mem, error: memErr } = await supabase
    .from("memberships")
    .select("id, chapter_id")
    .eq("id", parsed.membershipId)
    .maybeSingle();
  if (memErr || !mem || mem.chapter_id !== chapterId) {
    throw new ChapterOperationError("Membership is not in this chapter", 400, "invalid_membership");
  }

  const canManage =
    (!!hq &&
      (hasPermission(hq.role, "bookings.assignment.manage") ||
        hasPermission(hq.role, "bookings.assign"))) ||
    (!!chapterEditor &&
      (hasPermission(chapterEditor.role, "bookings.assignment.manage") ||
        hasPermission(chapterEditor.role, "bookings.assign")));
  if (!canManage) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const assignmentState =
    parsed.participantRole === PARTICIPANT_ROLE.TALENT
      ? ASSIGNMENT_STATE.PENDING_RESPONSE
      : ASSIGNMENT_STATE.ACCEPTED;

  const { error } = await supabase.from("booking_participants").insert({
    booking_id: bookingId,
    membership_id: parsed.membershipId,
    participant_role: parsed.participantRole,
    assignment_state: assignmentState
  });
  if (error) {
    throw new ChapterOperationError(error.message, 400, "assign_failed");
  }

  return { ok: true as const };
}

export async function removeBookingParticipant(bookingId: string, participantId: string) {
  const context = await requireContext();
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  await assertBookingReadable(context, row);
  const status = row.status as BookingStatus;
  if (!canAssignParticipants(status)) {
    throw new ChapterOperationError("Participants cannot change in this state", 409, "invalid_state");
  }

  const chapterId = row.chapter_id as string;
  const hq = findHqBookingsView(context);
  const chapterEditor = findChapterBookingEditor(context, chapterId);
  const canManage =
    (!!hq &&
      (hasPermission(hq.role, "bookings.assignment.manage") ||
        hasPermission(hq.role, "bookings.assign"))) ||
    (!!chapterEditor &&
      (hasPermission(chapterEditor.role, "bookings.assignment.manage") ||
        hasPermission(chapterEditor.role, "bookings.assign")));
  if (!canManage) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const { error } = await supabase
    .from("booking_participants")
    .update({ assignment_state: ASSIGNMENT_STATE.REMOVED })
    .eq("id", participantId)
    .eq("booking_id", bookingId);
  if (error) {
    throw new ChapterOperationError(error.message, 400, "remove_failed");
  }
  return { ok: true as const };
}

export async function getBookingDetail(bookingId: string) {
  const context = await requireContext();
  const supabase = getSupabaseServerClient();
  const row = await loadBookingRow(supabase, bookingId);
  await assertBookingReadable(context, row);

  const chapterId = row.chapter_id as string;

  const { data: participants, error: pErr } = await supabase
    .from("booking_participants")
    .select("id, membership_id, participant_role, assignment_state, created_at")
    .eq("booking_id", bookingId);
  if (pErr) {
    throw new ChapterOperationError(pErr.message, 500, "participants_failed");
  }

  const { data: lines, error: lErr } = await supabase
    .from("booking_commission_lines")
    .select("*")
    .eq("booking_id", bookingId)
    .order("sort_order", { ascending: true });
  if (lErr) {
    throw new ChapterOperationError(lErr.message, 500, "commission_failed");
  }

  const { data: events, error: eErr } = await supabase
    .from("booking_events")
    .select("*")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (eErr) {
    throw new ChapterOperationError(eErr.message, 500, "events_failed");
  }

  const { data: chapter } = await supabase
    .from("chapters")
    .select("id, name, status")
    .eq("id", chapterId)
    .maybeSingle();

  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const canViewInternal =
    (!!hq && hasPermission(hq.role, "bookings.notes.internal.view")) ||
    (!!editor && hasPermission(editor.role, "bookings.notes.internal.view"));

  let notesInternal: string | null | undefined;
  if (canViewInternal) {
    const { data: ni } = await supabase
      .from("booking_internal_notes")
      .select("body")
      .eq("booking_id", bookingId)
      .maybeSingle();
    notesInternal = (ni?.body as string | null) ?? null;
  }

  return {
    booking: row,
    chapter,
    participants: participants ?? [],
    commissionLines: lines ?? [],
    events: events ?? [],
    notesInternal
  };
}

export async function getBookingFinancialSnapshot(bookingId: string) {
  const detail = await getBookingDetail(bookingId);
  return {
    bookingId,
    chapterId: detail.booking.chapter_id,
    status: detail.booking.status,
    payoutStatus: detail.booking.payout_status,
    grossAmountMinor: detail.booking.gross_amount_minor,
    currency: detail.booking.currency,
    commissionLines: detail.commissionLines
  };
}

export async function listBookingsForHq() {
  const context = await requireContext();
  if (!findHqBookingsView(context)) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, chapter_id, status, payout_status, event_title, client_name, gross_amount_minor, currency, created_at, event_starts_at, chapters(name)"
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }
  return data ?? [];
}

/**
 * Chapters visible to HQ booking readers — for replacement-queue navigation and cross-chapter UX.
 */
export async function listChaptersForHqBookingNavigation() {
  const context = await requireContext();
  if (!findHqBookingsView(context)) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("chapters")
    .select("id, name, status")
    .order("name", { ascending: true });
  if (error) {
    throw new ChapterOperationError(error.message, 500, "chapters_failed");
  }
  return data ?? [];
}

export async function listBookingsForChapter(chapterId: string) {
  const context = await requireContext();
  const ch = findBookingsChapterView(context, chapterId);
  if (!ch || ch.chapterId !== chapterId) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("id, chapter_id, status, payout_status, event_title, client_name, gross_amount_minor, currency, created_at, event_starts_at")
    .eq("chapter_id", chapterId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }
  return data ?? [];
}
