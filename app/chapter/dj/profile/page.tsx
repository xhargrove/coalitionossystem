import { DjProfileForm } from "@/components/dj/DjProfileForm";
import {
  findDjPortalMembership,
  requireUserContext,
  resolveDjPortalChapterId
} from "@/lib/auth/context";
import { getDjChapterProfileForUser } from "@/lib/server/djProfileOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DjProfilePage({
  searchParams
}: {
  searchParams?: { chapterId?: string; next?: string };
}) {
  const context = await requireUserContext();

  const resolved = resolveDjPortalChapterId(context, searchParams?.chapterId);
  if (resolved.ok === false && resolved.code === "chapter_context_required") {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">DJ profile</h1>
        <p className="cos-page-subtitle">Pick a chapter to set up your partner profile.</p>
        <ul className="cos-list">
          {resolved.options.map((o) => (
            <li key={o.chapterId}>
              <a href={`/chapter/dj/profile?chapterId=${encodeURIComponent(o.chapterId)}`}>{o.chapterName}</a>
            </li>
          ))}
        </ul>
      </main>
    );
  }

  if (!resolved.ok || !findDjPortalMembership(context, resolved.chapterId)) {
    redirect("/chapter/dj");
  }

  const chapterId = resolved.chapterId;
  const profile = await getDjChapterProfileForUser(context.userId, chapterId);
  const membership = findDjPortalMembership(context, chapterId)!;

  const complete = profile?.onboardingCompletedAt != null;

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href={`/chapter/dj?chapterId=${encodeURIComponent(chapterId)}`}>← DJ workspace</a>
      </p>
      <h1 className="cos-page-title">{complete ? "DJ profile" : "Complete your DJ profile"}</h1>
      <p className="cos-page-subtitle">
        {membership.chapterName} — your partner profile helps chapter ops route gigs and outreach. You can update these
        fields anytime.
      </p>
      {!complete ? (
        <section className="cos-callout" style={{ marginBottom: "1.25rem" }}>
          <p style={{ margin: 0 }}>
            One quick step after you sign in: save your public name to unlock the rest of the DJ workspace for this
            chapter.
          </p>
        </section>
      ) : null}
      <div className="cos-panel">
        <h2 className="cos-section-title">Details</h2>
        <DjProfileForm
          chapterId={chapterId}
          nextPath={searchParams?.next ?? null}
          initial={{
            stageName: profile?.stageName ?? "",
            primaryCity: profile?.primaryCity ?? "",
            phone: profile?.phone ?? "",
            shortBio: profile?.shortBio ?? ""
          }}
        />
      </div>
    </main>
  );
}
