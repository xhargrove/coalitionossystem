import { findDjPortalMembership, requireUserContext } from "@/lib/auth/context";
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
      <main style={{ padding: "2rem" }}>
        <p>Missing chapterId.</p>
      </main>
    );
  }

  const dj = findDjPortalMembership(context, chapterId);
  if (!dj) {
    redirect("/chapter");
  }

  let data: Awaited<ReturnType<typeof getDjPayoutVisibilityList>>;
  try {
    data = await getDjPayoutVisibilityList(chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main style={{ padding: "2rem" }}>
          <h1>Payout visibility</h1>
          <p>Your role does not include payout visibility for DJs.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 800 }}>
      <p>
        <a href="/chapter/dj">← DJ workspace</a>
      </p>
      <h1>Payout visibility</h1>
      <p>Control-state only — Coalition OS does not process payouts in this phase.</p>
      {data.items.length === 0 ? (
        <p>No accepted/completed assignments with payout data in this chapter.</p>
      ) : (
        <ul>
          {data.items.map((row) => (
            <li key={row.bookingId} style={{ marginBottom: "0.75rem" }}>
              <strong>{row.eventTitle}</strong> — payout: {row.payoutStatus}
              {row.myShareAmountMinor !== null
                ? ` · your line: ${(row.myShareAmountMinor / 100).toFixed(2)} ${row.currency}`
                : null}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
