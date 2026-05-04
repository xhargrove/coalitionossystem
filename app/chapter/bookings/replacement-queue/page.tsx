import { findChapterBookingEditor, findHqBookingsView, requireUserContext } from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { listDeclinedAssignmentsNeedingReplacement } from "@/lib/server/bookingExecutionOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterReplacementQueuePage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const chapterId = searchParams?.chapterId;
  if (!chapterId) {
    return (
      <main className="cos-main cos-main--md">
          <p className="cos-page-subtitle">Add <code className="cos-code">?chapterId=</code> to open the declined-assignment queue for a chapter.</p>
        </main>
    );
  }

  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const canSee =
    (!!hq && hasPermission(hq.role, "bookings.reassign")) ||
    (!!editor && hasPermission(editor.role, "bookings.reassign"));
  if (!canSee) {
    redirect("/chapter");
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
    <main className="cos-main cos-main--md">
        <p className="cos-backlink">
          <a href={`/chapter/bookings?chapterId=${encodeURIComponent(chapterId)}`}>← Chapter bookings</a>
        </p>
        <h1 className="cos-page-title">Declined assignments</h1>
        <p className="cos-page-subtitle">Operational queue — DJs who declined and still need a replacement.</p>
        {snapshot.items.length === 0 ? (
          <p>No declined assignments in this chapter right now.</p>
        ) : (
          <ul className="cos-list">
            {snapshot.items.map((row) => (
              <li key={row.participantId}>
                <strong>{row.eventTitle}</strong> · booking <code className="cos-code">{row.bookingId}</code> ·
                participant <code className="cos-code">{row.participantId}</code> · status {row.bookingStatus}
                <div style={{ marginTop: "0.35rem" }}>
                  <a href={`/chapter/bookings/${row.bookingId}?chapterId=${encodeURIComponent(chapterId)}`}>
                    Open booking
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
  );
}
