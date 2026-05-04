"use client";

import "./globals.css";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="cos-body">
        <main className="cos-main cos-main--xs" style={{ paddingTop: "2.5rem" }}>
          <h1 className="cos-page-title" style={{ color: "var(--cos-danger)" }}>
            Application error
          </h1>
          <p style={{ whiteSpace: "pre-wrap", color: "var(--cos-text-secondary)" }}>{error.message}</p>
          <button type="button" onClick={() => reset()} className="cos-btn cos-btn--primary" style={{ marginTop: "1rem" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
