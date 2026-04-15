import { ROLE, type Role } from "@/lib/domain/roles";

const chapterHeadManageableRoles: ReadonlySet<Role> = new Set([
  ROLE.CHAPTER_MANAGER,
  ROLE.DJ,
  ROLE.STAFF,
  ROLE.ARTIST,
  ROLE.CONTRACTOR,
  ROLE.VIEWER
]);

export function canChapterHeadManageRole(targetRole: Role): boolean {
  return chapterHeadManageableRoles.has(targetRole);
}
