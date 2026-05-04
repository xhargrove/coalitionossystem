import { BitbChapterStaffClient } from "@/components/bitb/BitbChapterStaffClient";
import {
  findChapterViewMembership,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { isBitbError } from "@/lib/bitb/errors";
import { loadChapterBitbWorkspace } from "@/lib/bitb/operations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBitbPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  if (!hasPermission(m.role, "bitb.chapter.manage")) {
    redirect("/chapter");
  }

  let workspace: Awaited<ReturnType<typeof loadChapterBitbWorkspace>>;
  try {
    workspace = await loadChapterBitbWorkspace(context, m.chapterId);
  } catch (error) {
    if (isBitbError(error)) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Back In the Booth</h1>
          <p>{error.message}</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter overview</a>
      </p>
      <h1 className="cos-page-title">Back In the Booth</h1>
      <p className="cos-page-subtitle">
        QR checkout on your chapter Stripe account ($200 / $100 DJ split by default). Separate from bar sales.
      </p>

      <BitbChapterStaffClient
        chapterId={m.chapterId}
        chapterName={m.chapterName}
        initialOffer={workspace.offer}
        initialDjs={workspace.djs}
      />
    </main>
  );
}
