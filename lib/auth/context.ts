import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { hasPermission, isHqRole, type Permission } from "@/lib/domain/permissions";
import { ROLE, type Role } from "@/lib/domain/roles";
import type { ChapterStatus } from "@/lib/domain/status";

export type MembershipContext = {
  membershipId: string;
  chapterId: string;
  chapterName: string;
  chapterStatus: ChapterStatus;
  role: Role;
  status: "active" | "invited" | "suspended" | "archived";
};

export type UserContext = {
  userId: string;
  memberships: MembershipContext[];
};

/**
 * Loads authenticated user and active memberships (no redirect).
 * Canonical entry for both pages and API route handlers.
 */
export async function loadUserContext(): Promise<UserContext | null> {
  const supabase = getSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("memberships")
    .select("id, chapter_id, role, status, chapter:chapters(id, name, status)")
    .eq("user_id", user.id)
    .eq("status", "active");

  if (error || !data || data.length === 0) {
    return null;
  }

  return {
    userId: user.id,
    memberships: data.map((row) => {
      const chapterRecord = Array.isArray(row.chapter) ? row.chapter[0] : row.chapter;

      return {
        membershipId: row.id,
        chapterId: row.chapter_id,
        chapterName: chapterRecord?.name ?? "Unknown Chapter",
        chapterStatus: (chapterRecord?.status ?? "active") as ChapterStatus,
        role: row.role as Role,
        status: row.status
      };
    })
  };
}

export async function requireUserContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    redirect("/");
  }
  return context;
}

export function findPermissionMembership(
  context: UserContext,
  permission: Permission
): MembershipContext | undefined {
  return context.memberships.find((entry) => hasPermission(entry.role, permission));
}

export function findHqMembership(context: UserContext): MembershipContext | undefined {
  return context.memberships.find((entry) => isHqRole(entry.role));
}

export function findChapterViewMembership(
  context: UserContext,
  chapterId?: string
): MembershipContext | undefined {
  return context.memberships.find(
    (entry) =>
      hasPermission(entry.role, "dashboard.chapter.view") &&
      (!chapterId || entry.chapterId === chapterId)
  );
}

/**
 * HQ-only permission check: membership must be an HQ role and grant the permission.
 * Avoids relying on membership row order when a user has both HQ and chapter roles.
 */
export function findHqPermission(
  context: UserContext,
  permission: Permission
): MembershipContext | undefined {
  return context.memberships.find(
    (entry) => isHqRole(entry.role) && hasPermission(entry.role, permission)
  );
}

/** Chapter-scoped finance read (obligations, standing, chapter-visible history). */
export function findChapterFinanceRead(
  context: UserContext,
  chapterId: string
): MembershipContext | undefined {
  return context.memberships.find(
    (entry) =>
      entry.chapterId === chapterId && hasPermission(entry.role, "finance.chapter.view")
  );
}

/** Chapter-scoped booking visibility (same chapter only). */
export function findBookingsChapterView(
  context: UserContext,
  chapterId: string
): MembershipContext | undefined {
  return context.memberships.find(
    (entry) =>
      entry.chapterId === chapterId && hasPermission(entry.role, "bookings.chapter.view")
  );
}

/** HQ cross-chapter booking visibility. */
export function findHqBookingsView(context: UserContext): MembershipContext | undefined {
  return findHqPermission(context, "bookings.hq.view");
}

/** Chapter head/manager with booking create rights for operational edits. */
export function findChapterBookingEditor(
  context: UserContext,
  chapterId: string
): MembershipContext | undefined {
  return context.memberships.find(
    (entry) =>
      entry.chapterId === chapterId &&
      (entry.role === ROLE.CHAPTER_HEAD || entry.role === ROLE.CHAPTER_MANAGER) &&
      hasPermission(entry.role, "bookings.create")
  );
}

/** Active DJ membership in a chapter with DJ portal access. */
export function findDjPortalMembership(
  context: UserContext,
  chapterId: string
): MembershipContext | undefined {
  return context.memberships.find(
    (entry) =>
      entry.chapterId === chapterId &&
      entry.role === ROLE.DJ &&
      entry.status === "active" &&
      hasPermission(entry.role, "dj.portal.view")
  );
}
