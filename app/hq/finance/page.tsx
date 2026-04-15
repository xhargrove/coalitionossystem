import { findHqPermission, requireUserContext } from "@/lib/auth/context";
import {
  listChapterFinanceStandingSnapshots,
  listObligationsForHq
} from "@/lib/server/financeOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqFinancePage() {
  const context = await requireUserContext();
  if (!findHqPermission(context, "finance.hq.view")) {
    redirect("/hq");
  }

  let obligations: Awaited<ReturnType<typeof listObligationsForHq>>;
  let snapshots: Awaited<ReturnType<typeof listChapterFinanceStandingSnapshots>>;
  try {
    obligations = await listObligationsForHq();
    snapshots = await listChapterFinanceStandingSnapshots();
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 401) {
      redirect("/");
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1200 }}>
      <h1>HQ Finance</h1>
      <p>
        Read models are backed by fee obligations, payments, and an append-only financial event log.
        Mutations use <code>/api/hq/finance/*</code> (HQ-only, permission-gated).
        Lifecycle governance is handled separately in <a href="/hq/lifecycle-policy">HQ Lifecycle Policy</a>.
      </p>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Standing & Restriction Readiness</h2>
        {snapshots.length === 0 ? (
          <p>No chapter finance snapshots available yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "0.5rem" }}>Chapter</th>
                <th style={{ padding: "0.5rem" }}>Standing</th>
                <th style={{ padding: "0.5rem" }}>Overdue Net</th>
                <th style={{ padding: "0.5rem" }}>Recommendation</th>
                <th style={{ padding: "0.5rem" }}>Reason Codes</th>
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s) => (
                <tr key={s.chapter.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "0.5rem" }}>{s.chapter.name}</td>
                  <td style={{ padding: "0.5rem" }}>{s.standing}</td>
                  <td style={{ padding: "0.5rem" }}>
                    {(s.metrics.overdueNetUnpaidMinor as number) / 100}
                  </td>
                  <td style={{ padding: "0.5rem" }}>
                    {s.restrictionReadiness.recommendedAction}
                  </td>
                  <td style={{ padding: "0.5rem" }}>
                    {(s.restrictionReadiness.reasonCodes as string[]).join(", ") || "none"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Obligations</h2>
        {obligations.length === 0 ? (
          <p>No fee obligations recorded yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "0.5rem" }}>Chapter ID</th>
                <th style={{ padding: "0.5rem" }}>Period</th>
                <th style={{ padding: "0.5rem" }}>Due</th>
                <th style={{ padding: "0.5rem" }}>Amount</th>
                <th style={{ padding: "0.5rem" }}>Paid</th>
                <th style={{ padding: "0.5rem" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {obligations.map((row) => {
                return (
                  <tr key={row.id as string} style={{ borderBottom: "1px solid #eee" }}>
                    <td style={{ padding: "0.5rem" }}>
                      <code>{row.chapter_id as string}</code>
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {String(row.billing_period_start)} → {String(row.billing_period_end)}
                    </td>
                    <td style={{ padding: "0.5rem" }}>{String(row.due_at)}</td>
                    <td style={{ padding: "0.5rem" }}>
                      {(row.amount_minor as number) / 100} {row.currency as string}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      {(row.paid_minor as number) / 100} {row.currency as string}
                    </td>
                    <td style={{ padding: "0.5rem" }}>{row.status as string}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>API</h2>
        <ul>
          <li>
            <code>GET /api/hq/finance/obligations</code>
          </li>
          <li>
            <code>POST /api/hq/finance/obligations</code>
          </li>
          <li>
            <code>POST /api/hq/finance/payments</code>
          </li>
          <li>
            <code>GET /api/hq/finance/chapters/:chapterId/snapshot</code>
          </li>
          <li>
            <code>GET /api/hq/finance/snapshots</code>
          </li>
          <li>
            <code>GET /api/hq/finance/events</code>
          </li>
        </ul>
      </section>
    </main>
  );
}
