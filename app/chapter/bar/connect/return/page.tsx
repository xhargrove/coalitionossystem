import {
  findChapterViewMembership,
  requireUserContext
} from "@/lib/auth/context";
import { redirectDjOnlyToPortal } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import { refreshAccountFromStripe } from "@/lib/bar/connect";
import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBarConnectReturnPage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  await redirectDjOnlyToPortal();
  const context = await requireUserContext();
  const m = findChapterViewMembership(context);
  if (!m) {
    redirect("/");
  }

  if (!hasPermission(m.role, "bar.stripe.connect")) {
    redirect("/chapter");
  }

  const chapterId = searchParams?.chapterId ?? m.chapterId;
  if (chapterId !== m.chapterId) {
    redirect("/chapter/bar/connect");
  }

  try {
    await refreshAccountFromStripe(chapterId);
  } catch {
    /* Non-fatal — user can refresh connect page */
  }

  return (
    <main className="cos-main cos-main--md">
      <h1 className="cos-page-title">Stripe onboarding</h1>
      <p>We refreshed your Connect status from Stripe.</p>
      <p>
        <Link href="/chapter/bar/connect" className="cos-link">
          Back to Stripe Connect
        </Link>
      </p>
    </main>
  );
}
