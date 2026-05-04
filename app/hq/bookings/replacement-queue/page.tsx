import { findChapterBookingEditor, findHqBookingsView, requireUserContext } from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import { listChaptersForHqBookingNavigation } from "@/lib/server/bookingOperations";
import { listDeclinedAssignmentsNeedingReplacement } from "@/lib/server/bookingExecutionOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqReplacementQueuePage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();
  const chapterId = searchParams?.chapterId;
  const hq = findHqBookingsView(context);

  if (!chapterId) {
    if (!hq) {
      redirect("/hq/bookings");
    }
    const chapters = await listChaptersForHqBookingNavigation();
    return (
      <main className="cos-main cos-main--lg">
        <p className="cos-backlink">
          <a href="/hq/bookings">← HQ bookings</a>
        </p>
        <h1 className="cos-page-title">Declined assignments</h1>
        <p className="cos-page-subtitle">
          Choose a chapter to load the declined-assignment queue (HQ cross-chapter entry point).
        </p>
        {chapters.length === 0 ? (
          <p className="cos-empty-honest">No chapters visible to your session.</p>
        ) : (
          <div className="cos-ops-action-grid">
            {chapters.map((c) => (
              <a
                key={c.id as string}
                className="cos-ops-action"
                href={`/hq/bookings/replacement-queue?chapterId=${encodeURIComponent(c.id as string)}`}
              >
                <p className="cos-ops-action__title">{c.name as string}</p>
                <p className="cos-ops-action__meta">Status: {c.status as string}</p>
                <span className="cos-ops-action__go">Open queue →</span>
              </a>
            ))}
          </div>
        )}
      </main>
    );
  }

  const editor = findChapterBookingEditor(context, chapterId);
  const allowed =
    (!!hq && hasPermission(hq.role, "bookings.reassign")) ||
    (!!editor && hasPermission(editor.role, "bookings.reassign"));
  if (!allowed) {
    redirect("/hq/bookings");
  }

  let snapshot: Awaited<ReturnType<typeof listDeclinedAssignmentsNeedingReplacement>>;
  try {
    snapshot = await listDeclinedAssignmentsNeedingReplacement(chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--md">
          <p className="cos-page-subtitle">Forbidden.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href="/hq/bookings">← HQ bookings</a> ·{" "}
        <a href="/hq/bookings/replacement-queue">All chapters</a>
      </p>
      <h1 className="cos-page-title">Declined assignments</h1>
      <p className="cos-page-subtitle">
        Chapter scope: <code className="cos-code">{chapterId}</code> — DJs who declined and still need a replacement.
      </p>
      {snapshot.items.length === 0 ? (
        <p className="cos-empty-honest">No declined assignments in this chapter right now.</p>
      ) : (
        <ul className="cos-list">
          {snapshot.items.map((row) => (
            <li key={row.participantId}>
              <strong>{row.eventTitle}</strong> · booking{" "}
              <a href={`/hq/bookings/${row.bookingId}`}>
                <code className="cos-code">{row.bookingId}</code>
              </a>{" "}
              · participant <code className="cos-code">{row.participantId}</code> · status {row.bookingStatus}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
