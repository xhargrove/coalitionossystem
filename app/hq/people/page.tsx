import { findHqPermission, requireUserContext } from "@/lib/auth/context";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { listMembershipsHqDirectory } from "@/lib/server/membershipOperations";
import {
  formatMembershipStatus,
  formatRoleLabel,
  rosterAccountEmail,
  rosterPersonLabel
} from "@/lib/product/formatting";

export const dynamic = "force-dynamic";

export default async function HqPeoplePage() {
  const context = await requireUserContext();
  const allowed = findHqPermission(context, "people.hq.directory");
  if (!allowed) {
    return (
      <main className="cos-main cos-main--md">
        <p className="cos-backlink">
          <a href="/hq">← HQ overview</a>
        </p>
        <h1 className="cos-page-title">People</h1>
        <p className="cos-page-subtitle">
          Your account does not include access to the cross-chapter people list. That is usually HQ admin, finance, or
          compliance — ask your Coalition lead if you need it.
        </p>
        <p className="cos-empty-honest" style={{ marginTop: "1rem" }}>
          You can still use other HQ areas you’re allowed to see.
        </p>
      </main>
    );
  }

  let rows: Awaited<ReturnType<typeof listMembershipsHqDirectory>> = [];
  let loadError: string | null = null;
  try {
    rows = await listMembershipsHqDirectory();
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      loadError = "This list couldn’t be loaded for your session (access blocked).";
    } else {
      throw error;
    }
  }

  return (
    <main className="cos-main cos-main--xl">
      <p className="cos-backlink">
        <a href="/hq">← HQ overview</a>
      </p>
      <p className="cos-ops-kicker">HQ people</p>
      <h1 className="cos-page-title">People directory</h1>
      <p className="cos-page-subtitle">
        Everyone Coalition ties to a chapter, with role and status. What you see follows your permissions.
      </p>

      {loadError ? (
        <p className="cos-callout" role="alert">
          {loadError}
        </p>
      ) : null}

      <section className="cos-panel">
        <h2 className="cos-section-title">All chapters</h2>
        {rows.length === 0 && !loadError ? (
          <p className="cos-empty-honest">
            No people rows returned yet — seed data may be missing, or nothing matches what you’re allowed to view.
          </p>
        ) : rows.length === 0 ? null : (
          <div className="cos-table-wrap">
            <table className="cos-table">
              <thead>
                <tr>
                  <th>Chapter</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>User ID</th>
                  <th>Role</th>
                  <th>Status</th>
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
                      <td>{ch?.name ?? row.chapter_id}</td>
                      <td>{rosterPersonLabel(row)}</td>
                      <td>{rosterAccountEmail(row)}</td>
                      <td style={{ fontSize: "0.8rem", fontFamily: "ui-monospace, monospace" }}>{row.user_id}</td>
                      <td>{formatRoleLabel(row.role)}</td>
                      <td>{formatMembershipStatus(row.status)}</td>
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
