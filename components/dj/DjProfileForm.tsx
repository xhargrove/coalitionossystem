"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isSafeInternalNextPath } from "@/lib/auth/httpCookies";

type Initial = {
  stageName: string;
  primaryCity: string;
  phone: string;
  shortBio: string;
};

type Props = {
  chapterId: string;
  initial: Initial;
  nextPath?: string | null;
};

export function DjProfileForm({ chapterId, initial, nextPath }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const safeNext =
    nextPath && isSafeInternalNextPath(nextPath) ? nextPath : `/chapter/dj?chapterId=${encodeURIComponent(chapterId)}`;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setPending(true);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const body = {
      chapterId,
      stageName: String(fd.get("stageName") ?? "").trim(),
      primaryCity: String(fd.get("primaryCity") ?? "").trim() || undefined,
      phone: String(fd.get("phone") ?? "").trim() || undefined,
      shortBio: String(fd.get("shortBio") ?? "").trim() || undefined
    };
    const res = await fetch("/api/chapter/dj/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body)
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setPending(false);
    if (!res.ok) {
      setError(data.error ?? `Request failed (${res.status})`);
      return;
    }
    setMessage("Profile saved. Taking you to your workspace…");
    router.push(safeNext);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form" style={{ maxWidth: 520 }}>
      <div className="cos-field">
        <label htmlFor="dj-stage-name">Stage / public name</label>
        <input
          id="dj-stage-name"
          name="stageName"
          type="text"
          required
          minLength={2}
          maxLength={200}
          className="cos-input"
          defaultValue={initial.stageName}
          autoComplete="nickname"
        />
        <p className="cos-text-muted" style={{ fontSize: "0.85rem", marginTop: "0.35rem" }}>
          How promoters and chapter ops should refer to you for gigs.
        </p>
      </div>
      <div className="cos-field">
        <label htmlFor="dj-city">Primary city / region (optional)</label>
        <input
          id="dj-city"
          name="primaryCity"
          type="text"
          maxLength={120}
          className="cos-input"
          defaultValue={initial.primaryCity}
        />
      </div>
      <div className="cos-field">
        <label htmlFor="dj-phone">Phone (optional)</label>
        <input
          id="dj-phone"
          name="phone"
          type="tel"
          maxLength={40}
          className="cos-input"
          defaultValue={initial.phone}
        />
      </div>
      <div className="cos-field">
        <label htmlFor="dj-bio">Short bio (optional)</label>
        <textarea
          id="dj-bio"
          name="shortBio"
          maxLength={2000}
          rows={4}
          className="cos-input"
          defaultValue={initial.shortBio}
        />
      </div>
      <button type="submit" className="cos-btn cos-btn--primary" disabled={pending}>
        {pending ? "Saving…" : "Save and continue"}
      </button>
      {error ? (
        <p className="cos-alert" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="cos-muted-block" role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}
