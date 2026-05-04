"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  commissionBasisPoints,
  formatBasisPointsAsPercent,
  type DjSimActivityPreset
} from "@/lib/domain/djSimulatedFinancialActivity";
import type { DjSimActivityRow } from "@/lib/server/djSimulatedActivityOperations";

type Props = {
  chapterId: string;
  presets: readonly DjSimActivityPreset[];
  rows: DjSimActivityRow[];
};

export function DjSimulatedActivityLog({ chapterId, presets, rows }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const fd = new FormData(e.currentTarget);
    const presetId = String(fd.get("presetId") ?? "");
    const artistBooked = String(fd.get("artistBooked") ?? "").trim();
    const notes = String(fd.get("notes") ?? "").trim();
    const res = await fetch("/api/chapter/dj/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        chapterId,
        presetId,
        artistBooked: artistBooked || undefined,
        notes: notes || undefined
      })
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    setPending(false);
    if (!res.ok) {
      setError(body.error ?? `Save failed (${res.status})`);
      return;
    }
    e.currentTarget.reset();
    router.refresh();
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
      <section className="cos-panel">
        <h2 className="cos-section-title">Log simulated activity</h2>
        <p className="cos-muted-block" style={{ marginTop: 0 }}>
          No bank details — this is an illustrative ledger using Coalition&apos;s fixed economics for each program.
        </p>
        <form onSubmit={onSubmit} className="cos-form" style={{ maxWidth: 520 }}>
          <div className="cos-field">
            <label htmlFor="sim-preset">Program</label>
            <select id="sim-preset" name="presetId" className="cos-input" required defaultValue="">
              <option value="" disabled>
                Select…
              </option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.eventLabel} — {p.summary}
                </option>
              ))}
            </select>
          </div>
          <div className="cos-field">
            <label htmlFor="sim-artist">Artist booked (required for New Music Mondays)</label>
            <input
              id="sim-artist"
              name="artistBooked"
              type="text"
              className="cos-input"
              placeholder="Artist name"
              maxLength={300}
              autoComplete="off"
            />
          </div>
          <div className="cos-field">
            <label htmlFor="sim-notes">Notes (optional)</label>
            <textarea id="sim-notes" name="notes" className="cos-input" rows={2} maxLength={2000} />
          </div>
          <button type="submit" className="cos-btn cos-btn--primary" disabled={pending}>
            {pending ? "Recording…" : "Add to ledger"}
          </button>
          {error ? (
            <p className="cos-alert" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title">Your simulated ledger</h2>
        {rows.length === 0 ? (
          <p className="cos-empty-honest">Nothing logged yet — use the form above to record a booking or blast sale.</p>
        ) : (
          <div className="cos-table-wrap">
            <table className="cos-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Program</th>
                  <th>Detail</th>
                  <th>Gross</th>
                  <th>Your commission</th>
                  <th>Rate</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const bps = commissionBasisPoints(r.grossAmountMinor, r.djCommissionMinor);
                  return (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: "nowrap", fontSize: "0.88rem" }}>
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <strong>{r.eventOrCampaignLabel}</strong>
                        <div className="cos-text-muted" style={{ fontSize: "0.8rem" }}>
                          {r.activityType === "artist_booking" ? "Performance" : "Email blast"}
                        </div>
                      </td>
                      <td style={{ maxWidth: 220 }}>
                        {r.artistOrDetail ?? "—"}
                        {r.notes ? (
                          <div className="cos-text-muted" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                            {r.notes}
                          </div>
                        ) : null}
                      </td>
                      <td>{(r.grossAmountMinor / 100).toFixed(2)}</td>
                      <td>
                        <strong>{(r.djCommissionMinor / 100).toFixed(2)}</strong>
                      </td>
                      <td>{formatBasisPointsAsPercent(bps)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title">Preset economics</h2>
        <ul className="cos-list" style={{ marginBottom: 0 }}>
          {presets.map((p) => (
            <li key={p.id}>
              <strong>{p.eventLabel}</strong> — {p.summary}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
