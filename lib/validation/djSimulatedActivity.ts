import { z } from "zod";

export const createDjSimulatedActivitySchema = z.object({
  chapterId: z.string().uuid(),
  presetId: z.string().min(1).max(80),
  /** Which artist was booked — required for artist_booking preset in UI; optional string max length */
  artistBooked: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable()
});

export type CreateDjSimulatedActivityInput = z.infer<typeof createDjSimulatedActivitySchema>;
