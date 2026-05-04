import {
  findChapterViewMembership,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { isBitbError } from "@/lib/bitb/errors";
import { listBitbOrdersForChapter } from "@/lib/bitb/operations";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBitbOrdersPage() {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  if (!hasPermission(m.role, "bitb.chapter.manage")) {
    redirect("/chapter");
  }

  let orders: Awaited<ReturnType<typeof listBitbOrdersForChapter>>;
  try {
    orders = await listBitbOrdersForChapter(context, m.chapterId);
  } catch (error) {
    if (isBitbError(error)) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">BITB orders</h1>
          <p>{error.message}</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--md">
      <p className="cos-backlink">
        <a href="/chapter/bitb">← Back In the Booth</a>
      </p>
      <h1 className="cos-page-title">BITB orders</h1>
      <p className="cos-page-subtitle">
        Chapter-facing view: gross, DJ commission, and approximate chapter remainder before Stripe processing fees.
      </p>

      {orders.length === 0 ? (
        <p className="cos-muted-block">No orders yet.</p>
      ) : (
        <table className="cos-table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Artist</th>
              <th>Email</th>
              <th>Gross</th>
              <th>DJ</th>
              <th>Approx. chapter net</th>
              <th>Payout</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{o.serviceDate}</td>
                <td>{o.artistName}</td>
                <td>{o.customerEmail}</td>
                <td>{formatUsdFromMinor(o.grossMinor)}</td>
                <td>{formatUsdFromMinor(o.djCommissionMinor)}</td>
                <td>{formatUsdFromMinor(o.grossMinor - o.djCommissionMinor)}</td>
                <td>{o.djPayoutStatus ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
