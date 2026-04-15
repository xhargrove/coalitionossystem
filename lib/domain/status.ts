export const MEMBERSHIP_STATUS = {
  ACTIVE: "active",
  INVITED: "invited",
  SUSPENDED: "suspended",
  ARCHIVED: "archived"
} as const;

export type MembershipStatus =
  (typeof MEMBERSHIP_STATUS)[keyof typeof MEMBERSHIP_STATUS];

export const CHAPTER_STATUS = {
  ACTIVE: "active",
  RESTRICTED: "restricted",
  SUSPENDED: "suspended",
  ARCHIVED: "archived"
} as const;

export type ChapterStatus = (typeof CHAPTER_STATUS)[keyof typeof CHAPTER_STATUS];
