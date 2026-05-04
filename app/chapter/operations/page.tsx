import { ChapterHeadEventFeePolicyCallout } from "@/components/chapter/ChapterHeadEventFeePolicyCallout";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { chapterStatusAccessMessage } from "@/lib/domain/chapterLifecycle";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { getLocalChapterOperationsView } from "@/lib/server/chapterOperations";
import {
  formatMembershipStatus,
  formatRoleLabel,
  rosterAccountEmail,
  rosterPersonLabel
} from "@/lib/product/formatting";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterOperationsPage() {
  await redirectDjOnlyToPortal();
  let view: Awaited<ReturnType<typeof getLocalChapterOperationsView>>;
  try {
    view = await getLocalChapterOperationsView();
  } catch (error) {
    if (isChapterOperationError(error) && (error.statusCode === 401 || error.statusCode === 403)) {
      redirect("/");
    }
    throw error;
  }

  const { actorMembership, chapter, roster, canViewRosterPii, semantics } = view;
  const statusMessage = chapterStatusAccessMessage(chapter.status);

  const rosterNote = semantics.rosterMutationsChapterHead
    ? "As Chapter Head you can adjust eligible roles when this chapter is active (via approved tools)."
    : semantics.rosterMutationsHq
      ? "Chapter-led roster edits may be limited right now; HQ can still act where policy allows."
      : "Roster edits aren’t available for this chapter in its current state.";

  return (
    <main className="cos-main cos-main--xl">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter overview</a>
      </p>
      <h1 className="cos-page-title">Chapter overview</h1>
      <p className="cos-page-subtitle">
        Your workspace as <strong>{formatRoleLabel(actorMembership.role)}</strong> for{" "}
        <strong>{chapter.name}</strong>.
      </p>
      <p>
        Status: <strong>{chapter.status}</strong> · posture: <strong>{semantics.futureOperationalPosture}</strong>
      </p>
      {statusMessage ? (
        <section className="cos-callout" style={{ marginTop: "1rem" }}>
          <p style={{ margin: 0 }}>{statusMessage}</p>
        </section>
      ) : null}
      <ChapterHeadEventFeePolicyCallout role={actorMembership.role} />
      <section className="cos-panel">
        <h2 className="cos-section-title">Chapter profile</h2>
        <p>{chapter.profile_summary ?? "No short profile yet."}</p>
        <p>
          Location: {chapter.city ?? "—"}, {chapter.region ?? "—"}
        </p>
      </section>
      <section className="cos-panel">
        <h2 className="cos-section-title">Team snapshot</h2>
        {roster.length === 0 ? (
          <p className="cos-empty-honest">No one is listed for this chapter yet.</p>
        ) : (
          <div className="cos-table-wrap">
            <table className="cos-table">
              <thead>
                <tr>
                  <th>Name</th>
                  {canViewRosterPii ? <th>Email</th> : null}
                  {canViewRosterPii ? <th>User ID</th> : null}
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((entry) => (
                  <tr key={entry.id}>
                    <td>{rosterPersonLabel(entry)}</td>
                    {canViewRosterPii ? <td>{rosterAccountEmail(entry)}</td> : null}
                    {canViewRosterPii ? (
                      <td style={{ fontSize: "0.8rem", fontFamily: "ui-monospace, monospace" }}>{entry.user_id}</td>
                    ) : null}
                    <td>{formatRoleLabel(entry.role)}</td>
                    <td>{formatMembershipStatus(entry.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="cos-muted-block" style={{ marginTop: "1rem", marginBottom: 0 }}>
          {canViewRosterPii ? null : (
            <>
              Sign-in email and user ids are shown only to Coalition platform owners (super admins).{" "}
            </>
          )}
          {rosterNote} Open <a href="/chapter/roster">Team roster</a> for the full directory when you have access.
        </p>
      </section>
    </main>
  );
}
