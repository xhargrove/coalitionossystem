import { findHqPermission, requireUserContext } from "@/lib/auth/context";
import { isBitbError } from "@/lib/bitb/errors";
import { listBitbOrdersForHq } from "@/lib/bitb/operations";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

export const dynamic = "force-dynamic";

export default async function HqBitbPage() {
  const context = await requireUserContext();
  if (!findHqPermission(context, "bitb.hq.view")) {
    return (
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Back In the Booth (HQ)</h1>
        <p>Forbidden.</p>
      </main>
    );
  }

  let orders: Awaited<ReturnType<typeof listBitbOrdersForHq>>;
  try {
    orders = await listBitbOrdersForHq();
  } catch (error) {
    if (isBitbError(error)) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">BITB (HQ)</h1>
          <p>{error.message}</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href="/hq">← HQ overview</a>
      </p>
      <h1 className="cos-page-title">Back In the Booth (HQ)</h1>
      <p className="cos-page-subtitle">
        All chapters · gross, DJ commission line, and payout automation status. Stripe processing fees apply before net
        settlement.
      </p>

      {orders.length === 0 ? (
        <p className="cos-muted-block">No BITB orders recorded.</p>
      ) : (
        <table className="cos-table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th>Chapter</th>
              <th>Service date</th>
              <th>Artist</th>
              <th>Email</th>
              <th>Gross</th>
              <th>DJ commission</th>
              <th>Status</th>
              <th>DJ payout</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{o.chapterName}</td>
                <td>{o.serviceDate}</td>
                <td>{o.artistName}</td>
                <td>{o.customerEmail}</td>
                <td>{formatUsdFromMinor(o.grossMinor)}</td>
                <td>{formatUsdFromMinor(o.djCommissionMinor)}</td>
                <td>{o.status}</td>
                <td>{o.djPayoutStatus ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
