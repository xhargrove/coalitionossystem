import { ChapterHeadEventFeePolicyCallout } from "@/components/chapter/ChapterHeadEventFeePolicyCallout";
import { findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { getChapterFinanceSnapshot } from "@/lib/server/financeOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterFinancePage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    redirect("/");
  }

  let snapshot: Awaited<ReturnType<typeof getChapterFinanceSnapshot>>;
  try {
    snapshot = await getChapterFinanceSnapshot(membership.chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--md">
            <h1 className="cos-page-title">Chapter finance</h1>
            <p className="cos-page-subtitle">Your role does not include finance visibility for this chapter.</p>
          </main>
      );
    }
    if (isChapterOperationError(error) && error.statusCode === 401) {
      redirect("/");
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Chapter finance</h1>
        <p>
          Chapter: <strong>{snapshot.chapter.name}</strong> · Status: <strong>{snapshot.chapter.status}</strong>
        </p>
        <p>
          Fee standing: <strong>{snapshot.standing}</strong>
        </p>
        <p>
          Restriction readiness: <strong>{snapshot.restrictionReadiness.recommendedAction}</strong> · reasons:{" "}
          <code className="cos-code">
            {(snapshot.restrictionReadiness.reasonCodes as string[]).join(", ") || "none"}
          </code>
        </p>
        {snapshot.restrictionReadiness.recommendedAction !== "none" ? (
          <p className="cos-warning-text">
            HQ lifecycle policy review may apply additional operational controls if finance conditions do not improve.
          </p>
        ) : null}
        {snapshot.blockedMessage ? (
          <section className="cos-callout" style={{ marginTop: "1rem" }}>
            <p style={{ margin: 0 }}>{snapshot.blockedMessage}</p>
          </section>
        ) : null}
        <ChapterHeadEventFeePolicyCallout role={membership.role} />
        <section className="cos-panel">
          <h2>Finance snapshot</h2>
          <ul>
            <li>Open obligations: {snapshot.metrics.openCount}</li>
            <li>Due now: {snapshot.metrics.dueCount}</li>
            <li>Overdue: {snapshot.metrics.overdueCount}</li>
            <li>Net unpaid: {(snapshot.metrics.netUnpaidMinor as number) / 100}</li>
            <li>Paid this period: {(snapshot.metrics.paidThisPeriodMinor as number) / 100}</li>
          </ul>
        </section>
        <section className="cos-panel">
          <h2>Obligations</h2>
          {snapshot.obligations.length === 0 ? (
            <p>No fee obligations recorded for this chapter.</p>
          ) : (
            <ul className="cos-list">
              {snapshot.obligations.map((o) => (
                <li key={o.id as string}>
                  Due {String(o.due_at)} — {(o.amount_minor as number) / 100} {o.currency as string} (paid{" "}
                  {(o.paid_minor as number) / 100}) — {o.status as string}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="cos-panel">
          <h2>Recent events</h2>
          {snapshot.events.length === 0 ? (
            <p>No financial events yet.</p>
          ) : (
            <ul>
              {snapshot.events.map((e) => (
                <li key={e.id as string}>
                  <code className="cos-code">{e.event_type as string}</code> @ {String(e.created_at)}
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="cos-muted-block" style={{ marginBottom: 0 }}>
          Read-only view. Payments and adjustments are recorded by HQ via controlled APIs.
        </p>
      </main>
  );
}
