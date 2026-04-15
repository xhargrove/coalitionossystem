export const ROLE = {
  SUPER_ADMIN: "super_admin",
  HQ_ADMIN: "hq_admin",
  FINANCE_ADMIN: "finance_admin",
  COMPLIANCE_ADMIN: "compliance_admin",
  CHAPTER_HEAD: "chapter_head",
  CHAPTER_MANAGER: "chapter_manager",
  DJ: "dj",
  STAFF: "staff",
  ARTIST: "artist",
  CONTRACTOR: "contractor",
  VIEWER: "viewer"
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export const HQ_ROLES: ReadonlySet<Role> = new Set([
  ROLE.SUPER_ADMIN,
  ROLE.HQ_ADMIN,
  ROLE.FINANCE_ADMIN,
  ROLE.COMPLIANCE_ADMIN
]);

export const CHAPTER_ROLES: ReadonlySet<Role> = new Set([
  ROLE.CHAPTER_HEAD,
  ROLE.CHAPTER_MANAGER,
  ROLE.DJ,
  ROLE.STAFF,
  ROLE.ARTIST,
  ROLE.CONTRACTOR,
  ROLE.VIEWER
]);
