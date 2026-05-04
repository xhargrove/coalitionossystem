import { BookingStatusRollup } from "@/components/product/BookingStatusRollup";
import { findHqMembership, requireUserContext } from "@/lib/auth/context";
import { formatRoleLabel } from "@/lib/product/formatting";
import { summarizeHqBookingsSurface } from "@/lib/server/operatorSurfaceSummaries";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqDashboardPage() {
  const context = await requireUserContext();
  const membership = findHqMembership(context);
  if (!membership) {
    redirect("/chapter");
  }

  const roleLabel = formatRoleLabel(membership.role);

  let bookingSummary: Awaited<ReturnType<typeof summarizeHqBookingsSurface>> | null = null;
  try {
    bookingSummary = await summarizeHqBookingsSurface();
  } catch {
    bookingSummary = null;
  }

  return (
    <main className="cos-main cos-main--xl">
      <p className="cos-ops-kicker">HQ operations</p>
      <div className="cos-ops-strip" aria-label="Session context">
        <span className="cos-status-chip cos-status-chip--ok">Live data</span>
        <span className="cos-text-muted" style={{ fontSize: "0.9rem" }}>
          Role: <strong style={{ color: "var(--cos-text)" }}>{roleLabel}</strong>
        </span>
      </div>

      <h1 className="cos-page-title">Command center</h1>
      <p className="cos-page-subtitle">
        Metrics below use the same booking lists as the rest of HQ (respecting your permissions). Jump into a queue when
        you are ready to act.
      </p>

      {bookingSummary ? (
        <section style={{ marginBottom: "1.75rem" }}>
          <h2 className="cos-section-title">Bookings</h2>
          <div className="cos-product-grid">
            <div className="cos-metric-card">
              <p className="cos-metric-card__label">Visible to you</p>
              <p className="cos-metric-card__value">{bookingSummary.total}</p>
            </div>
            <div className="cos-metric-card">
              <p className="cos-metric-card__label">Needs attention</p>
              <p className="cos-metric-card__value">{bookingSummary.needsAttention}</p>
            </div>
          </div>
          <div className="cos-ops-cta-row">
            <a className="cos-btn cos-btn--primary" href="/hq/bookings">
              Open booking queue
            </a>
            <a className="cos-btn cos-btn--secondary" href="/hq/chapters">
              Chapters
            </a>
          </div>
          {bookingSummary.total > 0 ? (
            <>
              <h3 className="cos-section-title" style={{ marginTop: "1.25rem" }}>
                Status mix
              </h3>
              <BookingStatusRollup byStatus={bookingSummary.byStatus} />
            </>
          ) : null}
        </section>
      ) : (
        <section style={{ marginBottom: "1.75rem" }}>
          <p className="cos-empty-honest">
            Booking counts are not shown — your role may not include HQ booking list access, or the list failed to load.
            You can still open areas you are allowed to use from the cards below or the left navigation.
          </p>
        </section>
      )}

      <section>
        <h2 className="cos-section-title">Work queues</h2>
        <div className="cos-ops-action-grid">
          <a className="cos-ops-action" href="/hq/chapters">
            <p className="cos-ops-action__title">Chapters</p>
            <p className="cos-ops-action__meta">Create chapters, assign heads, change status when your role allows.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href="/hq/bookings">
            <p className="cos-ops-action__title">Bookings</p>
            <p className="cos-ops-action__meta">Cross-chapter revenue bookings — review, approve, commission, payout control.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href="/hq/finance">
            <p className="cos-ops-action__title">Finance</p>
            <p className="cos-ops-action__meta">Fee obligations, payments, fee plans, financial events.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href="/hq/lifecycle-policy">
            <p className="cos-ops-action__title">Lifecycle policy</p>
            <p className="cos-ops-action__meta">Restriction queue, evaluate / apply / override, audit trail.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
          <a className="cos-ops-action" href="/hq/people">
            <p className="cos-ops-action__title">People</p>
            <p className="cos-ops-action__meta">Directory, invites, provisioning as permitted.</p>
            <span className="cos-ops-action__go">Open →</span>
          </a>
        </div>
      </section>
    </main>
  );
}
