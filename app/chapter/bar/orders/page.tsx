import { BarOrdersQueueClient } from "@/components/bar/BarOrdersQueueClient";
import {
  findChapterViewMembership,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBarOrdersPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  if (!hasPermission(m.role, "bar.orders.fulfill")) {
    return (
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Bar orders</h1>
        <p className="cos-page-subtitle">Your role does not include fulfilling bar orders for this chapter.</p>
      </main>
    );
  }

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href="/chapter/bar">← Bar setup</a>
      </p>
      <h1 className="cos-page-title">Bar orders</h1>
      <p className="cos-page-subtitle">
        Paid Stripe checkouts for <strong>{m.chapterName}</strong>. Polls every few seconds.
      </p>
      <BarOrdersQueueClient chapterId={m.chapterId} />
    </main>
  );
}
