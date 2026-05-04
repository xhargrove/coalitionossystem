"use client";

import { useState } from "react";

export function DjBitbPayoutActions({ chapterId }: { chapterId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function start() {
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/bitb/dj/payout-connect/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId })
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setMsg(data.error ?? "Could not start.");
        return;
      }
      window.location.href = data.url;
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {msg ? <p className="cos-warning-text">{msg}</p> : null}
      <button type="button" className="cos-button" disabled={loading} onClick={() => void start()}>
        {loading ? "Starting…" : "Connect Stripe payouts"}
      </button>
    </div>
  );
}
