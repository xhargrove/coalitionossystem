"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onSignOut() {
    setPending(true);
    try {
      const res = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
      if (!res.ok) {
        setPending(false);
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" className="cos-btn cos-btn--ghost" disabled={pending} onClick={onSignOut}>
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
