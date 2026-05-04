"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type Props = {
  /** Networks returned from the database for this session (RLS); never a hardcoded seed id. */
  networks: { id: string; name: string }[];
};

/**
 * Creates a chapter via POST /api/hq/chapters — server validates with chapterCreateSchema.
 */
export function HqCreateChapterForm({ networks }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const initialNetworkId = useMemo(() => networks[0]?.id ?? "", [networks]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError(null);
    setPending(true);
    const fd = new FormData(form);
    const networkId =
      networks.length === 1
        ? (networks[0]?.id ?? "").trim()
        : String(fd.get("networkId") ?? "").trim();
    if (!networkId) {
      setPending(false);
      setError("Network is required. Refresh the page if the network field is missing.");
      return;
    }
    const name = String(fd.get("name") ?? "").trim();
    const slug = String(fd.get("slug") ?? "").trim().toLowerCase();
    if (slug && !/^[a-z0-9-]+$/.test(slug)) {
      setPending(false);
      setError("Slug must be lowercase letters, digits, and hyphens only (e.g. my-chapter).");
      return;
    }
    const profileSummary = String(fd.get("profileSummary") ?? "").trim();
    const city = String(fd.get("city") ?? "").trim();
    const region = String(fd.get("region") ?? "").trim();

    const res = await fetch("/api/hq/chapters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        networkId,
        name,
        slug,
        ...(profileSummary ? { profileSummary } : {}),
        ...(city ? { city } : {}),
        ...(region ? { region } : {})
      })
    });

    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
      details?: { fieldErrors?: Record<string, string[]>; formErrors?: string[] };
    };
    setPending(false);

    if (!res.ok) {
      const base = payload.error ?? `Request failed (${res.status})`;
      const fe = payload.details?.fieldErrors;
      const extra =
        fe && typeof fe === "object"
          ? Object.entries(fe)
              .filter(([, msgs]) => Array.isArray(msgs) && msgs.length)
              .map(([k, msgs]) => `${k}: ${(msgs as string[]).join(", ")}`)
              .join(" · ")
          : "";
      setError(extra ? `${base} (${extra})` : base);
      return;
    }

    form.reset();
    if (networks.length > 1) {
      const netEl = form.elements.namedItem("networkId");
      if (netEl instanceof HTMLSelectElement) {
        netEl.value = initialNetworkId;
      }
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form" style={{ maxWidth: 520 }}>
      <div className="cos-field">
        {networks.length === 1 ? (
          <>
            <label htmlFor="hq-ch-network">Network</label>
            <p id="hq-ch-network" style={{ margin: 0 }} className="cos-text-muted">
              <strong>{networks[0]!.name}</strong>
            </p>
            <span className="cos-muted-block" style={{ display: "block", marginTop: "0.25rem", fontSize: "0.85rem" }}>
              Network is fixed for your account — the create request uses this network automatically.
            </span>
          </>
        ) : (
          <>
            <label htmlFor="hq-ch-network">Network</label>
            <select
              id="hq-ch-network"
              name="networkId"
              className="cos-input"
              required
              defaultValue={initialNetworkId}
            >
              {networks.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      <div className="cos-field">
        <label htmlFor="hq-ch-name">Chapter name</label>
        <input id="hq-ch-name" name="name" type="text" required minLength={2} className="cos-input" />
      </div>
      <div className="cos-field">
        <label htmlFor="hq-ch-slug">Slug</label>
        <input
          id="hq-ch-slug"
          name="slug"
          type="text"
          required
          minLength={2}
          className="cos-input"
          autoComplete="off"
          title="Lowercase letters, digits, and hyphens only (matches server validation)"
        />
        <span className="cos-muted-block" style={{ display: "block", marginTop: "0.25rem", fontSize: "0.85rem" }}>
          URL-safe: <code className="cos-code">a-z</code>, digits, hyphens.
        </span>
      </div>
      <div className="cos-field">
        <label htmlFor="hq-ch-profile">Profile summary (optional)</label>
        <textarea id="hq-ch-profile" name="profileSummary" rows={3} maxLength={500} className="cos-input" />
      </div>
      <div className="cos-field">
        <label htmlFor="hq-ch-city">City (optional)</label>
        <input id="hq-ch-city" name="city" type="text" maxLength={120} className="cos-input" />
      </div>
      <div className="cos-field">
        <label htmlFor="hq-ch-region">Region (optional)</label>
        <input id="hq-ch-region" name="region" type="text" maxLength={120} className="cos-input" />
      </div>
      <button type="submit" className="cos-btn cos-btn--primary" disabled={pending}>
        {pending ? "Creating…" : "Create chapter"}
      </button>
      {error ? (
        <p className="cos-alert" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
