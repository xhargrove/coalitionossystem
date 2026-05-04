import { z } from "zod";
import { chapterStatusSchema, roleSchema } from "@/lib/validation/domain";

export const chapterCreateSchema = z.object({
  networkId: z.string().uuid(),
  name: z.string().min(2).max(120),
  slug: z
    .string()
    .trim()
    .transform((s) => s.toLowerCase())
    .pipe(z.string().min(2).max(120).regex(/^[a-z0-9-]+$/)),
  profileSummary: z.string().max(500).optional(),
  city: z.string().max(120).optional(),
  region: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
  adminFlags: z.record(z.boolean()).optional()
});

export const chapterUpdateSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  profileSummary: z.string().max(500).optional(),
  city: z.string().max(120).optional(),
  region: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
  adminFlags: z.record(z.boolean()).optional()
});

export const chapterStatusUpdateSchema = z.object({
  status: chapterStatusSchema
});

export const chapterHeadAssignmentSchema = z.object({
  membershipId: z.string().uuid()
});

export const chapterRosterRoleUpdateSchema = z.object({
  role: roleSchema
});
