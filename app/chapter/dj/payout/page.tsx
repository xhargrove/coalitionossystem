import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import { findDjPortalMembership, requireUserContext } from "@/lib/auth/context";
import { redirectIfDjOnboardingIncomplete } from "@/lib/auth/djOnboarding";
import { getDjPayoutVisibilityList } from "@/lib/server/djPortalOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DjPayoutPage({
  searchParams
}: {
  searchParams: { chapterId?: string };
}) {
  const context = await requireUserContext();
  const chapterId = searchParams.chapterId;
  if (!chapterId) {
    return (
      <main className="cos-main cos-main--md">
        <p className="cos-page-subtitle">Add <code className="cos-code">?chapterId=</code> to open payout visibility.</p>
      </main>
    );
  }

  const dj = findDjPortalMembership(context, chapterId);
  if (!dj) {
    redirect("/chapter");
  }

  await redirectIfDjOnboardingIncomplete(context.userId, chapterId);

  let data: Awaited<ReturnType<typeof getDjPayoutVisibilityList>>;
  try {
    data = await getDjPayoutVisibilityList(chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Payout visibility</h1>
          <p className="cos-page-subtitle">Your role does not include payout visibility for DJs.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href={`/chapter/dj?chapterId=${encodeURIComponent(chapterId)}`}>← DJ workspace</a>
      </p>
      <p className="cos-ops-kicker">DJ · payouts</p>
      <h1 className="cos-page-title">Payout visibility</h1>
      <p className="cos-page-subtitle">
        Control-state only — Coalition OS does not execute payouts in-app. You see line-level share when HQ approved
        commission for you.
      </p>
      {data.items.length === 0 ? (
        <p className="cos-empty-honest">No accepted/completed assignments with payout data in this chapter.</p>
      ) : (
        <div className="cos-table-wrap">
          <table className="cos-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Payout control</th>
                <th>Your line</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <tr key={row.bookingId}>
                  <td>
                    <strong>{row.eventTitle}</strong>
                    <div className="cos-text-muted" style={{ fontSize: "0.85rem", marginTop: "0.15rem" }}>
                      <code className="cos-code">{row.bookingId}</code>
                    </div>
                  </td>
                  <td>
                    <WorkflowBadge>{row.payoutStatus}</WorkflowBadge>
                  </td>
                  <td>
                    {row.myShareAmountMinor !== null
                      ? `${(row.myShareAmountMinor / 100).toFixed(2)} ${row.currency}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
