import { z } from "zod";
import { PARTICIPANT_ROLE } from "@/lib/domain/bookingSemantics";

export const bookingReplacementSchema = z.object({
  declinedParticipantId: z.string().uuid(),
  membershipId: z.string().uuid(),
  participantRole: z.enum([
    PARTICIPANT_ROLE.TALENT,
    PARTICIPANT_ROLE.STAFF,
    PARTICIPANT_ROLE.OTHER
  ])
});

export const bookingOperatorNotesPatchSchema = z
  .object({
    notesDjVisible: z.string().max(8000).nullable().optional(),
    notesInternal: z.string().max(8000).nullable().optional()
  })
  .superRefine((val, ctx) => {
    const hasDj = val.notesDjVisible !== undefined;
    const hasInt = val.notesInternal !== undefined;
    if (!hasDj && !hasInt) {
      ctx.addIssue({
        code: "custom",
        message: "At least one of notesDjVisible or notesInternal is required"
      });
    }
  });
