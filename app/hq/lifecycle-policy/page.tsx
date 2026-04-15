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
    <main style={{ padding: "2rem", maxWidth: 1200 }}>
      <h1>HQ Lifecycle Policy</h1>
      <p>
        Canonical governance layer for finance-driven lifecycle recommendations. All
        apply/reject/override actions are server-enforced and auditable.
      </p>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Policy Queue</h2>
        {queue.length === 0 ? (
          <p>No policy items yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "0.5rem" }}>Chapter</th>
                <th style={{ padding: "0.5rem" }}>Standing</th>
                <th style={{ padding: "0.5rem" }}>Policy State</th>
                <th style={{ padding: "0.5rem" }}>Recommended Action</th>
                <th style={{ padding: "0.5rem" }}>Allowed Actions</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((item) => (
                <tr key={item.chapter.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "0.5rem" }}>{item.chapter.name}</td>
                  <td style={{ padding: "0.5rem" }}>{item.standing}</td>
                  <td style={{ padding: "0.5rem" }}>{item.policy.state}</td>
                  <td style={{ padding: "0.5rem" }}>{item.policy.recommendedAction}</td>
                  <td style={{ padding: "0.5rem" }}>{item.policy.allowedActions.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>API</h2>
        <ul>
          <li>
            <code>GET /api/hq/lifecycle/policy/queue</code>
          </li>
          <li>
            <code>POST /api/hq/lifecycle/policy/evaluate</code>
          </li>
          <li>
            <code>POST /api/hq/lifecycle/policy/action</code>
          </li>
          <li>
            <code>POST /api/hq/lifecycle/policy/override</code>
          </li>
          <li>
            <code>DELETE /api/hq/lifecycle/policy/override</code>
          </li>
          <li>
            <code>GET /api/hq/lifecycle/policy/audit</code>
          </li>
        </ul>
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Recent Governance Events</h2>
        {audit.length === 0 ? (
          <p>No governance events yet.</p>
        ) : (
          <ul>
            {audit.map((evt) => (
              <li key={evt.id as string} style={{ marginBottom: "0.25rem" }}>
                <code>{evt.event_type as string}</code> chapter={(evt.chapter_id as string)} at{" "}
                {String(evt.created_at)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
