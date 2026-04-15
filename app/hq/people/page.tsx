import { findPermissionMembership, requireUserContext } from "@/lib/auth/context";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { listMembershipsHqDirectory } from "@/lib/server/membershipOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqPeoplePage() {
  const context = await requireUserContext();
  if (!findPermissionMembership(context, "people.hq.directory")) {
    redirect("/hq");
  }

  let rows: Awaited<ReturnType<typeof listMembershipsHqDirectory>> = [];
  try {
    rows = await listMembershipsHqDirectory();
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      redirect("/hq");
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1200 }}>
      <h1>HQ People &amp; memberships</h1>
      <p>
        Cross-chapter directory (server-enforced). Invite and provision use the documented API
        routes; full UI flows arrive in later iterations.
      </p>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Memberships</h2>
        {rows.length === 0 ? (
          <p>No memberships visible.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Chapter</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Role</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Status</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Contact</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Display</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row: (typeof rows)[number]) => {
                const rawCh = row.chapter as
                  | { name?: string; slug?: string; status?: string }
                  | { name?: string; slug?: string; status?: string }[]
                  | null;
                const ch = Array.isArray(rawCh) ? rawCh[0] : rawCh;
                return (
                  <tr key={row.id}>
                    <td style={{ padding: "0.35rem 0" }}>{ch?.name ?? row.chapter_id}</td>
                    <td>{row.role}</td>
                    <td>{row.status}</td>
                    <td>{row.contact_email ?? "—"}</td>
                    <td>{row.display_name ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>API (honest)</h2>
        <ul>
          <li>
            <code>GET /api/hq/people/directory</code>
          </li>
          <li>
            <code>POST /api/hq/people/invite</code> — body: email, chapterId, role
          </li>
          <li>
            <code>POST /api/hq/people/provision</code> — HQ-only; email, password, chapterId, role
          </li>
          <li>
            <code>PATCH /api/hq/people/memberships/:id/status</code> — body: status
          </li>
          <li>
            <code>PATCH /api/hq/people/memberships/:id/profile</code> — body: displayName, internalNotes
          </li>
        </ul>
      </section>
    </main>
  );
}
