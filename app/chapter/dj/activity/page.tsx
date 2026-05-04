import { DjSimulatedActivityLog } from "@/components/dj/DjSimulatedActivityLog";
import { redirectIfDjOnboardingIncomplete } from "@/lib/auth/djOnboarding";
import { requireUserContext, resolveDjPortalChapterId } from "@/lib/auth/context";
import { DJ_SIM_FINANCIAL_PRESETS } from "@/lib/domain/djSimulatedFinancialActivity";
import { listDjSimulatedActivity } from "@/lib/server/djSimulatedActivityOperations";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DjSimulatedActivityPage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();
  const resolved = resolveDjPortalChapterId(context, searchParams?.chapterId);

  if (resolved.ok === false && resolved.code === "chapter_context_required") {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">Simulated earnings</h1>
        <p className="cos-page-subtitle">Pick a chapter.</p>
        <ul className="cos-list">
          {resolved.options.map((o) => (
            <li key={o.chapterId}>
              <a href={`/chapter/dj/activity?chapterId=${encodeURIComponent(o.chapterId)}`}>{o.chapterName}</a>
            </li>
          ))}
        </ul>
      </main>
    );
  }

  if (resolved.ok === false) {
    redirect("/chapter/dj");
  }

  await redirectIfDjOnboardingIncomplete(context.userId, resolved.chapterId);

  const rows = await listDjSimulatedActivity(resolved.chapterId, context.userId);

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href={`/chapter/dj?chapterId=${encodeURIComponent(resolved.chapterId)}`}>← DJ workspace</a>
      </p>
      <p className="cos-ops-kicker">Simulated ledger</p>
      <h1 className="cos-page-title">Bookings &amp; blast sales</h1>
      <p className="cos-page-subtitle">
        Illustrative record of your partner activity — <strong>not</strong> a bank balance and <strong>no</strong> payouts
        run here. Use it to track which artists you booked and email blast sales using Coalition&apos;s fixed packages.
      </p>

      <DjSimulatedActivityLog chapterId={resolved.chapterId} presets={DJ_SIM_FINANCIAL_PRESETS} rows={rows} />
    </main>
  );
}
