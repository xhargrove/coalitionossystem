import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";

export const dynamic = "force-dynamic";

export default async function BarCheckoutCancelPage({
  params
}: {
  params: { venueSlug: string } | Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await resolveRouteParams(params);

  return (
    <PublicShell>
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Checkout cancelled</h1>
        <p>You did not complete payment — no charge was made.</p>
        <p>
          <Link href={`/bar/${encodeURIComponent(venueSlug)}`} className="cos-link">
            ← Back to menu
          </Link>
        </p>
      </main>
    </PublicShell>
  );
}
