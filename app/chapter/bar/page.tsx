import { ChapterBarWorkspaceClient } from "@/components/bar/ChapterBarWorkspaceClient";
import {
  findChapterViewMembership,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { isBarError } from "@/lib/bar/errors";
import { loadChapterBarWorkspace } from "@/lib/bar/operations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBarPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  if (
    !hasPermission(m.role, "bar.menu.manage") &&
    !hasPermission(m.role, "bar.orders.fulfill") &&
    !hasPermission(m.role, "bar.stripe.connect")
  ) {
    redirect("/chapter");
  }

  let workspace: Awaited<ReturnType<typeof loadChapterBarWorkspace>>;
  try {
    workspace = await loadChapterBarWorkspace(context, m.chapterId);
  } catch (error) {
    if (isBarError(error)) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Bar</h1>
          <p>{error.message}</p>
        </main>
      );
    }
    throw error;
  }

  const canManageMenu = hasPermission(m.role, "bar.menu.manage");
  const canConnectStripe = hasPermission(m.role, "bar.stripe.connect");

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter overview</a>
      </p>
      <h1 className="cos-page-title">Bar sales</h1>
      <p className="cos-page-subtitle">
        QR preset menu + Stripe Checkout on your chapter&apos;s connected account (separate from bookings and DJ
        ledger).
      </p>

      <ChapterBarWorkspaceClient
        chapterId={m.chapterId}
        chapterName={m.chapterName}
        canManageMenu={canManageMenu}
        canConnectStripe={canConnectStripe}
        initialVenue={workspace.venue}
        initialStripe={workspace.stripe}
        initialItems={workspace.items}
      />
    </main>
  );
}
