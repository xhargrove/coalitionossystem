/**
 * Read-only status distribution for operator dashboards (real counts only).
 */
export function BookingStatusRollup({ byStatus }: { byStatus: Record<string, number> }) {
  const entries = Object.entries(byStatus).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    return null;
  }
  return (
    <div className="cos-status-rollup" aria-label="Bookings by status">
      {entries.slice(0, 8).map(([status, n]) => (
        <span key={status} className="cos-status-rollup__item">
          <span className="cos-status-rollup__n">{n}</span>
          <span className="cos-status-rollup__s">{status}</span>
        </span>
      ))}
    </div>
  );
}
