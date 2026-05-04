import { findDjPortalMembership, requireUserContext } from "@/lib/auth/context";
import { refreshDjPayoutAccountFromStripe } from "@/lib/bitb/connectDj";
import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DjBitbPayoutReturnPage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();
  const chapterId = searchParams?.chapterId;
  if (!chapterId) {
    redirect("/chapter/dj/bitb-payout");
  }

  const dj = findDjPortalMembership(context, chapterId);
  if (!dj) {
    redirect("/chapter/dj");
  }

  try {
    await refreshDjPayoutAccountFromStripe(chapterId, context.userId);
  } catch {
    /* ok */
  }

  return (
    <main className="cos-main cos-main--md">
      <h1 className="cos-page-title">Stripe onboarding</h1>
      <p>Your payout connection status was refreshed.</p>
      <p>
        <Link href={`/chapter/dj/bitb-payout?chapterId=${encodeURIComponent(chapterId)}`} className="cos-link">
          Back to BITB payouts
        </Link>
      </p>
    </main>
  );
}
