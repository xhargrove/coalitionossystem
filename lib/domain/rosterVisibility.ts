import type { MembershipContext, UserContext } from "@/lib/auth/context";
import { ROLE } from "@/lib/domain/roles";

/**
 * Full roster identity (emails, Auth user ids) is platform-owner only — super admins.
 * Chapter leads, HQ admins, and other roles use `chapter.roster.view` without direct identifiers.
 */
export function canViewChapterRosterPii(context: UserContext, _chapterActor: MembershipContext): boolean {
  return context.memberships.some((m) => m.role === ROLE.SUPER_ADMIN);
}

type RosterPiiRow = {
  user_id: string;
  contact_email: string | null;
  sign_in_email?: string | null;
  internal_notes?: string | null;
};

/**
 * Strips direct identifiers from the payload when the caller is not allowed to see them
 * (avoids leaking PII in rendered output and RSC props).
 */
export function applyChapterRosterPiiPolicy<T extends RosterPiiRow>(rows: T[], canViewPii: boolean): T[] {
  if (canViewPii) {
    return rows;
  }
  return rows.map(
    (r) =>
      ({
        ...r,
        user_id: "",
        contact_email: null,
        sign_in_email: null,
        internal_notes: null
      }) as T
  );
}
