import { z } from "zod";

export const barVenueUpsertSchema = z.object({
  chapterId: z.string().uuid(),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, and hyphens."),
  displayName: z.string().trim().min(1).max(200),
  isOpen: z.boolean()
});

export const barMenuItemUpsertSchema = z.object({
  chapterId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  priceMinor: z.number().int().positive(),
  sortOrder: z.number().int().min(0).max(1_000_000).optional(),
  isAvailable: z.boolean().optional()
});

export const barCustomerCheckoutSchema = z.object({
  venueSlug: z.string().trim().min(1),
  lines: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99)
      })
    )
    .min(1)
    .max(50),
  customerName: z.string().trim().max(200).optional().nullable(),
  customerPhone: z.string().trim().max(40).optional().nullable()
});

export const barOrderStatusUpdateSchema = z.object({
  chapterId: z.string().uuid(),
  orderId: z.string().uuid(),
  status: z.enum(["ready", "fulfilled"])
});

export const chapterStripePlatformFeeUpdateSchema = z.object({
  platformFeeBps: z.number().int().min(0).max(10000)
});

export type BarVenueUpsertInput = z.infer<typeof barVenueUpsertSchema>;
export type BarMenuItemUpsertInput = z.infer<typeof barMenuItemUpsertSchema>;
export type BarCustomerCheckoutInput = z.infer<typeof barCustomerCheckoutSchema>;
