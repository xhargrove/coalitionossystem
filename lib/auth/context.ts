import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { hasPermission, isHqRole, type Permission } from "@/lib/domain/permissions";
import { ROLE, type Role } from "@/lib/domain/roles";

export type DjChapterOption = { chapterId: string; chapterName: string };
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

type MembershipRow = {
  id: string;
  chapter_id: string;
  role: string;
  status: string;
  chapter: { id?: string; name?: string; status?: string } | { id?: string; name?: string; status?: string }[] | null;
};

function mapMembershipRows(userId: string, rows: MembershipRow[]): UserContext {
  return {
    userId,
    memberships: rows.map((row) => {
      const chapterRecord = Array.isArray(row.chapter) ? row.chapter[0] : row.chapter;

      return {
        membershipId: row.id,
        chapterId: row.chapter_id,
        chapterName: chapterRecord?.name ?? "Unknown Chapter",
        chapterStatus: (chapterRecord?.status ?? "active") as ChapterStatus,
        role: row.role as Role,
        status: row.status as MembershipContext["status"]
      };
    })
  };
}

/**
 * Same membership load as {@link loadUserContext}, using an existing Supabase client (e.g. Route Handler client right after sign-in).
 */
export async function loadUserContextFromSupabaseClient(supabase: SupabaseClient): Promise<UserContext | null> {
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

  return mapMembershipRows(user.id, data as MembershipRow[]);
}

/**
 * Loads authenticated user and active memberships (no redirect).
 * Canonical entry for both pages and API route handlers.
 */
export async function loadUserContext(): Promise<UserContext | null> {
  const supabase = getSupabaseServerClient();
  return loadUserContextFromSupabaseClient(supabase);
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

/** Active DJ chapters for users who may use the DJ portal (deterministic multi-chapter selection). */
export function listDjChapterOptions(context: UserContext): DjChapterOption[] {
  return context.memberships
    .filter(
      (m) =>
        m.status === "active" &&
        m.role === ROLE.DJ &&
        hasPermission(m.role, "dj.portal.view") &&
        hasPermission(m.role, "dj.portal.multi_chapter.select")
    )
    .map((m) => ({ chapterId: m.chapterId, chapterName: m.chapterName }));
}

export function resolveDjPortalChapterId(
  context: UserContext,
  chapterIdFromQuery: string | undefined
):
  | { ok: true; chapterId: string }
  | { ok: false; code: "chapter_context_required"; options: DjChapterOption[] }
  | { ok: false; code: "no_dj_access" } {
  const options = listDjChapterOptions(context);
  if (options.length === 0) {
    return { ok: false, code: "no_dj_access" };
  }
  if (options.length === 1) {
    return { ok: true, chapterId: options[0]!.chapterId };
  }
  if (chapterIdFromQuery && options.some((o) => o.chapterId === chapterIdFromQuery)) {
    return { ok: true, chapterId: chapterIdFromQuery };
  }
  return { ok: false, code: "chapter_context_required", options };
}
