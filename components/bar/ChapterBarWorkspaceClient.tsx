"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

type StripeSnap = {
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  platformFeeBps: number;
  requirements: Record<string, unknown>;
};

type Props = {
  chapterId: string;
  chapterName: string;
  canManageMenu: boolean;
  canConnectStripe: boolean;
  initialVenue: { id: string; slug: string; displayName: string; isOpen: boolean } | null;
  initialStripe: StripeSnap | null;
  initialItems: Array<{
    id: string;
    name: string;
    description: string | null;
    priceMinor: number;
    sortOrder: number;
    isAvailable: boolean;
    archivedAt: string | null;
  }>;
};

export function ChapterBarWorkspaceClient({
  chapterId,
  chapterName,
  canManageMenu,
  canConnectStripe,
  initialVenue,
  initialStripe,
  initialItems
}: Props) {
  const [venue, setVenue] = useState(initialVenue);
  const stripe = initialStripe;
  const [items, setItems] = useState(initialItems);
  const [slugInput, setSlugInput] = useState(initialVenue?.slug ?? "");
  const [displayNameInput, setDisplayNameInput] = useState(initialVenue?.displayName ?? chapterName);
  const [isOpenInput, setIsOpenInput] = useState(initialVenue?.isOpen ?? true);
  const [savingVenue, setSavingVenue] = useState(false);
  const [venueMsg, setVenueMsg] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [adding, setAdding] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(typeof window !== "undefined" ? window.location.origin : "");
  }, []);

  const qrUrl = useMemo(() => {
    if (!venue?.slug || !origin) return "";
    return `${origin}/bar/${encodeURIComponent(venue.slug)}`;
  }, [venue?.slug, origin]);

  async function saveVenue() {
    setVenueMsg(null);
    setSavingVenue(true);
    try {
      const res = await fetch("/api/bar/chapter/venue", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId,
          slug: slugInput.trim().toLowerCase(),
          displayName: displayNameInput.trim(),
          isOpen: isOpenInput
        })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setVenueMsg(data.error ?? "Could not save.");
        return;
      }
      setVenue({
        id: venue?.id ?? "local",
        slug: slugInput.trim().toLowerCase(),
        displayName: displayNameInput.trim(),
        isOpen: isOpenInput
      });
      setVenueMsg("Saved.");
    } finally {
      setSavingVenue(false);
    }
  }

  async function addItem() {
    const minor = Math.round(Number(newPrice) * 100);
    if (!newName.trim() || !Number.isFinite(minor) || minor <= 0) {
      return;
    }
    setAdding(true);
    try {
      const res = await fetch("/api/bar/chapter/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId,
          name: newName.trim(),
          priceMinor: minor,
          sortOrder: items.filter((i) => !i.archivedAt).length
        })
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        alert(data.error ?? "Could not add item");
        return;
      }
      setItems((prev) => [
        ...prev,
        {
          id: data.id!,
          name: newName.trim(),
          description: null,
          priceMinor: minor,
          sortOrder: prev.length,
          isAvailable: true,
          archivedAt: null
        }
      ]);
      setNewName("");
      setNewPrice("");
    } finally {
      setAdding(false);
    }
  }

  async function archiveItem(id: string) {
    if (!confirm("Archive this item?")) return;
    const res = await fetch(`/api/bar/chapter/menu/${encodeURIComponent(id)}?chapterId=${encodeURIComponent(chapterId)}`, {
      method: "DELETE"
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      alert(data.error ?? "Could not archive");
      return;
    }
    setItems((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, archivedAt: new Date().toISOString(), isAvailable: false } : row
      )
    );
  }

  const accepting =
    Boolean(stripe?.chargesEnabled) && Boolean(venue?.isOpen);

  return (
    <div>
      <section className="cos-panel">
        <h2 className="cos-section-title">Status</h2>
        <ul className="cos-list">
          <li>
            Stripe charges: <strong>{stripe?.chargesEnabled ? "enabled" : "not enabled"}</strong>
          </li>
          <li>
            Venue open flag: <strong>{venue?.isOpen ? "open" : "closed"}</strong>
          </li>
          <li>
            Customer ordering:{" "}
            <strong>{accepting ? "live (public menu + checkout)" : "blocked"}</strong>
          </li>
          {canConnectStripe && stripe?.stripeAccountId ? (
            <li className="cos-muted-block">
              Express account <code className="cos-code">{stripe.stripeAccountId}</code>
            </li>
          ) : null}
        </ul>
        {canConnectStripe ? (
          <p style={{ marginBottom: 0 }}>
            <a className="cos-link" href={`/chapter/bar/connect`}>
              Stripe Connect setup →
            </a>
          </p>
        ) : null}
      </section>

      {canManageMenu ? (
        <>
          <section className="cos-panel" style={{ marginTop: "1.25rem" }}>
            <h2 className="cos-section-title">Venue & QR link</h2>
            <p className="cos-muted-block" style={{ marginTop: 0 }}>
              Public URL uses a short slug in <code className="cos-code">/bar/&lt;slug&gt;</code>. Customers scan the QR
              to open preset pricing and pay on Stripe Checkout (connected account).
            </p>
            <label className="cos-field">
              <span>Slug</span>
              <input value={slugInput} onChange={(e) => setSlugInput(e.target.value)} className="cos-input" />
            </label>
            <label className="cos-field">
              <span>Display name</span>
              <input
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                className="cos-input"
              />
            </label>
            <label className="cos-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
              <input type="checkbox" checked={isOpenInput} onChange={(e) => setIsOpenInput(e.target.checked)} />
              <span>Bar is open for service</span>
            </label>
            {venueMsg ? <p className="cos-muted-block">{venueMsg}</p> : null}
            <button type="button" className="cos-button" disabled={savingVenue} onClick={() => void saveVenue()}>
              {savingVenue ? "Saving…" : "Save venue"}
            </button>

            {qrUrl ? (
              <div style={{ marginTop: "1.25rem" }}>
                <div style={{ padding: "1rem", background: "#fff", display: "inline-block", borderRadius: 8 }}>
                  <QRCodeSVG value={qrUrl} size={180} />
                </div>
                <p className="cos-muted-block">
                  <a href={qrUrl} className="cos-link">
                    {qrUrl}
                  </a>
                </p>
              </div>
            ) : (
              <p className="cos-muted-block">Save a slug to generate the QR target.</p>
            )}
          </section>

          <section className="cos-panel" style={{ marginTop: "1.25rem" }}>
            <h2 className="cos-section-title">Menu</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "flex-end" }}>
              <label className="cos-field">
                <span>New item name</span>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} className="cos-input" />
              </label>
              <label className="cos-field">
                <span>Price (USD)</span>
                <input
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="cos-input"
                  placeholder="12.00"
                />
              </label>
              <button type="button" className="cos-button" disabled={adding} onClick={() => void addItem()}>
                {adding ? "Adding…" : "Add item"}
              </button>
            </div>

            <table className="cos-table" style={{ marginTop: "1rem", width: "100%" }}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Price</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items
                  .filter((i) => !i.archivedAt)
                  .map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td>{formatUsdFromMinor(row.priceMinor)}</td>
                      <td>
                        <button type="button" className="cos-link" onClick={() => void archiveItem(row.id)}>
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}

      <section className="cos-panel" style={{ marginTop: "1.25rem" }}>
        <h2 className="cos-section-title">Fulfillment queue</h2>
        <p style={{ marginTop: 0 }}>
          Staff can track paid tickets on{" "}
          <a className="cos-link" href="/chapter/bar/orders">
            Bar orders
          </a>
          .
        </p>
      </section>
    </div>
  );
}
