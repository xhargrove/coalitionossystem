import type { ReactNode } from "react";
import { HqChrome } from "@/components/product/HqChrome";
import {
  findChapterViewMembership,
  findHqMembership,
  loadUserContext
} from "@/lib/auth/context";
import { formatRoleLabel } from "@/lib/product/formatting";
import { buildHqProductNav } from "@/lib/product/navigation";
import { summarizeHqBookingsSurface } from "@/lib/server/operatorSurfaceSummaries";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqLayout({ children }: { children: ReactNode }) {
  const context = await loadUserContext();
  if (!context) {
    redirect("/?signed_in=1&needs_membership=1");
  }
  const hqMembership = findHqMembership(context);
  if (!hqMembership) {
    const ch = findChapterViewMembership(context);
    if (ch) {
      redirect("/chapter");
    }
    redirect("/?signed_in=1&needs_hq_scope=1");
  }

  let navItems = buildHqProductNav(context);
  try {
    const s = await summarizeHqBookingsSurface();
    navItems = navItems.map((item) =>
      item.href === "/hq/bookings" && s.needsAttention > 0 ? { ...item, badge: s.needsAttention } : item
    );
  } catch {
    /* User may lack bookings.hq.view — omit badge rather than failing the shell */
  }

  const roleLabel = formatRoleLabel(hqMembership.role);

  return (
    <HqChrome navItems={navItems} roleLabel={roleLabel}>
      {children}
    </HqChrome>
  );
}
