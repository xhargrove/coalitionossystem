"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

type DjRow = { userId: string; stageName: string; payoutAccountId: string | null };

type Offer = {
  id: string;
  publicSlug: string;
  displayLabel: string;
  isEnabled: boolean;
  servicePriceMinor: number;
  djCommissionMinor: number;
};

export function BitbChapterStaffClient({
  chapterId,
  chapterName,
  initialOffer,
  initialDjs
}: {
  chapterId: string;
  chapterName: string;
  initialOffer: Offer | null;
  initialDjs: DjRow[];
}) {
  const [offer, setOffer] = useState<Offer | null>(initialOffer);
  const [djs] = useState(initialDjs);
  const [slugInput, setSlugInput] = useState(initialOffer?.publicSlug ?? "atlanta-bitb");
  const [labelInput, setLabelInput] = useState(initialOffer?.displayLabel ?? "Back In the Booth");
  const [enabled, setEnabled] = useState(initialOffer?.isEnabled ?? true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(typeof window !== "undefined" ? window.location.origin : "");
  }, []);

  const saveOffer = async () => {
    setMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/bitb/chapter/offer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId,
          publicSlug: slugInput.trim().toLowerCase(),
          displayLabel: labelInput.trim(),
          isEnabled: enabled
        })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMsg(data.error ?? "Save failed");
        return;
      }
      setOffer({
        id: offer?.id ?? "local",
        publicSlug: slugInput.trim().toLowerCase(),
        displayLabel: labelInput.trim(),
        isEnabled: enabled,
        servicePriceMinor: offer?.servicePriceMinor ?? 20_000,
        djCommissionMinor: offer?.djCommissionMinor ?? 10_000
      });
      setMsg("Saved.");
    } finally {
      setSaving(false);
    }
  };

  const baseUrl = useMemo(() => {
    const slug = (offer?.publicSlug ?? slugInput).trim().toLowerCase();
    if (!origin || slug.length < 3) return "";
    return `${origin}/services/bitb/${encodeURIComponent(slug)}`;
  }, [origin, offer?.publicSlug, slugInput]);

  return (
    <div>
      <section className="cos-panel">
        <h2 className="cos-section-title">Offer &amp; slug</h2>
        <p className="cos-muted-block" style={{ marginTop: 0 }}>
          Chapter <strong>{chapterName}</strong>. Default economics: customer pays{" "}
          {formatUsdFromMinor(offer?.servicePriceMinor ?? 20_000)}, DJ receives{" "}
          {formatUsdFromMinor(offer?.djCommissionMinor ?? 10_000)} via Stripe transfer when they&apos;ve connected
          payouts. Edit amounts in the database migration defaults or a future HQ tool.
        </p>
        <label className="cos-field">
          <span>Public slug (URL segment)</span>
          <input className="cos-input" value={slugInput} onChange={(e) => setSlugInput(e.target.value)} />
        </label>
        <label className="cos-field">
          <span>Label</span>
          <input className="cos-input" value={labelInput} onChange={(e) => setLabelInput(e.target.value)} />
        </label>
        <label className="cos-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span>Enabled</span>
        </label>
        {msg ? <p className="cos-muted-block">{msg}</p> : null}
        <button type="button" className="cos-button" disabled={saving} onClick={() => void saveOffer()}>
          {saving ? "Saving…" : "Save"}
        </button>
      </section>

      {baseUrl ? (
        <section className="cos-panel" style={{ marginTop: "1.25rem" }}>
          <h2 className="cos-section-title">DJ QR links</h2>
          <p className="cos-muted-block" style={{ marginTop: 0 }}>
            Each DJ should use their own link so the commission routes correctly. DJs must complete payout onboarding in
            the DJ portal before transfers succeed.
          </p>
          <ul className="cos-list">
            {djs.map((d) => {
              const url = `${baseUrl}?dj=${encodeURIComponent(d.userId)}`;
              return (
                <li key={d.userId} className="cos-panel" style={{ marginBottom: "0.75rem" }}>
                  <strong>{d.stageName}</strong> · Payout Stripe:{" "}
                  <strong>{d.payoutAccountId ? "connected" : "not connected"}</strong>
                  <div style={{ marginTop: "0.5rem", display: "flex", flexWrap: "wrap", gap: "1rem" }}>
                    <div style={{ padding: "0.75rem", background: "#fff", borderRadius: 8 }}>
                      <QRCodeSVG value={url} size={140} />
                    </div>
                    <div>
                      <a href={url} className="cos-link">
                        {url}
                      </a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <p style={{ marginTop: "1.25rem" }}>
        <a className="cos-link" href="/chapter/bitb/orders">
          View BITB orders (chapter net view)
        </a>
      </p>
    </div>
  );
}
