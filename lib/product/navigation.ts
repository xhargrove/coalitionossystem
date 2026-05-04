import type { UserContext } from "@/lib/auth/context";
import { findHqPermission, listDjChapterOptions, type MembershipContext } from "@/lib/auth/context";
import { isDjOnlyProfile } from "@/lib/auth/djWorkspace";
import { hasPermission } from "@/lib/domain/permissions";
import type { ProductNavItem } from "@/lib/product/types";

/**
 * Permission-filtered HQ nav. No I/O — safe to call from layouts and tests.
 */
export function buildHqProductNav(context: UserContext): ProductNavItem[] {
  const items: ProductNavItem[] = [{ href: "/hq", label: "Overview" }];

  if (findHqPermission(context, "chapter.manage")) {
    items.push({ href: "/hq/chapters", label: "Chapters" });
  }
  if (findHqPermission(context, "people.hq.directory")) {
    items.push({ href: "/hq/people", label: "People" });
  }
  if (findHqPermission(context, "finance.hq.view")) {
    items.push({ href: "/hq/finance", label: "Finance" });
  }
  if (findHqPermission(context, "bookings.hq.view")) {
    items.push({ href: "/hq/bookings", label: "Bookings" });
  }
  if (findHqPermission(context, "bookings.reassign")) {
    items.push({ href: "/hq/bookings/replacement-queue", label: "Declined queue" });
  }
  if (findHqPermission(context, "lifecycle.policy.view")) {
    items.push({ href: "/hq/lifecycle-policy", label: "Lifecycle" });
  }
  if (findHqPermission(context, "bar.hq.view")) {
    items.push({ href: "/hq/bar", label: "Bar" });
  }
  if (findHqPermission(context, "bitb.hq.view")) {
    items.push({ href: "/hq/bitb", label: "BITB" });
  }

  return items;
}

/**
 * Chapter operator nav for the active chapter workspace (not DJ-only).
 */
export function buildChapterOperatorNav(
  chapterId: string,
  context: UserContext,
  membership: MembershipContext
): ProductNavItem[] {
  const q = `?chapterId=${encodeURIComponent(chapterId)}`;
  if (isDjOnlyProfile(context)) {
    return [{ href: `/chapter/dj${q}`, label: "My gigs" }];
  }

  const items: ProductNavItem[] = [{ href: "/chapter", label: "Overview" }];

  if (hasPermission(membership.role, "people.invite")) {
    items.push({ href: "/chapter/team", label: "Invite people" });
  }

  items.push({ href: "/chapter/operations", label: "Operations" });

  if (hasPermission(membership.role, "chapter.roster.view")) {
    items.push({ href: "/chapter/roster", label: "Team roster" });
  }
  if (hasPermission(membership.role, "finance.chapter.view")) {
    items.push({ href: "/chapter/finance", label: "Finance" });
  }
  if (hasPermission(membership.role, "bookings.chapter.view")) {
    items.push({ href: "/chapter/bookings", label: "Bookings" });
    if (hasPermission(membership.role, "bookings.reassign")) {
      items.push({
        href: `/chapter/bookings/replacement-queue${q}`,
        label: "Replacement queue"
      });
    }
  }
  if (listDjChapterOptions(context).length > 0) {
    items.push({ href: `/chapter/dj${q}`, label: "DJ workspace" });
  }
  if (
    hasPermission(membership.role, "bar.menu.manage") ||
    hasPermission(membership.role, "bar.orders.fulfill") ||
    hasPermission(membership.role, "bar.stripe.connect")
  ) {
    items.push({ href: `/chapter/bar${q}`, label: "Bar" });
  }
  if (hasPermission(membership.role, "bitb.chapter.manage")) {
    items.push({ href: `/chapter/bitb${q}`, label: "BITB" });
  }

  return items;
}

/**
 * DJ workspace sub-nav (scoped to one chapter via query).
 */
export function buildDjProductNav(chapterId: string): ProductNavItem[] {
  const q = `?chapterId=${encodeURIComponent(chapterId)}`;
  return [
    { href: `/chapter/dj${q}`, label: "Gigs" },
    { href: `/chapter/dj/activity${q}`, label: "Ledger" },
    { href: `/chapter/dj/announcements${q}`, label: "Announcements" },
    { href: `/chapter/dj/profile${q}`, label: "Profile" }
  ];
}
