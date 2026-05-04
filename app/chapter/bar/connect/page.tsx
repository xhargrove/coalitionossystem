import { BarConnectActionsClient } from "@/components/bar/BarConnectActionsClient";
import {
  findChapterViewMembership,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { loadChapterBarWorkspace } from "@/lib/bar/operations";
import { isBarError } from "@/lib/bar/errors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBarConnectPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  if (!hasPermission(m.role, "bar.stripe.connect")) {
    return (
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Stripe Connect</h1>
        <p className="cos-page-subtitle">Only chapter heads can link the bank account for bar sales.</p>
      </main>
    );
  }

  let stripe: Awaited<ReturnType<typeof loadChapterBarWorkspace>>["stripe"] = null;
  try {
    const w = await loadChapterBarWorkspace(context, m.chapterId);
    stripe = w.stripe;
  } catch (error) {
    if (isBarError(error)) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Stripe Connect</h1>
          <p>{error.message}</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href="/chapter/bar">← Bar setup</a>
      </p>
      <h1 className="cos-page-title">Stripe Connect</h1>
      <p className="cos-page-subtitle">
        Connect Stripe Express for <strong>{m.chapterName}</strong>. Customer bar tabs hit this connected account;
        Coalition collects a platform fee per checkout.
      </p>

      <BarConnectActionsClient
        chapterId={m.chapterId}
        chargesEnabled={Boolean(stripe?.chargesEnabled)}
        payoutsEnabled={Boolean(stripe?.payoutsEnabled)}
      />

      <section className="cos-panel" style={{ marginTop: "1.25rem" }}>
        <h2 className="cos-section-title">Requirements snapshot</h2>
        <pre
          className="cos-code"
          style={{ whiteSpace: "pre-wrap", fontSize: "0.85rem", margin: 0 }}
        >
          {JSON.stringify(stripe?.requirements ?? {}, null, 2)}
        </pre>
      </section>
    </main>
  );
}
