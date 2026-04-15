import { chapterStatusAccessMessage } from "@/lib/domain/chapterLifecycle";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { getLocalChapterOperationsView } from "@/lib/server/chapterOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterOperationsPage() {
  let view: Awaited<ReturnType<typeof getLocalChapterOperationsView>>;
  try {
    view = await getLocalChapterOperationsView();
  } catch (error) {
    if (isChapterOperationError(error) && (error.statusCode === 401 || error.statusCode === 403)) {
      redirect("/");
    }
    throw error;
  }

  const { actorMembership, chapter, roster, semantics } = view;
  const statusMessage = chapterStatusAccessMessage(chapter.status);

  const rosterNote = semantics.rosterMutationsChapterHead
    ? "Chapter Head may update eligible local roles via the roster API when the chapter is active."
    : semantics.rosterMutationsHq
      ? "Local self-serve roster changes are limited in this state; HQ may still act where permitted by role and API."
      : "Roster changes are disabled for this chapter state.";

  return (
    <main style={{ padding: "2rem", maxWidth: 1200 }}>
      <h1>Chapter Operations</h1>
      <p>
        You are operating as <strong>{actorMembership.role}</strong> for{" "}
        <strong>{chapter.name}</strong>.
      </p>
      <p>
        Chapter status: <strong>{chapter.status}</strong> (operational posture:{" "}
        <strong>{semantics.futureOperationalPosture}</strong>)
      </p>
      {statusMessage ? (
        <section
          style={{
            border: "1px solid #f3c969",
            background: "#fff8e5",
            borderRadius: 8,
            padding: "1rem",
            marginTop: "1rem"
          }}
        >
          <p>{statusMessage}</p>
        </section>
      ) : null}
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Chapter Profile</h2>
        <p>{chapter.profile_summary ?? "No chapter profile summary yet."}</p>
        <p>City: {chapter.city ?? "Not set"}</p>
        <p>Region: {chapter.region ?? "Not set"}</p>
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Local Team Roster</h2>
        {roster.length === 0 ? (
          <p>No roster entries yet.</p>
        ) : (
          <ul>
            {roster.map((entry) => (
              <li key={entry.id}>
                user {entry.user_id} - role: {entry.role} - status: {entry.status}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Roster management (API)</h2>
        <p>{rosterNote}</p>
        <p>
          Endpoint: <code>PATCH /api/chapter/roster/:membershipId/role</code> (server-enforced).
        </p>
      </section>
    </main>
  );
}
