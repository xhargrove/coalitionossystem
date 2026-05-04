"use client";

export default function ErrorBoundary({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="cos-main cos-main--xs">
      <h1 className="cos-page-title" style={{ color: "var(--cos-danger)" }}>
        Something went wrong
      </h1>
      <p style={{ whiteSpace: "pre-wrap", color: "var(--cos-text-secondary)" }}>{error.message}</p>
      <button type="button" onClick={() => reset()} className="cos-btn cos-btn--primary" style={{ marginTop: "1rem" }}>
        Try again
      </button>
      <p className="cos-backlink" style={{ marginTop: "1.25rem" }}>
        <a href="/">← Home</a>
      </p>
    </main>
  );
}
