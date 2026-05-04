import { PublicShell } from "@/components/layout/PublicShell";
import { BitbPublicCheckoutClient } from "@/components/bitb/BitbPublicCheckoutClient";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { getBitbPublicMeta } from "@/lib/bitb/operations";

export const dynamic = "force-dynamic";

export default async function BitbPublicPage({
  params,
  searchParams
}: {
  params: { slug: string } | Promise<{ slug: string }>;
  searchParams?: { dj?: string };
}) {
  const { slug } = await resolveRouteParams(params);
  const meta = await getBitbPublicMeta(slug);

  if (!meta) {
    return (
      <PublicShell>
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Back In the Booth</h1>
          <p>This link is not active.</p>
        </main>
      </PublicShell>
    );
  }

  let closedMessage =
    "Online checkout is not available — the chapter may still be setting up Stripe or this offer is disabled.";
  if (!meta.acceptingOrders) {
    const parts: string[] = [];
    parts.push("Cannot take payment right now.");
    closedMessage = parts.join(" ");
  }

  const djFromQr = searchParams?.dj?.trim();

  return (
    <PublicShell>
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">{meta.displayLabel}</h1>
        <p className="cos-page-subtitle">
          {meta.chapterName} · preset price · card checkout on the chapter&apos;s Stripe account
        </p>

        <BitbPublicCheckoutClient
          slug={meta.slug}
          displayLabel={meta.displayLabel}
          servicePriceMinor={meta.servicePriceMinor}
          djCommissionMinor={meta.djCommissionMinor}
          acceptingOrders={meta.acceptingOrders}
          closedMessage={closedMessage}
          djs={meta.djs}
          initialDjUserId={djFromQr && meta.djs.some((d) => d.userId === djFromQr) ? djFromQr : null}
        />
      </main>
    </PublicShell>
  );
}
