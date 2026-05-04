import { z } from "zod";

export const patchDjChapterProfileSchema = z.object({
  chapterId: z.string().uuid(),
  stageName: z.string().trim().min(2, "Stage name is required (at least 2 characters).").max(200),
  primaryCity: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  shortBio: z.string().trim().max(2000).optional()
});

export type PatchDjChapterProfileInput = z.infer<typeof patchDjChapterProfileSchema>;
