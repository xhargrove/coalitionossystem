import { PublicShell } from "@/components/layout/PublicShell";

export const metadata = {
  title: "Sign in — Coalition OS"
};

/**
 * No client JS required — sign-in works even if `/_next/static/*` fails to load.
 * Never put credentials in the URL; use this form POST only.
 */
function firstParam(v: string | string[] | undefined): string | undefined {
  if (v == null) return undefined;
  return Array.isArray(v) ? v[0] : v;
}

/** Avoids 500 when `error` is malformed UTF-8 percent-encoding (decodeURIComponent throws). */
function safeDecodeErrorParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function LoginPage({
  searchParams
}: {
  searchParams?: { error?: string | string[] };
}) {
  const qErr = firstParam(searchParams?.error);

  return (
    <PublicShell>
      <main className="cos-main cos-main--narrow">
        <h1 className="cos-page-title">Sign in</h1>
        <p className="cos-page-subtitle">
          Sign in with a Supabase Auth user. Submitting this form sends your password in the request body (POST), not in
          the URL.
        </p>

        {process.env.NODE_ENV === "development" ? (
          <div className="cos-muted-block" style={{ marginBottom: "1rem" }}>
            <p style={{ marginTop: 0 }}>
              <strong>Local dev:</strong> Run <code className="cos-code">npm run seed:dev</code> (needs{" "}
              <code className="cos-code">SUPABASE_SERVICE_ROLE_KEY</code> in <code className="cos-code">.env</code>),
              then sign in with a seeded email such as{" "}
              <code className="cos-code">dev+hq_admin@coalition.test</code>. Password is <code className="cos-code">
                DEV_PASSWORD
              </code>{" "}
              in <code className="cos-code">scripts/seed-constants.mjs</code>.{" "}
              <strong>Re-run seed anytime</strong> “Invalid login credentials” appears — it resets seeded passwords and
              confirms email for existing users.
            </p>
          </div>
        ) : null}

        {qErr ? (
          <p className="cos-alert" role="alert">
            {safeDecodeErrorParam(qErr)}
          </p>
        ) : null}

        <div className="cos-login-card">
          <form method="post" action="/api/auth/sign-in" className="cos-form">
            <div className="cos-field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="cos-input"
              />
            </div>
            <div className="cos-field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="cos-input"
              />
            </div>
            <button type="submit" className="cos-btn cos-btn--primary" style={{ width: "100%", marginTop: "0.25rem" }}>
              Sign in
            </button>
          </form>
        </div>

        <div className="cos-muted-block">
          <p style={{ marginTop: 0 }}>
            OAuth / magic links: add <code className="cos-code">http://localhost:3000/auth/callback</code> in Supabase
            → Authentication → URL configuration.
          </p>
          <p style={{ marginBottom: 0 }}>
            If styles or scripts fail to load, stop the dev server, run <code className="cos-code">rm -rf .next</code>,
            then <code className="cos-code">npm run dev</code> from the project root.
          </p>
        </div>

        <p className="cos-backlink" style={{ marginTop: "1.75rem" }}>
          <a href="/">← Back to home</a>
        </p>
      </main>
    </PublicShell>
  );
}
