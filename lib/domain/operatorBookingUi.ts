import { hasPermission } from "@/lib/domain/permissions";
import type { MembershipContext } from "@/lib/auth/context";

/**
 * Which operator notes fields the current session may edit (server-derived; use for honest UI).
 * HQ vs chapter editor — same permission names, evaluated per membership.
 */
export function operatorNotesFieldCapabilities(params: {
  hq?: MembershipContext | null;
  editor?: MembershipContext | null;
}): { canEditDjVisible: boolean; canEditInternal: boolean } {
  const { hq, editor: ed } = params;
  return {
    canEditDjVisible:
      (!!hq && hasPermission(hq.role, "bookings.notes.dj_visible.manage")) ||
      (!!ed && hasPermission(ed.role, "bookings.notes.dj_visible.manage")),
    canEditInternal:
      (!!hq && hasPermission(hq.role, "bookings.notes.internal.manage")) ||
      (!!ed && hasPermission(ed.role, "bookings.notes.internal.manage"))
  };
}
