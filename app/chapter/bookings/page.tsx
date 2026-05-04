import { BookingStatusRollup } from "@/components/product/BookingStatusRollup";
import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import { findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";
import { rollupBookingStatuses } from "@/lib/server/bookingSurfaceHelpers";
import { listBookingsForChapter } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

function needsAttention(status: string) {
  return status === BOOKING_STATUS.SUBMITTED || status === BOOKING_STATUS.UNDER_REVIEW;
}

export default async function ChapterBookingsPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    redirect("/");
  }

  const q = `?chapterId=${encodeURIComponent(membership.chapterId)}`;

  let bookings: Awaited<ReturnType<typeof listBookingsForChapter>>;
  try {
    bookings = await listBookingsForChapter(membership.chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Chapter bookings</h1>
          <p className="cos-page-subtitle">Your role does not include booking visibility for this chapter.</p>
        </main>
      );
    }
    throw error;
  }

  const attention = bookings.filter((b) => needsAttention(b.status as string));
  const byStatus = rollupBookingStatuses(bookings.map((b) => ({ status: b.status as string })));

  return (
    <main className="cos-main cos-main--xl">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter home</a> ·{" "}
        <a href={`/chapter/bookings/replacement-queue${q}`}>Replacement queue</a>
      </p>
      <p className="cos-ops-kicker">Chapter revenue bookings</p>
      <h1 className="cos-page-title">Bookings · {membership.chapterName}</h1>
      <p className="cos-page-subtitle">
        Same-chapter scope only — detail pages include notes boundaries, replacement, and commission context for your
        role.
      </p>

      {bookings.length > 0 ? (
        <section style={{ marginBottom: "1rem" }}>
          <h2 className="cos-section-title">Status mix</h2>
          <BookingStatusRollup byStatus={byStatus} />
        </section>
      ) : null}

      {attention.length > 0 ? (
        <p className="cos-callout" role="status">
          <strong>{attention.length}</strong> in submitted / under-review — needs operator follow-up.
        </p>
      ) : null}

      {bookings.length === 0 ? (
        <p className="cos-empty-honest">No bookings for this chapter yet.</p>
      ) : (
        <div className="cos-table-wrap">
          <table className="cos-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Status</th>
                <th>Payout</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id as string}>
                  <td>
                    <a href={`/chapter/bookings/${b.id as string}`}>
                      <strong>{b.event_title as string}</strong>
                    </a>
                    <div className="cos-text-muted" style={{ fontSize: "0.85rem", marginTop: "0.15rem" }}>
                      {b.client_name as string}
                    </div>
                  </td>
                  <td>
                    <WorkflowBadge tone={needsAttention(b.status as string) ? "attention" : "neutral"}>
                      {b.status as string}
                    </WorkflowBadge>
                  </td>
                  <td>{b.payout_status as string}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
