export default function PublicLandingPage() {
  return (
    <main style={{ padding: "2rem", maxWidth: 960 }}>
      <h1>Coalition OS</h1>
      <p>
        Authentication is required for operational dashboards. Sign in through
        the configured auth provider to continue.
      </p>
      <p>
        If you are already authenticated, go to <a href="/hq">HQ Dashboard</a>{" "}
        or <a href="/chapter">Chapter Dashboard</a>.
      </p>
    </main>
  );
}
