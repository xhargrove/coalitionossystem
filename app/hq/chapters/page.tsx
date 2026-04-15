import { findPermissionMembership, requireUserContext } from "@/lib/auth/context";
import { chapterStatusAccessMessage } from "@/lib/domain/chapterLifecycle";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { listChaptersForHq } from "@/lib/server/chapterOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqChapterOperationsPage() {
  const context = await requireUserContext();
  const allowed = findPermissionMembership(context, "chapter.manage");
  if (!allowed) {
    redirect("/hq");
  }

  let chapters: Awaited<ReturnType<typeof listChaptersForHq>> = [];
  try {
    chapters = await listChaptersForHq();
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      redirect("/hq");
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1200 }}>
      <h1>HQ Chapter Operations</h1>
      <p>HQ-authorized roles can create, update, and control chapter state.</p>
      <section
        style={{
          border: "1px solid #ddd",
          borderRadius: 8,
          padding: "1rem",
          marginTop: "1rem"
        }}
      >
        <h2>Create Chapter (API)</h2>
        <p>
          Use <code>POST /api/hq/chapters</code> with network ID, slug, profile, and
          location fields. UI workflows will be expanded in later phases.
        </p>
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Chapters</h2>
        {chapters.length === 0 ? (
          <p>No chapters found. Create the first chapter through HQ chapter API.</p>
        ) : (
          <ul>
            {chapters.map((chapter) => (
              <li key={chapter.id} style={{ marginBottom: "0.75rem" }}>
                <strong>{chapter.name}</strong> ({chapter.slug}) - status: {chapter.status}
                {chapter.city ? ` | city: ${chapter.city}` : ""}
                {chapter.region ? ` | region: ${chapter.region}` : ""}
                {chapterStatusAccessMessage(chapter.status) ? (
                  <div>{chapterStatusAccessMessage(chapter.status)}</div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
