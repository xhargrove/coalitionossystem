import { PublicShell } from "@/components/layout/PublicShell";
import { BitbSuccessPoll } from "@/components/bitb/BitbSuccessPoll";

export const dynamic = "force-dynamic";

export default function BitbSuccessPage({
  searchParams
}: {
  searchParams?: { session_id?: string };
}) {
  const sessionId = searchParams?.session_id?.trim();

  return (
    <PublicShell>
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Thank you</h1>
        {!sessionId ? (
          <p className="cos-warning-text">Missing session — return from checkout or contact the chapter.</p>
        ) : (
          <BitbSuccessPoll sessionId={sessionId} />
        )}
      </main>
    </PublicShell>
  );
}
