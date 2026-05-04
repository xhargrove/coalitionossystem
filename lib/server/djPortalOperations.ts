import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { findDjPortalMembership, loadUserContext, type UserContext } from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import {
  ASSIGNMENT_STATE,
  canDjRespondToAssignment,
  djPortalNoticeForChapterStatus,
  shouldBlockDjPortalForChapterStatus,
  type AssignmentState
} from "@/lib/domain/djAssignmentWorkflow";
import type { DjBookingDetailView } from "@/lib/domain/djBookingVisibility";
import { BOOKING_STATUS, type BookingStatus } from "@/lib/domain/bookingSemantics";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import { djAssignmentRespondSchema } from "@/lib/validation/djPortal";

type Supabase = ReturnType<typeof getSupabaseServerClient>;

async function requireContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

function assertDjPortal(context: UserContext, chapterId: string) {
  const m = findDjPortalMembership(context, chapterId);
  if (!m) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  return m;
}

export async function listDjAssignments(chapterId: string) {
  const context = await requireContext();
  const m = assertDjPortal(context, chapterId);

  const supabase = getSupabaseServerClient();
  const { data: chapter, error: cErr } = await supabase
    .from("chapters")
    .select("id, name, status")
    .eq("id", chapterId)
    .maybeSingle();
  if (cErr || !chapter) {
    throw new ChapterOperationError("Chapter not found", 404, "not_found");
  }

  const { data: parts, error: pErr } = await supabase
    .from("booking_participants")
    .select("id, booking_id, assignment_state, participant_role, created_at")
    .eq("membership_id", m.membershipId)
    .neq("assignment_state", ASSIGNMENT_STATE.REMOVED)
    .neq("assignment_state", ASSIGNMENT_STATE.SUPERSEDED);

  if (pErr) {
    throw new ChapterOperationError(pErr.message, 500, "list_failed");
  }

  const bookingIds = [...new Set((parts ?? []).map((p) => p.booking_id as string))];
  let bookings: Record<string, Record<string, unknown>> = {};
  if (bookingIds.length > 0) {
    const { data: bRows, error: bErr } = await supabase
      .from("bookings")
      .select("id, event_title, event_starts_at, status, payout_status, chapter_id")
      .in("id", bookingIds)
      .eq("chapter_id", chapterId);
    if (bErr) {
      throw new ChapterOperationError(bErr.message, 500, "bookings_failed");
    }
    bookings = Object.fromEntries((bRows ?? []).map((r) => [r.id as string, r as Record<string, unknown>]));
  }

  const assignments = (parts ?? [])
    .map((p) => {
      const b = bookings[p.booking_id as string];
      if (!b) return null;
      return {
        participantId: p.id,
        bookingId: p.booking_id,
        assignmentState: p.assignment_state,
        participantRole: p.participant_role,
        createdAt: p.created_at,
        booking: b
      };
    })
    .filter(Boolean);

  const notice = djPortalNoticeForChapterStatus(chapter.status as string);

  return {
    chapter,
    assignments,
    notice
  };
}

export async function getDjBookingDetail(bookingId: string, chapterId: string): Promise<DjBookingDetailView> {
  const context = await requireContext();
  const m = assertDjPortal(context, chapterId);

  const supabase = getSupabaseServerClient();

  const { data: bp, error: bpErr } = await supabase
    .from("booking_participants")
    .select("id, assignment_state, participant_role, membership_id")
    .eq("booking_id", bookingId)
    .eq("membership_id", m.membershipId)
    .maybeSingle();

  if (bpErr) {
    throw new ChapterOperationError(bpErr.message, 500, "load_failed");
  }
  if (!bp) {
    throw new ChapterOperationError("Not assigned to this booking", 403, "forbidden");
  }

  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select(
      "id, event_title, event_starts_at, event_ends_at, location_text, status, payout_status, currency, notes, chapter_id"
    )
    .eq("id", bookingId)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (bErr || !booking) {
    throw new ChapterOperationError("Booking not found", 404, "not_found");
  }

  const { data: chapter } = await supabase
    .from("chapters")
    .select("id, status, name")
    .eq("id", chapterId)
    .maybeSingle();

  let myShareAmountMinor: number | null = null;
  if (hasPermission(m.role, "dj.payout.view")) {
    const { data: line } = await supabase
      .from("booking_commission_lines")
      .select("amount_minor")
      .eq("booking_id", bookingId)
      .eq("line_type", "participant")
      .eq("membership_id", m.membershipId)
      .maybeSingle();
    myShareAmountMinor = line ? Number(line.amount_minor) : null;
  }

  const noticeParts: string[] = [];
  const chStatus = chapter?.status as string | undefined;
  if (chStatus) {
    const n = djPortalNoticeForChapterStatus(chStatus);
    if (n) noticeParts.push(n);
  }

  return {
    bookingId,
    chapterId,
    eventTitle: booking.event_title as string,
    eventStartsAt: booking.event_starts_at as string,
    eventEndsAt: (booking.event_ends_at as string | null) ?? null,
    locationText: booking.location_text as string,
    bookingStatus: booking.status as string,
    payoutStatus: booking.payout_status as string,
    myParticipant: {
      id: bp.id as string,
      assignmentState: bp.assignment_state as AssignmentState,
      participantRole: bp.participant_role as string
    },
    myShareAmountMinor,
    currency: booking.currency as string,
    notes: (booking.notes as string | null) ?? null,
    notice: noticeParts.length ? noticeParts.join(" ") : null
  };
}

