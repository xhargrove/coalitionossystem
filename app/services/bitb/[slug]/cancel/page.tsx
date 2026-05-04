import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";

export const dynamic = "force-dynamic";

export default async function BitbCancelPage({
  params
}: {
  params: { slug: string } | Promise<{ slug: string }>;
}) {
  const { slug } = await resolveRouteParams(params);

  return (
    <PublicShell>
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Payment cancelled</h1>
        <p>No charge was made.</p>
        <p>
          <Link href={`/services/bitb/${encodeURIComponent(slug)}`} className="cos-link">
            ← Back
          </Link>
        </p>
      </main>
    </PublicShell>
  );
}
