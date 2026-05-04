import { BookingStatusRollup } from "@/components/product/BookingStatusRollup";
import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import { findHqBookingsView, requireUserContext } from "@/lib/auth/context";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";
import { chapterNameFromBookingRow, rollupBookingStatuses } from "@/lib/server/bookingSurfaceHelpers";
import { listBookingsForHq } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

function needsAttention(status: string) {
  return status === BOOKING_STATUS.SUBMITTED || status === BOOKING_STATUS.UNDER_REVIEW;
}

export default async function HqBookingsPage() {
  const context = await requireUserContext();
  const hq = findHqBookingsView(context);
  if (!hq) {
    redirect("/chapter");
  }

  let bookings: Awaited<ReturnType<typeof listBookingsForHq>>;
  try {
    bookings = await listBookingsForHq();
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--lg">
          <h1 className="cos-page-title">HQ bookings</h1>
          <p className="cos-page-subtitle">Your role does not include HQ booking visibility.</p>
        </main>
      );
    }
    throw error;
  }

  const attention = bookings.filter((b) => needsAttention(b.status as string));
  const byStatus = rollupBookingStatuses(bookings.map((b) => ({ status: b.status as string })));

  return (
    <main className="cos-main cos-main--xl">
      <p className="cos-ops-kicker">HQ revenue bookings</p>
      <h1 className="cos-page-title">Booking queue</h1>
      <p className="cos-page-subtitle">
        Cross-chapter list — newest first (limit 500). Open a row for full workflow detail, notes, and replacement
        tools when your role allows.
      </p>

      {bookings.length > 0 ? (
        <section style={{ marginBottom: "1rem" }}>
          <h2 className="cos-section-title">Status mix (visible list)</h2>
          <BookingStatusRollup byStatus={byStatus} />
        </section>
      ) : null}

      {attention.length > 0 ? (
        <p className="cos-callout" role="status">
          <strong>{attention.length}</strong> booking{attention.length === 1 ? "" : "s"} in submitted or under-review —
          prioritize review and commission work.
        </p>
      ) : null}

      <section className="cos-panel">
        <h2 className="cos-section-title">Queue</h2>
        {bookings.length === 0 ? (
          <p className="cos-empty-honest">
            No bookings visible to HQ in this environment yet. Create chapter bookings and submit them to see work
            here.
          </p>
        ) : (
          <div className="cos-table-wrap">
            <table className="cos-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Payout</th>
                  <th>Chapter</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id as string}>
                    <td>
                      <a href={`/hq/bookings/${b.id as string}`}>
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
                    <td>
                      {chapterNameFromBookingRow(b as { chapters?: { name?: string } | { name?: string }[] }) ?? (
                        <code className="cos-code">{b.chapter_id as string}</code>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
