import { z } from "zod";

export const bitbCheckoutSchema = z.object({
  slug: z.string().trim().min(1),
  customerEmail: z.string().trim().email(),
  artistName: z.string().trim().min(1).max(300),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD."),
  djUserId: z.string().uuid()
});

export const bitbOfferUpsertSchema = z.object({
  chapterId: z.string().uuid(),
  publicSlug: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, and hyphens."),
  displayLabel: z.string().trim().min(1).max(200).optional(),
  isEnabled: z.boolean().optional()
});
