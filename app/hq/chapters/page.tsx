import { HqCreateChapterForm } from "@/app/hq/chapters/HqCreateChapterForm";
import { findPermissionMembership, requireUserContext } from "@/lib/auth/context";
import { chapterStatusAccessMessage } from "@/lib/domain/chapterLifecycle";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { listChaptersForHq, listNetworksForChapterCreate } from "@/lib/server/chapterOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqChapterOperationsPage() {
  const context = await requireUserContext();
  const allowed = findPermissionMembership(context, "chapter.manage");
  if (!allowed) {
    redirect("/hq");
  }

  const canCreate = !!findPermissionMembership(context, "chapter.create");

  let networks: Awaited<ReturnType<typeof listNetworksForChapterCreate>> = [];
  if (canCreate) {
    try {
      networks = await listNetworksForChapterCreate();
    } catch {
      networks = [];
    }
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
    <main className="cos-main cos-main--xl">
      <p className="cos-backlink">
        <a href="/hq">← HQ overview</a>
      </p>
      <p className="cos-ops-kicker">HQ chapters</p>
      <h1 className="cos-page-title">Chapter operations</h1>
      <p className="cos-page-subtitle">
        Create and review chapters. Status transitions and head assignment use server-backed flows (permission-gated).
      </p>

      <section className="cos-panel">
        <h2 className="cos-section-title">Create chapter</h2>
        {canCreate ? (
          networks.length === 0 ? (
            <p className="cos-empty-honest">
              No networks are visible for your account. Ensure at least one row exists in{" "}
              <code className="cos-code">networks</code> and that your HQ role can read it (see migrations / seed). You
              cannot create a chapter until a network is available.
            </p>
          ) : (
            <HqCreateChapterForm networks={networks} />
          )
        ) : (
          <p className="cos-empty-honest">
            Your role does not include <code className="cos-code">chapter.create</code> — you can list chapters but
            cannot create from the UI.
          </p>
        )}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title">Chapters</h2>
        {chapters.length === 0 ? (
          <p className="cos-empty-honest">No chapters yet — create one above (requires create permission).</p>
        ) : (
          <ul className="cos-list">
            {chapters.map((chapter) => (
              <li key={chapter.id}>
                <strong>{chapter.name}</strong> ({chapter.slug}) — status: {chapter.status}
                {chapter.city ? ` · ${chapter.city}` : ""}
                {chapter.region ? ` · ${chapter.region}` : ""}
                {chapterStatusAccessMessage(chapter.status) ? (
                  <div className="cos-muted-block" style={{ marginTop: "0.35rem", marginBottom: 0 }}>
                    {chapterStatusAccessMessage(chapter.status)}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
