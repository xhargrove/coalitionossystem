import {
  BookingReplacementForm,
  OperatorNotesPatchForm,
  PerEventFeePrepaidDraftForm
} from "@/app/chapter/bookings/[bookingId]/BookingExecutionClient";
import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import {
  findChapterBookingEditor,
  findChapterViewMembership,
  findHqBookingsView,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { hasPermission } from "@/lib/domain/permissions";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";
import { canReassignDeclinedParticipant } from "@/lib/domain/bookingExecution";
import { minimumOrgHqShareMinorUnits } from "@/lib/domain/chapterEventFeePolicy";
import { operatorNotesFieldCapabilities } from "@/lib/domain/operatorBookingUi";
import { getBookingDetail } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBookingDetailPage({
  params
}: {
  params: { bookingId: string };
}) {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    redirect("/");
  }

  let detail: Awaited<ReturnType<typeof getBookingDetail>>;
  try {
    detail = await getBookingDetail(params.bookingId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Booking</h1>
          <p className="cos-page-subtitle">You do not have access to this booking (forbidden).</p>
        </main>
      );
    }
    throw error;
  }

  if ((detail.booking.chapter_id as string) !== membership.chapterId) {
    return (
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Booking</h1>
        <p className="cos-page-subtitle">This booking belongs to another chapter.</p>
      </main>
    );
  }

  const b = detail.booking;
  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, membership.chapterId);
  const canReassign =
    (!!hq && hasPermission(hq.role, "bookings.reassign")) ||
    (!!editor && hasPermission(editor.role, "bookings.reassign"));
  const noteCaps = operatorNotesFieldCapabilities({ hq, editor });
  const canPatchOperatorNotes = noteCaps.canEditDjVisible || noteCaps.canEditInternal;

  const status = b.status as string;
  const participants = (detail.participants as Array<{
    id: string;
    participant_role: string;
    assignment_state: string;
  }>) ?? [];
  const declinedRows = participants.filter((p) => p.assignment_state === ASSIGNMENT_STATE.DECLINED);
  const reassignAllowed = canReassign && canReassignDeclinedParticipant(status as never);

  const statusTone =
    status === BOOKING_STATUS.SUBMITTED || status === BOOKING_STATUS.UNDER_REVIEW ? "attention" : "neutral";

  const prepaid =
    b.chapter_per_event_fee_prepaid === undefined ? false : Boolean(b.chapter_per_event_fee_prepaid);
  const grossMinor = b.gross_amount_minor as number;
  const minHqIfRetention = minimumOrgHqShareMinorUnits(grossMinor);
  const canEditPrepaid = status === BOOKING_STATUS.DRAFT && !!editor;

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href="/chapter/bookings">← Chapter bookings</a> ·{" "}
        <a href={`/chapter/bookings/replacement-queue?chapterId=${encodeURIComponent(membership.chapterId)}`}>
          Replacement queue
        </a>
      </p>

      <header style={{ marginBottom: "1.25rem" }}>
        <h1 className="cos-page-title">{b.event_title as string}</h1>
        <p className="cos-page-subtitle" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
          <span>Booking</span>
          <WorkflowBadge tone={statusTone}>{status}</WorkflowBadge>
          <span>·</span>
          <span>Payout</span>
          <WorkflowBadge>{String(b.payout_status)}</WorkflowBadge>
          <span>·</span>
          <span>
            {(b.gross_amount_minor as number) / 100} {b.currency as string} gross
          </span>
        </p>
      </header>

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Per-event fee &amp; org retention
        </h2>
        <p style={{ marginTop: 0 }}>
          <strong>Per-event fee paid in advance:</strong> {prepaid ? "Yes (chapter attestation)" : "No"}
        </p>
        {!prepaid ? (
          <p className="cos-muted-block" style={{ marginBottom: 0 }}>
            HQ must approve commission lines where the organization (HQ) line is at least{" "}
            <strong>{(minHqIfRetention / 100).toFixed(2)}</strong> {String(b.currency)} (
            <strong>20%</strong> of {((grossMinor as number) / 100).toFixed(2)} {String(b.currency)} gross).
          </p>
        ) : (
          <p className="cos-muted-block" style={{ marginBottom: 0 }}>
            Chapter attests the required per-event fee was satisfied before organizing; HQ approval does not impose the
            20% gross retention minimum from this flag alone — commission splits still must sum to gross.
          </p>
        )}
        {canEditPrepaid ? (
          <div style={{ marginTop: "1rem" }}>
            <PerEventFeePrepaidDraftForm
              bookingId={params.bookingId}
              apiBase="/api/chapter/bookings"
              initialPrepaid={prepaid}
              expectedVersion={Number(b.version)}
            />
          </div>
        ) : null}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Participants &amp; assignments
        </h2>
        {participants.length === 0 ? (
          <p className="cos-empty-honest">No participants on this booking yet.</p>
        ) : (
          <ul className="cos-list">
            {participants.map((p) => (
              <li key={p.id}>
                <strong>{p.participant_role}</strong> · {p.assignment_state} ·{" "}
                <code className="cos-code">{p.id}</code>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Notes boundaries
        </h2>
        <p className="cos-muted-block" style={{ marginTop: 0 }}>
          <strong>DJ-visible</strong> — stored on the booking row as <code className="cos-code">notes</code> (what DJs
          with assignment can read).
        </p>
        <p style={{ whiteSpace: "pre-wrap" }}>{(b.notes as string | null) ?? "—"}</p>
        {detail.notesInternal !== undefined ? (
          <>
            <h3 style={{ marginTop: "1rem", fontSize: "1rem" }}>Internal (operators only)</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{detail.notesInternal ?? "—"}</p>
          </>
        ) : (
          <p className="cos-muted-block" style={{ marginBottom: 0 }}>
            Internal notes are not loaded for this session (permission or migration boundary).
          </p>
        )}
      </section>

      {status !== BOOKING_STATUS.DRAFT && canPatchOperatorNotes ? (
        <section className="cos-panel">
          <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
            Update notes (non-draft)
          </h2>
          <p className="cos-muted-block" style={{ marginTop: 0 }}>
            Patches use the operator-notes API — audited separately from draft saves. Only fields your role may edit are
            shown.
          </p>
          <OperatorNotesPatchForm
            bookingId={params.bookingId}
            apiBase="/api/chapter/bookings"
            initialDjVisible={(b.notes as string | null) ?? null}
            initialInternal={detail.notesInternal !== undefined ? detail.notesInternal : null}
            canEditDjVisible={noteCaps.canEditDjVisible}
            canEditInternal={noteCaps.canEditInternal}
          />
        </section>
      ) : status !== BOOKING_STATUS.DRAFT ? (
        <p className="cos-empty-honest">
          Note editing is not available — draft bookings use chapter booking actions; non-draft patches require DJ-visible
          or internal note permissions.
        </p>
      ) : null}

      {declinedRows.length > 0 ? (
        <section className="cos-panel">
          <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
            Declined assignments → replacement
          </h2>
          {!canReassign ? (
            <p className="cos-empty-honest">Your role cannot reassign participants.</p>
          ) : !reassignAllowed ? (
            <p className="cos-callout">
              Replacement is blocked for this booking status — policy allows replacement only in submitted / review /
              approved / confirmed windows (see domain rules).
            </p>
          ) : (
            declinedRows.map((row) => (
              <div key={row.id} className="cos-subpanel" style={{ marginBottom: "1rem" }}>
                <p>
                  Declined participant <code className="cos-code">{row.id}</code>
                </p>
                <BookingReplacementForm
                  bookingId={params.bookingId}
                  apiBase="/api/chapter/bookings"
                  declinedParticipantId={row.id}
                />
              </div>
            ))
          )}
        </section>
      ) : null}

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Commission snapshot
        </h2>
        {detail.commissionLines.length === 0 ? (
          <p>Commission lines appear after HQ approval with finalized splits.</p>
        ) : (
          <ul>
            {detail.commissionLines.map((row) => (
              <li key={row.id as string}>
                {row.line_type as string}: {(row.amount_minor as number) / 100}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Recent events
        </h2>
        <ul>
          {detail.events.slice(0, 20).map((e) => (
            <li key={e.id as string} style={{ marginBottom: "0.25rem" }}>
              <code className="cos-code">{e.event_type as string}</code> · {String(e.created_at)}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
