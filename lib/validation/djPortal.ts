import { z } from "zod";

export const djAssignmentRespondSchema = z.object({
  participantId: z.string().uuid(),
  action: z.enum(["accept", "decline"])
});

export const djPortalChapterSchema = z.object({
  chapterId: z.string().uuid()
});
