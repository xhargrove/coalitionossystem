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
    <main className="cos-main cos-main--xl">
        <h1 className="cos-page-title">HQ Finance</h1>
        <p className="cos-page-subtitle">
          Fee obligations, standing snapshots, and financial events from your Supabase project (RLS + server checks).
          Recording payments and creating obligations use the same permission gates as the JSON routes — this screen is
          read-focused. Lifecycle governance is separate:{" "}
          <a href="/hq/lifecycle-policy">HQ Lifecycle Policy</a>.
        </p>
        <section className="cos-panel">
          <h2>Standing & Restriction Readiness</h2>
          {snapshots.length === 0 ? (
            <p>No chapter finance snapshots available yet.</p>
          ) : (
            <div className="cos-table-wrap">
              <table className="cos-table">
                <thead>
                  <tr>
                    <th>Chapter</th>
                    <th>Standing</th>
                    <th>Overdue Net</th>
                    <th>Recommendation</th>
                    <th>Reason Codes</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.map((s) => (
                    <tr key={s.chapter.id}>
                      <td>{s.chapter.name}</td>
                      <td>{s.standing}</td>
                      <td>{(s.metrics.overdueNetUnpaidMinor as number) / 100}</td>
                      <td>{s.restrictionReadiness.recommendedAction}</td>
                      <td>{(s.restrictionReadiness.reasonCodes as string[]).join(", ") || "none"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="cos-panel">
          <h2>Obligations</h2>
          {obligations.length === 0 ? (
            <p>No fee obligations recorded yet.</p>
          ) : (
            <div className="cos-table-wrap">
              <table className="cos-table">
                <thead>
                  <tr>
                    <th>Chapter</th>
                    <th>Period</th>
                    <th>Due</th>
                    <th>Amount</th>
                    <th>Paid</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {obligations.map((row) => {
                    const rawCh = row.chapter as { name?: string } | { name?: string }[] | null | undefined;
                    const ch = Array.isArray(rawCh) ? rawCh[0] : rawCh;
                    const chapterLabel = ch?.name ?? (row.chapter_id as string);
                    return (
                    <tr key={row.id as string}>
                      <td>{chapterLabel}</td>
                      <td>
                        {String(row.billing_period_start)} → {String(row.billing_period_end)}
                      </td>
                      <td>{String(row.due_at)}</td>
                      <td>
                        {(row.amount_minor as number) / 100} {row.currency as string}
                      </td>
                      <td>
                        {(row.paid_minor as number) / 100} {row.currency as string}
                      </td>
                      <td>{row.status as string}</td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
  );
}
