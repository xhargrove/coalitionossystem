import { PublicShell } from "@/components/layout/PublicShell";

export default function PublicLandingPage({
  searchParams
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const signedIn = searchParams?.signed_in === "1";
  const needsMembership = searchParams?.needs_membership === "1";
  const needsChapterScope = searchParams?.needs_chapter_scope === "1";
  const needsHqScope = searchParams?.needs_hq_scope === "1";
  const needsScope = searchParams?.needs_scope === "1";
  const showLocalSeedHint = process.env.NODE_ENV === "development";

  return (
    <PublicShell>
      <section className="cos-hero">
        <h1 className="cos-hero__title">Operations, bookings, and chapter workflows in one place.</h1>

        {signedIn && (needsMembership || needsChapterScope || needsHqScope || needsScope) ? (
          <div className="cos-callout" role="status" style={{ marginBottom: "1.25rem" }}>
            {needsMembership ? (
              <div style={{ margin: 0 }}>
                <p style={{ margin: 0, marginBottom: showLocalSeedHint ? "0.6rem" : 0 }}>
                  You&apos;re signed in, but your account doesn&apos;t have an <strong>active</strong> team assignment
                  in Coalition yet (or you&apos;re on the wrong test project).
                </p>
                {showLocalSeedHint ? (
                  <ol
                    style={{ margin: 0, paddingLeft: "1.25rem", lineHeight: 1.5 }}
                    className="cos-muted-block"
                  >
                    <li>
                      Point <code className="cos-code">.env</code> at the Supabase project you seeded.
                    </li>
                    <li>
                      Run <code className="cos-code">npm run seed:dev</code> (needs service role in{" "}
                      <code className="cos-code">.env</code>).
                    </li>
                    <li>
                      Sign in as a seeded user (e.g. <code className="cos-code">dev+hq_admin@coalition.test</code> with
                      <code className="cos-code"> DEV_PASSWORD</code> from <code className="cos-code">
                        scripts/seed-constants.mjs
                      </code>
                      ).
                    </li>
                  </ol>
                ) : (
                  <p style={{ margin: 0 }} className="cos-muted-block">
                    Ask your Coalition operator to add you to a chapter or HQ team, then try again.
                  </p>
                )}
              </div>
            ) : needsChapterScope ? (
              <p style={{ margin: 0 }}>
                You&apos;re signed in, but your role doesn&apos;t open the <strong>chapter</strong> workspace. Ask HQ
                if you should be a chapter operator.
              </p>
            ) : needsHqScope ? (
              <p style={{ margin: 0 }}>
                You&apos;re signed in, but your role doesn&apos;t open the <strong>HQ</strong> workspace. Use Chapter if
                that fits your role, or ask HQ for HQ access.
              </p>
            ) : (
              <p style={{ margin: 0 }}>
                You&apos;re signed in, but nothing on your profile matched HQ or chapter dashboards. Contact your
                operator.
              </p>
            )}
          </div>
        ) : null}

        <p className="cos-hero__lead">
          Sign in with an account your Coalition team assigned to HQ or a chapter.
          {showLocalSeedHint ? (
            <>
              {" "}
              Locally: <code className="cos-code">npm run seed:dev</code>, then e.g.{" "}
              <code className="cos-code">dev+hq_admin@coalition.test</code> /{" "}
              <code className="cos-code">DEV_PASSWORD</code> in <code className="cos-code">
                scripts/seed-constants.mjs
              </code>
              .
            </>
          ) : (
            <> Use the login your operator gave you.</>
          )}
        </p>
        <div className="cos-actions">
          <a href="/login" className="cos-btn cos-btn--primary">
            Sign in
          </a>
        </div>
        <p className="cos-muted-block" style={{ marginTop: 0, marginBottom: "2rem" }}>
          After signing in:{" "}
          <a href="/hq" className="cos-link">
            HQ Dashboard
          </a>{" "}
          ·{" "}
          <a href="/chapter" className="cos-link">
            Chapter Dashboard
          </a>
        </p>

        <div className="cos-card-grid" aria-label="Dashboard areas">
          <article className="cos-tile">
            <div className="cos-tile__badge" aria-hidden>
              HQ
            </div>
            <h2 className="cos-tile__title">HQ command</h2>
            <p className="cos-tile__text">
              Cross-chapter visibility, finance, lifecycle policy, and people provisioning for operators with HQ access.
            </p>
            <a className="cos-link" href="/hq">
              Open HQ →
            </a>
          </article>
          <article className="cos-tile">
            <div className="cos-tile__badge" aria-hidden>
              CH
            </div>
            <h2 className="cos-tile__title">Chapter operations</h2>
            <p className="cos-tile__text">
              Roster, bookings, finance, and the DJ workspace scoped to your chapter after you authenticate.
            </p>
            <a className="cos-link" href="/chapter">
              Open chapter →
            </a>
          </article>
        </div>
      </section>

      <footer className="cos-footer">
        <p style={{ margin: 0 }}>
          OAuth / email magic links: add <code className="cos-code">http://localhost:3000/auth/callback</code> (and
          your production URL) under Supabase → Authentication → URL configuration so redirects complete.
        </p>
      </footer>
    </PublicShell>
  );
}
