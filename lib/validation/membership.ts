import { z } from "zod";
import { ROLE } from "@/lib/domain/roles";
import { membershipStatusSchema, roleSchema } from "@/lib/validation/domain";

/** Roles that may be granted via chapter invite (never HQ roles, never chapter_head). */
export const inviteChapterRoleSchema = z.enum([
  ROLE.CHAPTER_MANAGER,
  ROLE.DJ,
  ROLE.STAFF,
  ROLE.ARTIST,
  ROLE.CONTRACTOR,
  ROLE.VIEWER
]);

export const inviteMemberSchema = z.object({
  email: z.string().email(),
  chapterId: z.string().uuid(),
  role: inviteChapterRoleSchema
});

export const provisionMemberSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12).max(128),
  chapterId: z.string().uuid(),
  role: roleSchema,
  /** If true, membership starts active; otherwise invited. */
  activateImmediately: z.boolean().optional()
});

export const membershipStatusUpdateBodySchema = z.object({
  status: membershipStatusSchema
});

export const membershipProfileUpdateSchema = z.object({
  displayName: z.string().max(200).optional(),
  internalNotes: z.string().max(4000).optional()
});
