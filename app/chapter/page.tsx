import { BookingStatusRollup } from "@/components/product/BookingStatusRollup";
import { findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { formatRoleLabel } from "@/lib/product/formatting";
import { summarizeChapterBookingsSurface } from "@/lib/server/operatorSurfaceSummaries";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterDashboardPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    redirect("/");
  }

  const q = `?chapterId=${encodeURIComponent(membership.chapterId)}`;
  const roleLabel = formatRoleLabel(membership.role);

  let summary: Awaited<ReturnType<typeof summarizeChapterBookingsSurface>> | null = null;
  try {
    summary = await summarizeChapterBookingsSurface(context, membership.chapterId);
  } catch {
    summary = null;
  }

  return (
    <main className="cos-main cos-main--xl">
      <p className="cos-ops-kicker">Chapter operations</p>
      <div className="cos-ops-strip" aria-label="Chapter context">
        <span className="cos-status-chip cos-status-chip--ok">Live data</span>
        <span style={{ fontSize: "0.9rem" }}>
          <strong>{membership.chapterName}</strong>
          <span className="cos-ops-strip__sep" aria-hidden>
            {" "}
            ·{" "}
          </span>
          <span className="cos-text-muted" style={{ fontSize: "0.9rem" }}>
            Role: <strong style={{ color: "var(--cos-text)" }}>{roleLabel}</strong>
          </span>
        </span>
      </div>

      <h1 className="cos-page-title">Chapter dashboard</h1>
      <p className="cos-page-subtitle">
        Everything here is scoped to this chapter. Numbers match the booking APIs your role can call.
      </p>

      {summary ? (
        <>
          <section style={{ marginBottom: "1.75rem" }}>
            <h2 className="cos-section-title">Bookings</h2>
            <div className="cos-product-grid">
              <div className="cos-metric-card">
                <p className="cos-metric-card__label">In this chapter</p>
                <p className="cos-metric-card__value">{summary.total}</p>
              </div>
              <div className="cos-metric-card">
                <p className="cos-metric-card__label">Needs attention</p>
                <p className="cos-metric-card__value">{summary.needsAttention}</p>
              </div>
              {summary.replacementQueueCount != null ? (
                <div className="cos-metric-card">
                  <p className="cos-metric-card__label">Replacement queue</p>
                  <p className="cos-metric-card__value">{summary.replacementQueueCount}</p>
                </div>
              ) : null}
            </div>
            <div className="cos-ops-cta-row">
              <a className="cos-btn cos-btn--primary" href={`/chapter/bookings${q}`}>
                Open chapter bookings
              </a>
              {summary.replacementQueueCount != null && summary.replacementQueueCount > 0 ? (
                <a className="cos-btn cos-btn--secondary" href={`/chapter/bookings/replacement-queue${q}`}>
                  Replacement queue ({summary.replacementQueueCount})
                </a>
              ) : null}
            </div>
            {summary.total > 0 ? (
              <>
                <h3 className="cos-section-title" style={{ marginTop: "1.25rem" }}>
                  Status mix
                </h3>
                <BookingStatusRollup byStatus={summary.byStatus} />
              </>
            ) : null}
          </section>
        </>
      ) : (
        <section style={{ marginBottom: "1.75rem" }}>
          <p className="cos-empty-honest">
            Booking snapshot unavailable — you may lack booking visibility for this chapter, or data could not load. Use
            the work queues below if your role allows.
          </p>
        </section>
      )}

      <section>
        <h2 className="cos-section-title">Work queues</h2>
        <div className="cos-ops-action-grid">
          <a className="cos-ops-action" href="/chapter/operations">
            <p className="cos-ops-action__title">Chapter operations</p>
            <p className="cos-ops-action__meta">Roster context, chapter profile, operational posture.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href={`/chapter/bookings${q}`}>
            <p className="cos-ops-action__title">Bookings</p>
            <p className="cos-ops-action__meta">List and detail — notes, replacement, commission when permitted.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href="/chapter/finance">
            <p className="cos-ops-action__title">Finance</p>
            <p className="cos-ops-action__meta">Standing, obligations, history visible to your role.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href={`/chapter/dj${q}`}>
            <p className="cos-ops-action__title">DJ workspace</p>
            <p className="cos-ops-action__meta">Assignments and portal — only if you have a DJ membership here.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href="/chapter/roster">
            <p className="cos-ops-action__title">Roster</p>
            <p className="cos-ops-action__meta">People and roles for this chapter.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
        </div>
      </section>
    </main>
  );
}
