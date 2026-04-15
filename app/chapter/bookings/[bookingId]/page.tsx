import { findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { getBookingDetail } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBookingDetailPage({
  params
}: {
  params: { bookingId: string };
}) {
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
        <main style={{ padding: "2rem", maxWidth: 900 }}>
          <h1>Booking</h1>
          <p>Forbidden.</p>
        </main>
      );
    }
    throw error;
  }

  if ((detail.booking.chapter_id as string) !== membership.chapterId) {
    return (
      <main style={{ padding: "2rem", maxWidth: 900 }}>
        <h1>Booking</h1>
        <p>This booking belongs to another chapter.</p>
      </main>
    );
  }

  const b = detail.booking;

  return (
    <main style={{ padding: "2rem", maxWidth: 900 }}>
      <p>
        <a href="/chapter/bookings">← Chapter bookings</a>
      </p>
      <h1>{b.event_title as string}</h1>
      <p>
        Status: <strong>{b.status as string}</strong> · Payout:{" "}
        <strong>{b.payout_status as string}</strong>
      </p>
      <p>
        Gross: {(b.gross_amount_minor as number) / 100} {b.currency as string}
      </p>
      <section style={{ marginTop: "1rem" }}>
        <h2>Commission snapshot</h2>
        {detail.commissionLines.length === 0 ? (
          <p>Commission lines appear after HQ approval.</p>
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
      <section style={{ marginTop: "1rem" }}>
        <h2>Recent events</h2>
        <ul>
          {detail.events.slice(0, 20).map((e) => (
            <li key={e.id as string} style={{ marginBottom: "0.25rem" }}>
              <code>{e.event_type as string}</code> · {String(e.created_at)}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
