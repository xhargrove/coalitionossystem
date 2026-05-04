"use client";

import { useMemo, useState } from "react";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

type Dj = { userId: string; stageName: string };

export function BitbPublicCheckoutClient({
  slug,
  displayLabel,
  servicePriceMinor,
  djCommissionMinor,
  acceptingOrders,
  closedMessage,
  djs,
  initialDjUserId
}: {
  slug: string;
  displayLabel: string;
  servicePriceMinor: number;
  djCommissionMinor: number;
  acceptingOrders: boolean;
  closedMessage: string;
  djs: Dj[];
  initialDjUserId?: string | null;
}) {
  const [email, setEmail] = useState("");
  const [artistName, setArtistName] = useState("");
  const [serviceDate, setServiceDate] = useState("");
  const [djUserId, setDjUserId] = useState(initialDjUserId ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chapterNetLabel = useMemo(() => {
    const net = servicePriceMinor - djCommissionMinor;
    return formatUsdFromMinor(net);
  }, [servicePriceMinor, djCommissionMinor]);

  if (!acceptingOrders) {
    return (
      <section className="cos-panel">
        <p className="cos-warning-text" style={{ marginTop: 0 }}>
          {closedMessage}
        </p>
      </section>
    );
  }

  if (djs.length === 0) {
    return (
      <p className="cos-warning-text">
        No DJs are active for this chapter yet — check back after your chapter adds DJ members.
      </p>
    );
  }

  async function pay() {
    setError(null);
    if (!email.trim() || !artistName.trim() || !serviceDate || !djUserId) {
      setError("Fill in email, artist, date, and DJ.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/bitb/public/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          customerEmail: email.trim(),
          artistName: artistName.trim(),
          serviceDate,
          djUserId
        })
      });
      const data = (await res.json()) as { checkoutUrl?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Checkout failed.");
        return;
      }
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <section className="cos-panel">
        <p style={{ marginTop: 0 }}>
          <strong>{displayLabel}</strong> · Customer pays{" "}
          <strong>{formatUsdFromMinor(servicePriceMinor)}</strong>. DJ commission{" "}
          <strong>{formatUsdFromMinor(djCommissionMinor)}</strong> (transferred after payment when the DJ has
          connected payouts). Chapter retains approximately <strong>{chapterNetLabel}</strong> before Stripe processing
          fees.
        </p>

        <label className="cos-field">
          <span>Your email (receipt)</span>
          <input className="cos-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="cos-field">
          <span>Artist name</span>
          <input className="cos-input" value={artistName} onChange={(e) => setArtistName(e.target.value)} />
        </label>
        <label className="cos-field">
          <span>Service date</span>
          <input className="cos-input" type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} />
        </label>
        <label className="cos-field">
          <span>DJ</span>
          <select
            className="cos-input"
            value={djUserId}
            onChange={(e) => setDjUserId(e.target.value)}
            aria-label="Select DJ"
          >
            <option value="">Choose…</option>
            {djs.map((d) => (
              <option key={d.userId} value={d.userId}>
                {d.stageName}
              </option>
            ))}
          </select>
        </label>

        {error ? <p className="cos-warning-text">{error}</p> : null}

        <button type="button" className="cos-button" disabled={submitting} onClick={() => void pay()}>
          {submitting ? "Redirecting…" : `Pay ${formatUsdFromMinor(servicePriceMinor)}`}
        </button>
      </section>
    </div>
  );
}
