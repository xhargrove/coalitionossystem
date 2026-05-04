import { ChapterTeamInviteForm } from "@/components/chapter/ChapterTeamInviteForm";
import { findPermissionMembership, findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterTeamPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  if (!findPermissionMembership(context, "people.invite")) {
    redirect("/chapter");
  }
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter overview</a>
      </p>
      <h1 className="cos-page-title">Invite people</h1>
      <p className="cos-page-subtitle">
        Add someone to <strong>{m.chapterName}</strong>. We email them a secure link (via Supabase) to choose a password
        and sign in. New accounts start as <strong>invited</strong> until you or HQ activate them per your process.
      </p>
      <div className="cos-panel" style={{ marginTop: "1.25rem" }}>
        <h2 className="cos-section-title">Send invite</h2>
        <p className="cos-muted-block" style={{ marginTop: 0 }}>
          Set <code className="cos-code">NEXT_PUBLIC_SITE_URL</code> in your deployment to your public app URL (e.g.{" "}
          <code className="cos-code">https://app.yourdomain.com</code>) so the email link returns people to this site
          after they set a password.
        </p>
        <ChapterTeamInviteForm chapterId={m.chapterId} />
      </div>
      <p className="cos-muted-block" style={{ marginTop: "1.5rem" }}>
        <strong>Creating a new chapter</strong> is done from HQ. As chapter lead you add the team here after the chapter
        exists.
      </p>
    </main>
  );
}
