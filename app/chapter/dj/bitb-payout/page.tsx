import { DjBitbPayoutActions } from "@/components/bitb/DjBitbPayoutActions";
import {
  findDjPortalMembership,
  requireUserContext,
  resolveDjPortalChapterId
} from "@/lib/auth/context";
import { redirectIfDjOnboardingIncomplete } from "@/lib/auth/djOnboarding";

export const dynamic = "force-dynamic";

export default async function DjBitbPayoutPage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();

  const resolved = resolveDjPortalChapterId(context, searchParams?.chapterId);
  if (resolved.ok === false && resolved.code === "chapter_context_required") {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">BITB payouts</h1>
        <p>Pick a chapter:</p>
        <ul className="cos-list">
          {resolved.options.map((o) => (
            <li key={o.chapterId}>
              <a href={`/chapter/dj/bitb-payout?chapterId=${encodeURIComponent(o.chapterId)}`}>{o.chapterName}</a>
            </li>
          ))}
        </ul>
      </main>
    );
  }
  if (resolved.ok === false) {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">BITB payouts</h1>
        <p>No DJ access.</p>
      </main>
    );
  }

  const chapterId = resolved.chapterId;
  await redirectIfDjOnboardingIncomplete(context.userId, chapterId);

  const dj = findDjPortalMembership(context, chapterId);
  if (!dj) {
    return (
      <main className="cos-main cos-main--sm">
        <p>No DJ membership for this chapter.</p>
      </main>
    );
  }

  return (
    <main className="cos-main cos-main--md">
      <h1 className="cos-page-title">Back In the Booth — payouts</h1>
      <p className="cos-page-subtitle">
        Connect Stripe Express once per chapter so automated transfers can deliver your commission after each $200
        checkout on your QR link.
      </p>
      <DjBitbPayoutActions chapterId={chapterId} />
    </main>
  );
}
