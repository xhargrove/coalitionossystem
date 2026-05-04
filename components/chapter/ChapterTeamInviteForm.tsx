"use client";

import { ROLE } from "@/lib/domain/roles";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  chapterId: string;
};

/**
 * Posts to permission-gated `/api/chapter/people/invite` — Supabase emails the recipient a link to set their password.
 */
export function ChapterTeamInviteForm({ chapterId }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setPending(true);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const email = String(fd.get("email") ?? "").trim();
    const role = String(fd.get("role") ?? "");
    const res = await fetch("/api/chapter/people/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ chapterId, email, role })
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; membershipId?: string };
    setPending(false);
    if (!res.ok) {
      setError(body.error ?? `Request failed (${res.status})`);
      return;
    }
    setMessage("Invite sent. They will get an email from Supabase to set a password and sign in.");
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form" style={{ maxWidth: 480 }}>
      <div className="cos-field">
        <label htmlFor="invite-email">Email</label>
        <input
          id="invite-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="cos-input"
          placeholder="name@example.com"
        />
      </div>
      <div className="cos-field">
        <label htmlFor="invite-role">Role in this chapter</label>
        <select id="invite-role" name="role" className="cos-input" required defaultValue={ROLE.DJ}>
          <option value={ROLE.CHAPTER_MANAGER}>Chapter manager</option>
          <option value={ROLE.DJ}>DJ / artist (performer)</option>
          <option value={ROLE.STAFF}>Staff</option>
          <option value={ROLE.ARTIST}>Artist</option>
          <option value={ROLE.CONTRACTOR}>Contractor</option>
          <option value={ROLE.VIEWER}>Viewer</option>
        </select>
      </div>
      <button type="submit" className="cos-btn cos-btn--primary" disabled={pending}>
        {pending ? "Sending…" : "Send invite email"}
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
