import { redirect } from "next/navigation";
import { ROLE } from "@/lib/domain/roles";
import { listDjChapterOptions, loadUserContext, type UserContext } from "@/lib/auth/context";

/**
 * True when every active membership is the DJ role — no chapter operator / HQ seats.
 * Those users should use the DJ portal instead of chapter operator surfaces.
 */
export function isDjOnlyProfile(context: UserContext): boolean {
  const active = context.memberships.filter((m) => m.status === "active");
  if (active.length === 0) return false;
  return active.every((m) => m.role === ROLE.DJ);
}

/** Sends DJs to their portal when they hit chapter operator URLs by mistake. */
export async function redirectDjOnlyToPortal(): Promise<void> {
  const context = await loadUserContext();
  if (!context || !isDjOnlyProfile(context)) return;
  const opts = listDjChapterOptions(context);
  const id = opts[0]?.chapterId;
  if (id) {
    redirect(`/chapter/dj?chapterId=${encodeURIComponent(id)}`);
  }
}
