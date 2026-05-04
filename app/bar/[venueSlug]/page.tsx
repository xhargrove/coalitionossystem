import { PublicShell } from "@/components/layout/PublicShell";
import { BarPublicOrderClient } from "@/components/bar/BarPublicOrderClient";
import { resolveRouteParams } from "@/lib/api/resolveRouteParams";
import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { getPublicVenueWithMenu } from "@/lib/bar/operations";

export const dynamic = "force-dynamic";

export default async function BarPublicVenuePage({
  params
}: {
  params: { venueSlug: string } | Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await resolveRouteParams(params);
  const supabase = getSupabaseServerClient();
  const data = await getPublicVenueWithMenu(supabase, venueSlug);

  if (!data) {
    return (
      <PublicShell>
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Bar</h1>
          <p>This link does not match an active bar menu.</p>
        </main>
      </PublicShell>
    );
  }

  let closedReason = "";
  if (!data.venue.chargesEnabled) {
    closedReason =
      "This chapter has not finished Stripe setup yet — online ordering is paused until payments can be accepted.";
  } else if (!data.venue.isOpen) {
    closedReason = "This bar is marked closed — check back later.";
  }

  return (
    <PublicShell>
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">{data.venue.displayName}</h1>
        <p className="cos-page-subtitle">Preset pricing · pay securely with card</p>

        <BarPublicOrderClient
          venueSlug={data.venue.slug}
          acceptingOrders={data.venue.acceptingOrders}
          displayClosedReason={closedReason}
          items={data.items}
        />
      </main>
    </PublicShell>
  );
}
