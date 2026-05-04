import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import {
  findChapterBookingEditor,
  findHqBookingsView,
  loadUserContext,
  type UserContext
} from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import { canReassignDeclinedParticipant } from "@/lib/domain/bookingExecution";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import {
  bookingOperatorNotesPatchSchema,
  bookingReplacementSchema
} from "@/lib/validation/bookingExecution";

async function requireContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

function assertCanReassign(context: UserContext, chapterId: string) {
  const hq = findHqBookingsView(context);
  if (hq && hasPermission(hq.role, "bookings.reassign")) {
    return { kind: "hq" as const, membership: hq };
  }
  const editor = findChapterBookingEditor(context, chapterId);
  if (editor && hasPermission(editor.role, "bookings.reassign")) {
    return { kind: "chapter" as const, membership: editor };
  }
  throw new ChapterOperationError("Forbidden", 403, "forbidden");
}

export async function listDeclinedAssignmentsNeedingReplacement(chapterId: string) {
  const context = await requireContext();
  const supabase = getSupabaseServerClient();

  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const canSeeQueue =
    (!!hq && hasPermission(hq.role, "bookings.reassign")) ||
    (!!editor && hasPermission(editor.role, "bookings.reassign"));
  if (!canSeeQueue) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const { data: parts, error } = await supabase
    .from("booking_participants")
    .select("id, membership_id, participant_role, booking_id")
    .eq("assignment_state", ASSIGNMENT_STATE.DECLINED);

  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }

  const bookingIds = [...new Set((parts ?? []).map((p) => p.booking_id as string))];
  if (bookingIds.length === 0) {
    return { items: [] };
  }

  const { data: bookings, error: bErr } = await supabase
    .from("bookings")
    .select("id, chapter_id, status, event_title, event_starts_at")
    .in("id", bookingIds)
    .eq("chapter_id", chapterId);

  if (bErr) {
    throw new ChapterOperationError(bErr.message, 500, "bookings_failed");
  }

  const bookingMap = Object.fromEntries((bookings ?? []).map((b) => [b.id as string, b]));

  const items: Array<{
    participantId: string;
    membershipId: string;
    participantRole: string;
    bookingId: string;
    bookingStatus: string;
    eventTitle: string;
    eventStartsAt: string;
  }> = [];

  for (const r of parts ?? []) {
    const b = bookingMap[r.booking_id as string];
    if (!b) continue;
    const status = b.status as string;
    if (!canReassignDeclinedParticipant(status as never)) continue;
    items.push({
      participantId: r.id as string,
      membershipId: r.membership_id as string,
      participantRole: r.participant_role as string,
      bookingId: r.booking_id as string,
      bookingStatus: status,
      eventTitle: b.event_title as string,
      eventStartsAt: b.event_starts_at as string
    });
  }

  return { items };
}

export async function performBookingReplacement(bookingId: string, raw: unknown) {
  const parsed = bookingReplacementSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();

  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select("id, chapter_id, status")
    .eq("id", bookingId)
    .maybeSingle();

  if (bErr || !booking) {
    throw new ChapterOperationError("Booking not found", 404, "not_found");
  }

  const chapterId = booking.chapter_id as string;
  assertCanReassign(context, chapterId);

  if (!canReassignDeclinedParticipant(booking.status as never)) {
    throw new ChapterOperationError("Booking state does not allow reassignment", 409, "invalid_state");
  }

  const { error } = await supabase.rpc("booking_replacement_assign_atomic", {
    p_booking_id: bookingId,
    p_old_participant_id: parsed.declinedParticipantId,
    p_new_membership_id: parsed.membershipId,
    p_participant_role: parsed.participantRole,
    p_actor_user_id: context.userId
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("forbidden")) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
    if (msg.includes("invalid booking state") || msg.includes("replacement requires")) {
      throw new ChapterOperationError(error.message, 409, "invalid_state");
    }
    throw new ChapterOperationError(error.message, 400, "replacement_failed");
  }

  return { ok: true as const };
}

export async function patchBookingOperatorNotes(bookingId: string, raw: unknown) {
  const parsed = bookingOperatorNotesPatchSchema.parse(raw);
  const context = await requireContext();
  const supabase = getSupabaseServerClient();

  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select("id, chapter_id")
    .eq("id", bookingId)
    .maybeSingle();
  if (bErr || !booking) {
    throw new ChapterOperationError("Booking not found", 404, "not_found");
  }

  const chapterId = booking.chapter_id as string;
  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);

  const canInternal =
    (!!hq &&
      hasPermission(hq.role, "bookings.notes.internal.manage") &&
      hasPermission(hq.role, "bookings.notes.internal.view")) ||
    (!!editor &&
      hasPermission(editor.role, "bookings.notes.internal.manage") &&
      hasPermission(editor.role, "bookings.notes.internal.view"));

  const canDjVisible =
    (!!hq && hasPermission(hq.role, "bookings.notes.dj_visible.manage")) ||
    (!!editor && hasPermission(editor.role, "bookings.notes.dj_visible.manage"));

  if (parsed.notesInternal !== undefined && !canInternal) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  if (parsed.notesDjVisible !== undefined && !canDjVisible) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const patchDj = parsed.notesDjVisible !== undefined;
  const patchInt = parsed.notesInternal !== undefined;

  const { error } = await supabase.rpc("booking_operator_notes_patch_atomic", {
    p_booking_id: bookingId,
    p_notes_dj_visible: parsed.notesDjVisible ?? null,
    p_notes_internal: parsed.notesInternal ?? null,
    p_actor_user_id: context.userId,
    p_patch_dj_visible: patchDj,
    p_patch_internal: patchInt
  });

  if (error) {
    throw new ChapterOperationError(error.message, 400, "notes_patch_failed");
  }

  return { ok: true as const };
}
