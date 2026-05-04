import { findPermissionMembership, requireUserContext } from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { listMembershipsForChapterRoster } from "@/lib/server/membershipOperations";
import {
  formatMembershipStatus,
  formatRoleLabel,
  rosterAccountEmail,
  rosterPersonLabel
} from "@/lib/product/formatting";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterRosterPage() {
  await redirectDjOnlyToPortal();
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
    <main className="cos-main cos-main--xl">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter overview</a>
      </p>
      <h1 className="cos-page-title">Team roster</h1>
      <p className="cos-page-subtitle">
        People in your chapter with their Coalition roles. Updates go through approved workflows — not from this table.
      </p>

      <section className="cos-panel">
        <h2 className="cos-section-title">People</h2>
        {data.memberships.length === 0 ? (
          <p className="cos-empty-honest">No one is listed for this chapter yet.</p>
        ) : (
          <div className="cos-table-wrap">
            <table className="cos-table">
              <thead>
                <tr>
                  <th>Name</th>
                  {data.canViewRosterPii ? <th>Email</th> : null}
                  {data.canViewRosterPii ? <th>User ID</th> : null}
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.memberships.map((row) => (
                  <tr key={row.id}>
                    <td>{rosterPersonLabel(row)}</td>
                    {data.canViewRosterPii ? <td>{rosterAccountEmail(row)}</td> : null}
                    {data.canViewRosterPii ? (
                      <td style={{ fontSize: "0.8rem", fontFamily: "ui-monospace, monospace" }}>{row.user_id}</td>
                    ) : null}
                    <td>{formatRoleLabel(row.role)}</td>
                    <td>{formatMembershipStatus(row.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.canViewRosterPii ? (
          <p className="cos-muted-block" style={{ marginTop: "1rem", marginBottom: 0 }}>
            <strong>Email</strong> is the sign-in address when the server can read Auth metadata; otherwise it falls back
            to the contact saved on the person&apos;s record. <strong>User ID</strong> is the stable Coalition account id
            for support logs.
          </p>
        ) : (
          <p className="cos-muted-block" style={{ marginTop: "1rem", marginBottom: 0 }}>
            You can see who is in the chapter and their role. <strong>Email and user ids</strong> are limited to Coalition
            platform owners (super admins).
          </p>
        )}
      </section>
    </main>
  );
}
