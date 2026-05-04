import { findHqPermission, requireUserContext } from "@/lib/auth/context";
import {
  listLifecyclePolicyAudit,
  listLifecyclePolicyQueue
} from "@/lib/server/lifecyclePolicyOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqLifecyclePolicyPage() {
  const context = await requireUserContext();
  if (!findHqPermission(context, "lifecycle.policy.view")) {
    redirect("/hq");
  }

  let queue: Awaited<ReturnType<typeof listLifecyclePolicyQueue>>;
  let audit: Awaited<ReturnType<typeof listLifecyclePolicyAudit>>;
  try {
    queue = await listLifecyclePolicyQueue();
    audit = await listLifecyclePolicyAudit(undefined, 30);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 401) {
      redirect("/");
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--xl">
        <h1 className="cos-page-title">Lifecycle policy</h1>
        <p className="cos-page-subtitle">
          Queue and audit trail from finance signals. Approvals and overrides still run through secure HQ workflows —
          this screen is read-only so nothing bypasses policy checks.
        </p>
        <section className="cos-panel">
          <h2>Policy Queue</h2>
          {queue.length === 0 ? (
            <p>No policy items yet.</p>
          ) : (
            <div className="cos-table-wrap">
              <table className="cos-table">
                <thead>
                  <tr>
                    <th>Chapter</th>
                    <th>Standing</th>
                    <th>Policy State</th>
                    <th>Recommended Action</th>
                    <th>Allowed Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((item) => (
                    <tr key={item.chapter.id}>
                      <td>{item.chapter.name}</td>
                      <td>{item.standing}</td>
                      <td>{item.policy.state}</td>
                      <td>{item.policy.recommendedAction}</td>
                      <td>{item.policy.allowedActions.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="cos-panel">
          <h2>Recent Governance Events</h2>
          {audit.length === 0 ? (
            <p>No governance events yet.</p>
          ) : (
            <ul>
              {audit.map((evt) => (
                <li key={evt.id as string}>
                  <code className="cos-code">{evt.event_type as string}</code> chapter={evt.chapter_id as string} at{" "}
                  {String(evt.created_at)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
  );
}
