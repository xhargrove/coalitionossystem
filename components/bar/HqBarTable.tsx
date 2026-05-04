"use client";

import { useState } from "react";

export type HqBarRow = {
  chapterId: string;
  chapterName: string;
  slug: string | null;
  isOpen: boolean | null;
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  platformFeeBps: number | null;
};

export function HqBarTable({ initialRows }: { initialRows: HqBarRow[] }) {
  const [rows, setRows] = useState(initialRows);
  const [msg, setMsg] = useState<string | null>(null);

  async function saveFee(chapterId: string, bps: number) {
    setMsg(null);
    const res = await fetch(`/api/bar/hq/chapters/${encodeURIComponent(chapterId)}/platform-fee`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platformFeeBps: bps })
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg(data.error ?? "Save failed");
      return;
    }
    setRows((prev) =>
      prev.map((r) => (r.chapterId === chapterId ? { ...r, platformFeeBps: bps } : r))
    );
    setMsg("Platform fee updated.");
  }

  return (
    <div>
      {msg ? <p className="cos-muted-block">{msg}</p> : null}
      <table className="cos-table" style={{ width: "100%" }}>
        <thead>
          <tr>
            <th>Chapter</th>
            <th>Slug</th>
            <th>Stripe</th>
            <th>Platform fee (bps)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.chapterId}>
              <td>{r.chapterName}</td>
              <td>{r.slug ?? "—"}</td>
              <td>
                {r.stripeAccountId ? (
                  <span>
                    {r.chargesEnabled ? "charges on" : "charges off"} ·{" "}
                    {r.payoutsEnabled ? "payouts on" : "payouts off"}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td>
                <PlatformFeeCell
                  chapterId={r.chapterId}
                  disabled={!r.stripeAccountId}
                  initialBps={r.platformFeeBps ?? 500}
                  onSave={(bps) => void saveFee(r.chapterId, bps)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlatformFeeCell({
  chapterId,
  initialBps,
  disabled,
  onSave
}: {
  chapterId: string;
  initialBps: number;
  disabled: boolean;
  onSave: (bps: number) => void;
}) {
  const [value, setValue] = useState(String(initialBps));
  return (
    <form
      style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}
      onSubmit={(e) => {
        e.preventDefault();
        const bps = Math.round(Number(value));
        if (!Number.isFinite(bps) || bps < 0 || bps > 10000) return;
        onSave(bps);
      }}
    >
      <input
        className="cos-input"
        style={{ width: "5rem" }}
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Platform fee for ${chapterId}`}
      />
      <button type="submit" className="cos-button" disabled={disabled}>
        Save
      </button>
    </form>
  );
}