export async function djRespondToAssignment(raw: unknown) {
  const parsed = djAssignmentRespondSchema.parse(raw);
  const context = await requireContext();

  const supabase = getSupabaseServerClient();
  const { data: bp, error: bpErr } = await supabase
    .from("booking_participants")
    .select("id, membership_id, assignment_state, booking_id")
    .eq("id", parsed.participantId)
    .maybeSingle();

  if (bpErr || !bp) {
    throw new ChapterOperationError("Assignment not found", 404, "not_found");
  }

  const { data: booking, error: bookErr } = await supabase
    .from("bookings")
    .select("id, chapter_id, status")
    .eq("id", bp.booking_id as string)
    .maybeSingle();

  if (bookErr || !booking) {
    throw new ChapterOperationError("Booking not found", 404, "not_found");
  }

  const chapterId = booking.chapter_id as string;
  const m = findDjPortalMembership(context, chapterId);
  if (!m || m.membershipId !== (bp.membership_id as string)) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  if (!hasPermission(m.role, "dj.assignment.respond")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  if (
    !canDjRespondToAssignment({
      bookingStatus: booking.status as BookingStatus,
      assignmentState: bp.assignment_state as AssignmentState
    })
  ) {
    throw new ChapterOperationError("Assignment cannot be responded to in this state", 409, "invalid_state");
  }

  const { data: chapter } = await supabase
    .from("chapters")
    .select("status")
    .eq("id", chapterId)
    .maybeSingle();
  if (shouldBlockDjPortalForChapterStatus((chapter?.status as string) ?? "")) {
    throw new ChapterOperationError("Chapter is not operational for this action", 403, "chapter_blocked");
  }

  const { error } = await supabase.rpc("dj_assignment_respond_atomic", {
    p_participant_id: parsed.participantId,
    p_action: parsed.action
  });

  if (error) {
    throw new ChapterOperationError(error.message, 400, "respond_failed");
  }

  return { ok: true as const };
}

export async function getDjPayoutVisibilityList(chapterId: string) {
  const context = await requireContext();
  const m = assertDjPortal(context, chapterId);
  if (!hasPermission(m.role, "dj.payout.view")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const supabase = getSupabaseServerClient();
  const { data: parts, error } = await supabase
    .from("booking_participants")
    .select("id, assignment_state, booking_id")
    .eq("membership_id", m.membershipId)
    .in("assignment_state", [ASSIGNMENT_STATE.ACCEPTED, ASSIGNMENT_STATE.COMPLETED]);

  if (error) {
    throw new ChapterOperationError(error.message, 500, "list_failed");
  }

  const rows: Array<{
    bookingId: string;
    eventTitle: string;
    bookingStatus: string;
    payoutStatus: string;
    currency: string;
    myShareAmountMinor: number | null;
    assignmentState: string;
  }> = [];

  for (const p of parts ?? []) {
    const { data: b } = await supabase
      .from("bookings")
      .select("id, event_title, status, payout_status, currency, chapter_id")
      .eq("id", p.booking_id as string)
      .eq("chapter_id", chapterId)
      .maybeSingle();
    if (!b) continue;

    const { data: line } = await supabase
      .from("booking_commission_lines")
      .select("amount_minor")
      .eq("booking_id", b.id as string)
      .eq("line_type", "participant")
      .eq("membership_id", m.membershipId)
      .maybeSingle();

    rows.push({
      bookingId: b.id as string,
      eventTitle: b.event_title as string,
      bookingStatus: b.status as string,
      payoutStatus: b.payout_status as string,
      currency: b.currency as string,
      myShareAmountMinor: line ? Number(line.amount_minor) : null,
      assignmentState: p.assignment_state as string
    });
  }

  return { items: rows };
}
