"use client";

import { useEffect, useState } from "react";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

export function BitbSuccessPoll({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<{
    status: string;
    djPayoutStatus: string | null;
    displayLabel: string;
    artistName: string;
    serviceDate: string;
    grossMinor: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let n = 0;

    async function poll() {
      n += 1;
      try {
        const res = await fetch(`/api/bitb/public/order-status?session_id=${encodeURIComponent(sessionId)}`);
        const j = (await res.json()) as Record<string, unknown>;
        if (!res.ok) {
          setError((j.error as string) ?? "Could not load order.");
          return;
        }
        if (cancelled) return;
        setData({
          status: j.status as string,
          djPayoutStatus: (j.djPayoutStatus as string | null) ?? null,
          displayLabel: j.displayLabel as string,
          artistName: j.artistName as string,
          serviceDate: j.serviceDate as string,
          grossMinor: Number(j.grossMinor)
        });
        if (j.status === "pending_payment" && n < 20) {
          window.setTimeout(poll, 2500);
        }
      } catch {
        setError("Network error.");
      }
    }

    void poll();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (error) {
    return <p className="cos-warning-text">{error}</p>;
  }
  if (!data) {
    return <p className="cos-muted-block">Confirming payment…</p>;
  }

  return (
    <div>
      <p>
        <strong>{data.displayLabel}</strong> · {data.artistName} · {data.serviceDate}
      </p>
      <p>
        Paid: <strong>{formatUsdFromMinor(data.grossMinor)}</strong> · Status: <strong>{data.status}</strong>
      </p>
      <p className="cos-muted-block">
        DJ payout:{" "}
        <strong>
          {data.djPayoutStatus === "complete"
            ? "Sent to DJ connected account"
            : data.djPayoutStatus === "skipped_no_payout_account"
              ? "DJ has not connected payouts yet — chapter retains funds; pay DJ manually if needed"
              : data.djPayoutStatus === "transfer_failed"
                ? "Automatic transfer failed — check Stripe logs"
                : data.status === "paid"
                  ? "Processing…"
                  : "—"}
        </strong>
      </p>
    </div>
  );
}
