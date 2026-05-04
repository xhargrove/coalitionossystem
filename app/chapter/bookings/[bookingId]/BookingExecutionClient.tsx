"use client";

import { useState } from "react";

type Props = {
  bookingId: string;
  apiBase: string;
  declinedParticipantId: string;
};

export function BookingReplacementForm({ bookingId, apiBase, declinedParticipantId }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const membershipId = String(fd.get("membershipId") ?? "").trim();
    const participantRole = String(fd.get("participantRole") ?? "talent");
    const res = await fetch(`${apiBase}/${bookingId}/replacement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        declinedParticipantId,
        membershipId,
        participantRole
      })
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((payload as { error?: string }).error ?? "Replacement failed");
      return;
    }
    window.location.reload();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form" style={{ maxWidth: 480 }}>
      <div className="cos-field">
        <label htmlFor={`membership-${declinedParticipantId}`}>New membership ID (UUID)</label>
        <input id={`membership-${declinedParticipantId}`} name="membershipId" required className="cos-input" />
      </div>
      <div className="cos-field">
        <label htmlFor={`role-${declinedParticipantId}`}>Role</label>
        <select id={`role-${declinedParticipantId}`} name="participantRole" defaultValue="talent" className="cos-input">
          <option value="talent">talent</option>
          <option value="staff">staff</option>
          <option value="other">other</option>
        </select>
      </div>
      <button type="submit" className="cos-btn cos-btn--primary">
        Replace declined assignment
      </button>
      {error ? (
        <p className="cos-alert" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

type NotesProps = {
  bookingId: string;
  apiBase: string;
  initialDjVisible: string | null;
  initialInternal: string | null;
  canEditDjVisible: boolean;
  canEditInternal: boolean;
};

/** Separate submits so permission splits never send a field the session cannot patch (avoids 403 traps). */
export function OperatorNotesPatchForm({
  bookingId,
  apiBase,
  initialDjVisible,
  initialInternal,
  canEditDjVisible,
  canEditInternal
}: NotesProps) {
  if (!canEditDjVisible && !canEditInternal) {
    return null;
  }

  return (
    <div className="cos-form" style={{ gap: "1.25rem" }}>
      {canEditDjVisible ? (
        <OperatorDjVisibleNotesForm
          bookingId={bookingId}
          apiBase={apiBase}
          initialDjVisible={initialDjVisible}
        />
      ) : (
        <p className="cos-muted-block" style={{ margin: 0 }}>
          You do not have permission to edit <strong>DJ-visible</strong> notes for this booking.
        </p>
      )}
      {canEditInternal ? (
        <OperatorInternalNotesForm
          bookingId={bookingId}
          apiBase={apiBase}
          initialInternal={initialInternal}
        />
      ) : (
        <p className="cos-muted-block" style={{ margin: 0 }}>
          You do not have permission to edit <strong>internal</strong> operator notes.
        </p>
      )}
    </div>
  );
}

function OperatorDjVisibleNotesForm({
  bookingId,
  apiBase,
  initialDjVisible
}: {
  bookingId: string;
  apiBase: string;
  initialDjVisible: string | null;
}) {
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const body = { notesDjVisible: String(fd.get("notesDjVisible") ?? "") };
    const res = await fetch(`${apiBase}/${bookingId}/operator-notes`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body)
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((payload as { error?: string }).error ?? "Update failed");
      return;
    }
    window.location.reload();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form">
      <h3 style={{ margin: 0 }}>DJ-visible notes</h3>
      <textarea
        name="notesDjVisible"
        rows={4}
        className="cos-input"
        defaultValue={initialDjVisible ?? ""}
      />
      <button type="submit" className="cos-btn cos-btn--secondary">
        Save DJ-visible notes
      </button>
      {error ? (
        <p className="cos-alert" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function OperatorInternalNotesForm({
  bookingId,
  apiBase,
  initialInternal
}: {
  bookingId: string;
  apiBase: string;
  initialInternal: string | null;
}) {
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const body = { notesInternal: String(fd.get("notesInternal") ?? "") };
    const res = await fetch(`${apiBase}/${bookingId}/operator-notes`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body)
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((payload as { error?: string }).error ?? "Update failed");
      return;
    }
    window.location.reload();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form">
      <h3 style={{ margin: 0 }}>Internal notes (operators only)</h3>
      <textarea
        name="notesInternal"
        rows={4}
        className="cos-input"
        defaultValue={initialInternal ?? ""}
      />
      <button type="submit" className="cos-btn cos-btn--secondary">
        Save internal notes
      </button>
      {error ? (
        <p className="cos-alert" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

type PrepaidProps = {
  bookingId: string;
  apiBase: string;
  initialPrepaid: boolean;
  expectedVersion: number;
};

/** Draft-only: chapter attests per-event fee paid in advance (else org retention applies at HQ approval). */
export function PerEventFeePrepaidDraftForm({ bookingId, apiBase, initialPrepaid, expectedVersion }: PrepaidProps) {
  const [version, setVersion] = useState(expectedVersion);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const prepaid = Boolean(
      (e.currentTarget.querySelector('input[name="chapterPerEventFeePrepaid"]') as HTMLInputElement)?.checked
    );
    const res = await fetch(`${apiBase}/${bookingId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "update_draft",
        payload: {
          chapterPerEventFeePrepaid: prepaid,
          expectedVersion: version
        }
      })
    });
    const payload = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) {
      setError((payload as { error?: string }).error ?? `Update failed (${res.status})`);
      return;
    }
    const next = (payload as { booking?: { version?: number } }).booking?.version;
    if (typeof next === "number") {
      setVersion(next);
    }
    window.location.reload();
  }

  return (
    <form onSubmit={onSubmit} className="cos-form" style={{ maxWidth: 560 }}>
      <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", cursor: "pointer" }}>
        <input
          type="checkbox"
          name="chapterPerEventFeePrepaid"
          defaultChecked={initialPrepaid}
          style={{ marginTop: "0.2rem" }}
        />
        <span>
          <strong>Per-event fee paid in advance</strong> — check only if the chapter has satisfied the required fee before
          organizing this event. If unchecked, HQ approval must allocate at least <strong>20%</strong> of gross to the
          organization (HQ) commission line.
        </span>
      </label>
      <button type="submit" className="cos-btn cos-btn--secondary" disabled={pending}>
        {pending ? "Saving…" : "Save fee attestation"}
      </button>
      {error ? (
        <p className="cos-alert" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
