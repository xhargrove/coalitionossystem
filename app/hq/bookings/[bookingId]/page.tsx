import { BookingReplacementForm, OperatorNotesPatchForm } from "@/app/chapter/bookings/[bookingId]/BookingExecutionClient";
import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import {
  findChapterBookingEditor,
  findHqBookingsView,
  requireUserContext
} from "@/lib/auth/context";
import { minimumOrgHqShareMinorUnits } from "@/lib/domain/chapterEventFeePolicy";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { hasPermission } from "@/lib/domain/permissions";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";
import { canReassignDeclinedParticipant } from "@/lib/domain/bookingExecution";
import { operatorNotesFieldCapabilities } from "@/lib/domain/operatorBookingUi";
import { getBookingDetail } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqBookingDetailPage({ params }: { params: { bookingId: string } }) {
  const context = await requireUserContext();
  const hq = findHqBookingsView(context);
  if (!hq) {
    redirect("/chapter");
  }

  let detail: Awaited<ReturnType<typeof getBookingDetail>>;
  try {
    detail = await getBookingDetail(params.bookingId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Booking</h1>
          <p className="cos-page-subtitle">You do not have access to this booking.</p>
        </main>
      );
    }
    throw error;
  }

  const b = detail.booking;
  const chapterId = b.chapter_id as string;
  const editor = findChapterBookingEditor(context, chapterId);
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

  const chapterLabel = detail.chapter
    ? `${(detail.chapter as { name?: string }).name ?? "Chapter"} · ${chapterId}`
    : String(chapterId);

  const rq = `/hq/bookings/replacement-queue?chapterId=${encodeURIComponent(chapterId)}`;

  const feePrepaid =
    b.chapter_per_event_fee_prepaid === undefined ? false : Boolean(b.chapter_per_event_fee_prepaid);
  const grossMinorHq = b.gross_amount_minor as number;
  const minHqForRetention = minimumOrgHqShareMinorUnits(grossMinorHq);

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href="/hq/bookings">← HQ bookings</a>
        {canReassign ? (
          <>
            {" "}
            · <a href={rq}>Declined queue (this chapter)</a>
          </>
        ) : null}
      </p>

      <header style={{ marginBottom: "1.25rem" }}>
        <h1 className="cos-page-title">{b.event_title as string}</h1>
        <p
          className="cos-page-subtitle"
          style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}
        >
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
        <p className="cos-muted-block" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
          <strong>Chapter:</strong> {chapterLabel}
          <br />
          <strong>Client:</strong> {b.client_name as string}
        </p>
      </header>

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Per-event fee &amp; approval rule
        </h2>
        <p style={{ marginTop: 0 }}>
          <strong>Chapter attests per-event fee prepaid:</strong> {feePrepaid ? "Yes" : "No"}
        </p>
        {!feePrepaid ? (
          <p className="cos-callout" style={{ marginBottom: 0 }}>
            Approving this booking requires commission lines where the <strong>HQ (organization)</strong> line totals at
            least <strong>{(minHqForRetention / 100).toFixed(2)}</strong> {String(b.currency)} — <strong>20%</strong> of
            gross. The server rejects approval otherwise.
          </p>
        ) : (
          <p className="cos-muted-block" style={{ marginBottom: 0 }}>
            Prepaid path: no automatic 20% minimum on the HQ line from this flag; splits must still sum to gross.
          </p>
        )}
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
          <strong>DJ-visible</strong> — <code className="cos-code">notes</code> on the booking (visible to assigned
          talent when policy allows).
        </p>
        <p style={{ whiteSpace: "pre-wrap" }}>{(b.notes as string | null) ?? "—"}</p>
        {detail.notesInternal !== undefined ? (
          <>
            <h3 style={{ marginTop: "1rem", fontSize: "1rem" }}>Internal (operators only)</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{detail.notesInternal ?? "—"}</p>
          </>
        ) : (
          <p className="cos-muted-block" style={{ marginBottom: 0 }}>
            Internal notes are not loaded (permission boundary).
          </p>
        )}
      </section>

      {status !== BOOKING_STATUS.DRAFT && canPatchOperatorNotes ? (
        <section className="cos-panel">
          <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
            Update notes
          </h2>
          <p className="cos-muted-block" style={{ marginTop: 0 }}>
            Patches use the HQ operator-notes API — only fields your role may edit are shown.
          </p>
          <OperatorNotesPatchForm
            bookingId={params.bookingId}
            apiBase="/api/hq/bookings"
            initialDjVisible={(b.notes as string | null) ?? null}
            initialInternal={detail.notesInternal !== undefined ? detail.notesInternal : null}
            canEditDjVisible={noteCaps.canEditDjVisible}
            canEditInternal={noteCaps.canEditInternal}
          />
        </section>
      ) : status !== BOOKING_STATUS.DRAFT ? (
        <p className="cos-empty-honest">
          Note editing is not available for this session — requires DJ-visible or internal note permissions for
          non-draft bookings.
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
              Replacement is blocked for this booking status — allowed only in submitted / review / approved /
              confirmed windows.
            </p>
          ) : (
            declinedRows.map((row) => (
              <div key={row.id} className="cos-subpanel" style={{ marginBottom: "1rem" }}>
                <p>
                  Declined participant <code className="cos-code">{row.id}</code>
                </p>
                <BookingReplacementForm
                  bookingId={params.bookingId}
                  apiBase="/api/hq/bookings"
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
                {row.line_type as string}: {(row.amount_minor as number) / 100} {b.currency as string}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title" style={{ marginBottom: "0.75rem" }}>
          Recent events
        </h2>
        {detail.events.length === 0 ? (
          <p className="cos-empty-honest">No audit events recorded yet.</p>
        ) : (
          <ul>
            {detail.events.slice(0, 40).map((e) => (
              <li key={e.id as string} style={{ marginBottom: "0.25rem" }}>
                <code className="cos-code">{e.event_type as string}</code> · {String(e.created_at)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="cos-muted-block" style={{ marginBottom: 0 }}>
        Actions you can take from this page call the server with your session; HQ approval and commission lines are
        validated the same way as chapter-side flows — nothing here is client-only.
      </p>
    </main>
  );
}
