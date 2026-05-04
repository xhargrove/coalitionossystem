import type { ReactNode } from "react";
import { ChapterChrome } from "@/components/product/ChapterChrome";
import {
  findChapterViewMembership,
  findHqMembership,
  listDjChapterOptions,
  loadUserContext
} from "@/lib/auth/context";
import { formatRoleLabel } from "@/lib/product/formatting";
import { buildChapterOperatorNav, buildDjProductNav } from "@/lib/product/navigation";
import { summarizeChapterBookingsSurface } from "@/lib/server/operatorSurfaceSummaries";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterLayout({ children }: { children: ReactNode }) {
  const context = await loadUserContext();
  if (!context) {
    redirect("/?signed_in=1&needs_membership=1");
  }
  const m = findChapterViewMembership(context);
  if (!m) {
    if (findHqMembership(context)) {
      redirect("/hq");
    }
    redirect("/?signed_in=1&needs_chapter_scope=1");
  }

  let operatorNav = buildChapterOperatorNav(m.chapterId, context, m);
  try {
    const sum = await summarizeChapterBookingsSurface(context, m.chapterId);
    operatorNav = operatorNav.map((item) => {
      if (item.href.startsWith("/chapter/bookings/replacement-queue")) {
        if (sum.replacementQueueCount != null && sum.replacementQueueCount > 0) {
          return { ...item, badge: sum.replacementQueueCount };
        }
        return item;
      }
      if (item.href === "/chapter/bookings" && sum.needsAttention > 0) {
        return { ...item, badge: sum.needsAttention };
      }
      return item;
    });
  } catch {
    /* Booking list or queue may be forbidden — show nav without badges */
  }

  const djNav = buildDjProductNav(m.chapterId);

  return (
    <ChapterChrome
      chapterName={m.chapterName}
      chapterId={m.chapterId}
      chapterStatus={m.chapterStatus}
      operatorNav={operatorNav}
      djNav={djNav}
      hasDjWorkspace={listDjChapterOptions(context).length > 0}
      roleLabel={formatRoleLabel(m.role)}
    >
      {children}
    </ChapterChrome>
  );
}
