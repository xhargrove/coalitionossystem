import { findPermissionMembership, requireUserContext } from "@/lib/auth/context";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { listMembershipsForChapterRoster } from "@/lib/server/membershipOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterRosterPage() {
  const context = await requireUserContext();
  if (!findPermissionMembership(context, "chapter.roster.view")) {
    redirect("/");
  }

  let data: Awaited<ReturnType<typeof listMembershipsForChapterRoster>> | null = null;
  try {
    data = await listMembershipsForChapterRoster();
  } catch (error) {
    if (isChapterOperationError(error) && (error.statusCode === 401 || error.statusCode === 403)) {
      redirect("/");
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1200 }}>
      <h1>Chapter roster</h1>
      <p>
        Chapter-scoped roster (single chapter per your active membership). Mutations are enforced
        server-side and in the database.
      </p>
      <section style={{ marginTop: "1rem" }}>
        <h2>Members</h2>
        {data.memberships.length === 0 ? (
          <p>No memberships in this chapter yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>User id</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Role</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Status</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Contact</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>Display</th>
              </tr>
            </thead>
            <tbody>
              {data.memberships.map((row) => (
                <tr key={row.id}>
                  <td style={{ padding: "0.35rem 0", fontSize: 12 }}>{row.user_id}</td>
                  <td>{row.role}</td>
                  <td>{row.status}</td>
                  <td>{row.contact_email ?? "—"}</td>
                  <td>{row.display_name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section style={{ marginTop: "1.5rem" }}>
        <h2>Chapter API</h2>
        <ul>
          <li>
            <code>POST /api/chapter/people/invite</code>
          </li>
          <li>
            <code>PATCH /api/chapter/memberships/:id/status</code>
          </li>
          <li>
            <code>PATCH /api/chapter/memberships/:id/profile</code>
          </li>
          <li>
            <code>PATCH /api/chapter/roster/:membershipId/role</code>
          </li>
        </ul>
      </section>
    </main>
  );
}
