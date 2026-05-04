"use client";

import { useEffect, useState } from "react";

export function BarCheckoutSuccessClient({ sessionId }: { sessionId: string }) {
  const [status, setStatus] = useState<string | null>(null);
  const [pickup, setPickup] = useState<string | null>(null);
  const [name, setName] = useState<string>("Bar");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;

    async function poll() {
      attempts += 1;
      try {
        const res = await fetch(
          `/api/bar/public/order-status?session_id=${encodeURIComponent(sessionId)}`
        );
        const data = (await res.json()) as {
          status?: string;
          pickupCode?: string | null;
          displayName?: string;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error ?? "Could not load order.");
          return;
        }
        if (cancelled) return;
        setStatus(data.status ?? null);
        setPickup(data.pickupCode ?? null);
        setName(data.displayName ?? "Bar");
        if (data.status === "pending_payment" && attempts < 24) {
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

  return (
    <div>
      <p>
        Venue: <strong>{name}</strong>
      </p>
      <p>
        Payment status: <strong>{status ?? "…"}</strong>
      </p>
      {pickup ? (
        <p className="cos-callout" style={{ marginTop: "1rem" }}>
          Pickup code: <strong style={{ fontSize: "1.5rem", letterSpacing: "0.08em" }}>{pickup}</strong>
        </p>
      ) : (
        <p className="cos-muted-block">Hang tight — confirming payment with the bar…</p>
      )}
    </div>
  );
}
