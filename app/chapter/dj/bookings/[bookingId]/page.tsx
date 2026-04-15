import { findDjPortalMembership, requireUserContext } from "@/lib/auth/context";
import { getDjBookingDetail } from "@/lib/server/djPortalOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";

export const dynamic = "force-dynamic";

export default async function DjBookingDetailPage({
  params,
  searchParams
}: {
  params: { bookingId: string };
  searchParams: { chapterId?: string };
}) {
  const context = await requireUserContext();

  const chapterId =
    searchParams.chapterId ??
    context.memberships.find(
      (m) => m.status === "active" && findDjPortalMembership(context, m.chapterId)
    )?.chapterId;

  if (!chapterId || !findDjPortalMembership(context, chapterId)) {
    return (
      <main style={{ padding: "2rem" }}>
        <p>Missing or invalid chapter context for DJ portal. Add ?chapterId= to the URL if you belong to multiple chapters.</p>
      </main>
    );
  }

  let detail: Awaited<ReturnType<typeof getDjBookingDetail>>;
  try {
    detail = await getDjBookingDetail(params.bookingId, chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main style={{ padding: "2rem", maxWidth: 720 }}>
          <h1>Booking</h1>
          <p>You are not assigned to this booking or cannot access it.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 720 }}>
      <p>
        <a href={`/chapter/dj?chapterId=${encodeURIComponent(chapterId)}`}>← DJ workspace</a>
      </p>
      <h1>{detail.eventTitle}</h1>
      <p>
        Starts: {detail.eventStartsAt}
        {detail.eventEndsAt ? ` · Ends: ${detail.eventEndsAt}` : null}
      </p>
      <p>Location: {detail.locationText || "—"}</p>
      <p>
        Booking status: <strong>{detail.bookingStatus}</strong>
      </p>
      <p>
        Payout control: <strong>{detail.payoutStatus}</strong> (not a bank transfer status)
      </p>
      <p>
        Your assignment: <strong>{detail.myParticipant.assignmentState}</strong>
      </p>
      {detail.myShareAmountMinor !== null ? (
        <p>
          Your share (if set at approval): {(detail.myShareAmountMinor / 100).toFixed(2)}{" "}
          {detail.currency}
        </p>
      ) : (
        <p>Your commission share appears here after HQ approves the booking with participant lines.</p>
      )}
      {detail.notes ? (
        <section style={{ marginTop: "1rem" }}>
          <h2>Notes</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{detail.notes}</p>
        </section>
      ) : null}
      {detail.notice ? (
        <p style={{ marginTop: "1rem", padding: "0.75rem", background: "#fff8e5" }}>{detail.notice}</p>
      ) : null}
      <p style={{ marginTop: "1.5rem", color: "#555", fontSize: "0.9rem" }}>
        Accept/decline uses <code>POST /api/chapter/dj/assignment/respond</code> when your assignment is
        awaiting response and the booking is in review.
      </p>
    </main>
  );
}
