"use client";

import { useState } from "react";

export function BarConnectActionsClient({
  chapterId,
  chargesEnabled,
  payoutsEnabled
}: {
  chapterId: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState<"onboard" | "dash" | null>(null);

  async function startOnboarding() {
    setMsg(null);
    setLoading("onboard");
    try {
      const res = await fetch("/api/bar/chapter/connect/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId })
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setMsg(data.error ?? "Could not start onboarding.");
        return;
      }
      window.location.href = data.url;
    } finally {
      setLoading(null);
    }
  }

  async function openDashboard() {
    setMsg(null);
    setLoading("dash");
    try {
      const res = await fetch("/api/bar/chapter/connect/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId })
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setMsg(data.error ?? "Could not open dashboard.");
        return;
      }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally {
      setLoading(null);
    }
  }

  return (
    <section className="cos-panel">
      <p>
        Stripe · charges: <strong>{chargesEnabled ? "on" : "off"}</strong> · payouts:{" "}
        <strong>{payoutsEnabled ? "on" : "off"}</strong>
      </p>
      {msg ? <p className="cos-warning-text">{msg}</p> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
        <button
          type="button"
          className="cos-button"
          disabled={loading !== null}
          onClick={() => void startOnboarding()}
        >
          {loading === "onboard" ? "Starting…" : "Start / continue onboarding"}
        </button>
        <button
          type="button"
          className="cos-button"
          disabled={loading !== null || !chargesEnabled}
          onClick={() => void openDashboard()}
        >
          {loading === "dash" ? "Opening…" : "Open Stripe Express dashboard"}
        </button>
      </div>
    </section>
  );
}
