import { findHqBookingsView, requireUserContext } from "@/lib/auth/context";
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
        <main style={{ padding: "2rem", maxWidth: 900 }}>
          <h1>Booking</h1>
          <p>Forbidden.</p>
        </main>
      );
    }
    throw error;
  }

  const b = detail.booking;

  return (
    <main style={{ padding: "2rem", maxWidth: 900 }}>
      <p>
        <a href="/hq/bookings">← HQ bookings</a>
      </p>
      <h1>{b.event_title as string}</h1>
      <p>
        Status: <strong>{b.status as string}</strong> · Payout:{" "}
        <strong>{b.payout_status as string}</strong>
      </p>
      <p>
        Client: {b.client_name as string} · Gross: {(b.gross_amount_minor as number) / 100}{" "}
        {b.currency as string}
      </p>
      <p>
        Chapter:{" "}
        {detail.chapter ? (detail.chapter as { name: string }).name : String(b.chapter_id)}
      </p>
      <section style={{ marginTop: "1rem" }}>
        <h2>Commission lines</h2>
        {detail.commissionLines.length === 0 ? (
          <p>None until HQ approval with split.</p>
        ) : (
          <ul>
            {detail.commissionLines.map((row) => (
              <li key={row.id as string}>
                {row.line_type as string}: {(row.amount_minor as number) / 100}{" "}
                {b.currency as string}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section style={{ marginTop: "1rem" }}>
        <h2>Audit trail</h2>
        {detail.events.length === 0 ? (
          <p>No events.</p>
        ) : (
          <ul>
            {detail.events.map((e) => (
              <li key={e.id as string} style={{ marginBottom: "0.35rem" }}>
                <code>{e.event_type as string}</code> · {String(e.created_at)}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p style={{ marginTop: "1.5rem", color: "#555" }}>
        Operational actions (approve, payout, etc.) use the documented JSON APIs — this page is a
        read-only verification surface.
      </p>
    </main>
  );
}
