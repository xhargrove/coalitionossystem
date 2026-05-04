"use client";

import { useMemo, useState } from "react";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

type Item = {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
};

export function BarPublicOrderClient({
  venueSlug,
  acceptingOrders,
  displayClosedReason,
  items
}: {
  venueSlug: string;
  acceptingOrders: boolean;
  displayClosedReason: string;
  items: Item[];
}) {
  const [qty, setQty] = useState<Record<string, number>>({});

  const lines = useMemo(() => {
    const out: Array<{ menuItemId: string; quantity: number }> = [];
    for (const [id, q] of Object.entries(qty)) {
      if (q > 0) {
        out.push({ menuItemId: id, quantity: q });
      }
    }
    return out;
  }, [qty]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!acceptingOrders) {
    return (
      <section className="cos-panel">
        <p className="cos-warning-text" style={{ marginTop: 0 }}>
          {displayClosedReason}
        </p>
      </section>
    );
  }

  const subtotal = items.reduce((acc, it) => acc + (qty[it.id] ?? 0) * it.priceMinor, 0);

  async function checkout() {
    setError(null);
    if (lines.length === 0) {
      setError("Add at least one item.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bar/public/${encodeURIComponent(venueSlug)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines })
      });
      const data = (await res.json()) as { checkoutUrl?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Checkout failed.");
        return;
      }
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setError("No checkout URL returned.");
    } catch {
      setError("Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <ul className="cos-list" style={{ listStyle: "none", padding: 0 }}>
        {items.map((it) => (
          <li key={it.id} className="cos-panel" style={{ marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
              <div>
                <strong>{it.name}</strong>
                {it.description ? (
                  <p className="cos-muted-block" style={{ margin: "0.35rem 0 0" }}>
                    {it.description}
                  </p>
                ) : null}
              </div>
              <div style={{ textAlign: "right" }}>
                <div>{formatUsdFromMinor(it.priceMinor)}</div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", marginTop: "0.35rem" }}>
                  <span className="cos-muted-inline">Qty</span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={qty[it.id] ?? 0}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(99, Number(e.target.value) || 0));
                      setQty((prev) => ({ ...prev, [it.id]: v }));
                    }}
                    style={{ width: "4rem" }}
                  />
                </label>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <section className="cos-panel" style={{ marginTop: "1rem" }}>
        <p style={{ marginTop: 0 }}>
          Subtotal: <strong>{formatUsdFromMinor(subtotal)}</strong>
        </p>
        {error ? <p className="cos-warning-text">{error}</p> : null}
        <button type="button" className="cos-button" disabled={submitting} onClick={() => void checkout()}>
          {submitting ? "Starting checkout…" : "Pay with card"}
        </button>
        <p className="cos-muted-block" style={{ marginBottom: 0 }}>
          Secure payment opens on Stripe Checkout — card details never pass through this site.
        </p>
      </section>
    </>
  );
}
