import { HqBarTable, type HqBarRow } from "@/components/bar/HqBarTable";
import { findHqPermission, requireUserContext } from "@/lib/auth/context";
import { isBarError } from "@/lib/bar/errors";
import { listHqBarChapterRows } from "@/lib/bar/operations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqBarPage() {
  const context = await requireUserContext();
  if (!findHqPermission(context, "bar.hq.view")) {
    return (
      <main className="cos-main cos-main--md">
        <h1 className="cos-page-title">Bar (HQ)</h1>
        <p className="cos-page-subtitle">Your HQ role does not include the bar overview.</p>
      </main>
    );
  }

  let rows: HqBarRow[] = [];
  try {
    const raw = await listHqBarChapterRows();
    rows = raw.map((r) => ({
      chapterId: r.chapterId,
      chapterName: r.chapterName,
      slug: r.slug,
      isOpen: r.isOpen,
      stripeAccountId: r.stripeAccountId,
      chargesEnabled: r.chargesEnabled,
      payoutsEnabled: r.payoutsEnabled,
      platformFeeBps: r.platformFeeBps
    }));
  } catch (error) {
    if (isBarError(error)) {
      return (
        <main className="cos-main cos-main--md">
          <h1 className="cos-page-title">Bar (HQ)</h1>
          <p>{error.message}</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href="/hq">← HQ overview</a>
      </p>
      <h1 className="cos-page-title">Bar sales (HQ)</h1>
      <p className="cos-page-subtitle">
        Stripe Connect status per chapter and platform fee (basis points). Bar checkout is isolated from bookings and
        finance ledgers.
      </p>
      <HqBarTable initialRows={rows} />
    </main>
  );
}
