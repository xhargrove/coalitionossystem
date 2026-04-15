import { HQ_ROLES, ROLE, type Role } from "@/lib/domain/roles";

/** Roles that may appear on a chapter-scoped membership row (not HQ-global roles). */
export const CHAPTER_MEMBERSHIP_ROLES: ReadonlySet<Role> = new Set([
  ROLE.CHAPTER_HEAD,
  ROLE.CHAPTER_MANAGER,
  ROLE.DJ,
  ROLE.STAFF,
  ROLE.ARTIST,
  ROLE.CONTRACTOR,
  ROLE.VIEWER
]);

export function isChapterScopedRole(role: Role): boolean {
  return CHAPTER_MEMBERSHIP_ROLES.has(role);
}

export function isHqOnlyMembershipRole(role: Role): boolean {
  return HQ_ROLES.has(role);
}

/**
 * Chapter operators (Head / Manager) may only assign these chapter roles — never HQ roles or chapter_head.
 */
const chapterOperatorAssignable: ReadonlySet<Role> = new Set([
  ROLE.CHAPTER_MANAGER,
  ROLE.DJ,
  ROLE.STAFF,
  ROLE.ARTIST,
  ROLE.CONTRACTOR,
  ROLE.VIEWER
]);

export function canChapterOperatorAssignTargetRole(targetRole: Role): boolean {
  return chapterOperatorAssignable.has(targetRole);
}

export function canActorAssignMembershipRole(params: {
  actorIsHq: boolean;
  actorRole: Role;
  targetRole: Role;
}): { ok: true } | { ok: false; reason: string } {
  const { actorIsHq, actorRole, targetRole } = params;

  if (actorIsHq) {
    if (isHqOnlyMembershipRole(targetRole)) {
      return { ok: true };
    }
    if (isChapterScopedRole(targetRole)) {
      return { ok: true };
    }
    return { ok: false, reason: "Invalid target role." };
  }

  if (actorRole !== ROLE.CHAPTER_HEAD && actorRole !== ROLE.CHAPTER_MANAGER) {
    return { ok: false, reason: "Insufficient role to assign memberships." };
  }

  if (targetRole === ROLE.CHAPTER_HEAD) {
    return { ok: false, reason: "Chapter Head is assigned via HQ head workflow, not local assignment." };
  }

  if (!canChapterOperatorAssignTargetRole(targetRole)) {
    return { ok: false, reason: "Target role is not assignable by chapter operators." };
  }

  return { ok: true };
}
