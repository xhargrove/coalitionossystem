import { findDjPortalMembership, requireUserContext } from "@/lib/auth/context";
import { listDjAssignments } from "@/lib/server/djPortalOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";

export const dynamic = "force-dynamic";

export default async function DjPortalHomePage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();

  let djChapterId: string | undefined;
  if (searchParams?.chapterId && findDjPortalMembership(context, searchParams.chapterId)) {
    djChapterId = searchParams.chapterId;
  } else {
    for (const m of context.memberships) {
      if (m.status !== "active") continue;
      const portal = findDjPortalMembership(context, m.chapterId);
      if (portal) {
        djChapterId = m.chapterId;
        break;
      }
    }
  }

  if (!djChapterId) {
    return (
      <main style={{ padding: "2rem", maxWidth: 720 }}>
        <h1>DJ portal</h1>
        <p>This workspace is for users with an active DJ membership and DJ portal permissions.</p>
        <p>
          <a href="/chapter">← Chapter home</a>
        </p>
      </main>
    );
  }

  let snapshot: Awaited<ReturnType<typeof listDjAssignments>> | null = null;
  try {
    snapshot = await listDjAssignments(djChapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main style={{ padding: "2rem", maxWidth: 720 }}>
          <h1>DJ portal</h1>
          <p>Your role does not allow DJ portal access for this chapter.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 900 }}>
      <p>
        <a href="/chapter">← Chapter</a>
      </p>
      <h1>DJ workspace</h1>
      <p>
        Chapter: <strong>{snapshot.chapter.name as string}</strong>
      </p>
      {snapshot.notice ? (
        <p style={{ padding: "0.75rem", background: "#fff8e5", border: "1px solid #e6d49a" }}>
          {snapshot.notice}
        </p>
      ) : null}
      <section style={{ marginTop: "1.25rem" }}>
        <h2>Assignments</h2>
        {snapshot.assignments.length === 0 ? (
          <p>No active assignments in this chapter.</p>
        ) : (
          <ul>
            {snapshot.assignments.map((a) => {
              if (!a) return null;
              const b = a.booking as { event_title?: string };
              return (
                <li key={String(a.participantId)} style={{ marginBottom: "0.5rem" }}>
                  <a
                    href={`/chapter/dj/bookings/${String(a.bookingId)}?chapterId=${encodeURIComponent(djChapterId)}`}
                  >
                    {b.event_title ?? "Booking"}
                  </a>{" "}
                  — {String(a.assignmentState)} · booking <code>{String(a.bookingId)}</code>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section style={{ marginTop: "1.25rem" }}>
        <h2>More</h2>
        <ul>
          <li>
            <a href={`/chapter/dj/payout?chapterId=${djChapterId}`}>Payout visibility</a>
          </li>
        </ul>
      </section>
      <section style={{ marginTop: "1.5rem", color: "#555", fontSize: "0.95rem" }}>
        <p>
          Operational data only — not a feed or community space. Payout fields show control state, not bank
          transfers.
        </p>
      </section>
    </main>
  );
}
