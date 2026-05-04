import { PublicShell } from "@/components/layout/PublicShell";
import { BarCheckoutSuccessClient } from "@/components/bar/BarCheckoutSuccessClient";

export const dynamic = "force-dynamic";

export default function BarCheckoutSuccessPage({
  searchParams
}: {
  searchParams?: { session_id?: string };
}) {
  const sessionId = searchParams?.session_id?.trim();

  return (
    <PublicShell>
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Thanks!</h1>
        {!sessionId ? (
          <p className="cos-warning-text">Missing checkout session — return to the menu link and try again.</p>
        ) : (
          <BarCheckoutSuccessClient sessionId={sessionId} />
        )}
      </main>
    </PublicShell>
  );
}
