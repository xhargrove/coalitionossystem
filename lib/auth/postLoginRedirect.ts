import { findChapterViewMembership, findHqMembership, listDjChapterOptions, type UserContext } from "@/lib/auth/context";
import { isDjOnlyProfile } from "@/lib/auth/djWorkspace";

/**
 * Where to send the user after a successful password (or session) sign-in.
 * Prefer HQ when the user has an HQ role; otherwise chapter dashboard when allowed; otherwise home with a reason.
 */
export function resolvePostLoginRedirectPath(context: UserContext | null): string {
  if (!context?.memberships?.length) {
    return "/?signed_in=1&needs_membership=1";
  }
  if (findHqMembership(context)) {
    return "/hq";
  }
  if (isDjOnlyProfile(context)) {
    const opts = listDjChapterOptions(context);
    if (opts[0]) {
      return `/chapter/dj?chapterId=${encodeURIComponent(opts[0].chapterId)}`;
    }
  }
  if (findChapterViewMembership(context)) {
    return "/chapter";
  }
  return "/?signed_in=1&needs_scope=1";
}
