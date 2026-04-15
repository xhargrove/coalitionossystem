import { findHqBookingsView, requireUserContext } from "@/lib/auth/context";
import { listBookingsForHq } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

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
        <main style={{ padding: "2rem", maxWidth: 1100 }}>
          <h1>HQ bookings</h1>
          <p>Your role does not include HQ booking visibility.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1100 }}>
      <h1>HQ bookings</h1>
      <p>Cross-chapter booking revenue operations (separate from chapter fee finance).</p>
      <section style={{ marginTop: "1rem" }}>
        <h2>Bookings</h2>
        {bookings.length === 0 ? (
          <p>No bookings yet.</p>
        ) : (
          <ul>
            {bookings.map((b) => (
              <li key={b.id as string} style={{ marginBottom: "0.5rem" }}>
                <a href={`/hq/bookings/${b.id as string}`}>
                  <strong>{b.event_title as string}</strong>
                </a>{" "}
                — {b.status as string} / payout {b.payout_status as string} — chapter{" "}
                <code>{b.chapter_id as string}</code>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>API</h2>
        <ul>
          <li>
            <code>GET /api/hq/bookings</code>
          </li>
          <li>
            <code>POST /api/hq/bookings</code>
          </li>
          <li>
            <code>GET /api/hq/bookings/:bookingId</code>
          </li>
          <li>
            <code>POST /api/hq/bookings/:bookingId/actions</code> (body: action + payload)
          </li>
        </ul>
      </section>
    </main>
  );
}
