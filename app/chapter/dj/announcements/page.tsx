import { requireUserContext, resolveDjPortalChapterId } from "@/lib/auth/context";
import { redirectIfDjOnboardingIncomplete } from "@/lib/auth/djOnboarding";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Placeholder for future email / SMS blasts to fans or talent pools; operators send most campaigns from email tools today.
 */
export default async function DjAnnouncementsPage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();
  const resolved = resolveDjPortalChapterId(context, searchParams?.chapterId);
  if (resolved.ok === false && resolved.code === "chapter_context_required") {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">Pick a chapter</h1>
        <ul className="cos-list">
          {resolved.options.map((o) => (
            <li key={o.chapterId}>
              <a href={`/chapter/dj/announcements?chapterId=${encodeURIComponent(o.chapterId)}`}>{o.chapterName}</a>
            </li>
          ))}
        </ul>
      </main>
    );
  }
  if (resolved.ok === false) {
    redirect("/chapter");
  }

  await redirectIfDjOnboardingIncomplete(context.userId, resolved.chapterId);

  return (
    <main className="cos-main cos-main--md">
      <h1 className="cos-page-title">Announcements &amp; outreach</h1>
      <p className="cos-page-subtitle">
        Full automated blast ordering is still future work. For now, run real outreach through your chapter&apos;s tools,
        then record <strong>illustrative</strong> blast sales on the fixed package under{" "}
        <a href={`/chapter/dj/activity?chapterId=${encodeURIComponent(resolved.chapterId)}`}>Ledger</a> so your simulated
        earnings stay on record (no payments in-app).
      </p>
      <section className="cos-panel">
        <h2 className="cos-section-title">Today</h2>
        <p className="cos-empty-honest" style={{ marginBottom: 0 }}>
          Use <strong>Gigs</strong> for show assignments. Log illustrative email blast sales (fixed economics) under{" "}
          <a href={`/chapter/dj/activity?chapterId=${encodeURIComponent(resolved.chapterId)}`}>
            <strong>Ledger</strong>
          </a>{" "}
          — no money moves in-app.
        </p>
      </section>
    </main>
  );
}
