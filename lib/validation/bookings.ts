import { z } from "zod";
import {
  BOOKING_STATUS,
  BOOKING_PAYOUT_STATUS,
  COMMISSION_BASIS,
  COMMISSION_LINE_TYPE,
  PARTICIPANT_ROLE
} from "@/lib/domain/bookingSemantics";

const isoDateTime = z.string().datetime({ offset: true });
const currency = z.string().length(3);

export const bookingCreateSchema = z.object({
  chapterId: z.string().uuid(),
  clientName: z.string().min(1).max(500),
  eventTitle: z.string().min(1).max(500),
  eventStartsAt: isoDateTime,
  eventEndsAt: isoDateTime.optional().nullable(),
  locationText: z.string().max(2000).default(""),
  contactEmail: z.string().email().optional().nullable(),
  contactPhone: z.string().max(50).optional().nullable(),
  grossAmountMinor: z.number().int().positive(),
  currency: currency.default("USD"),
  commissionBasis: z.enum([COMMISSION_BASIS.GROSS]).default(COMMISSION_BASIS.GROSS),
  notes: z.string().max(8000).optional().nullable(),
  /** Operator-only; never shown to DJs (stored in `booking_internal_notes`). */
  notesInternal: z.string().max(8000).optional().nullable(),
  /** Chapter attests required per-event fee was paid before organizing (else org retention applies on approval). */
  chapterPerEventFeePrepaid: z.boolean().optional()
});

export const bookingDraftUpdateSchema = z.object({
  clientName: z.string().min(1).max(500).optional(),
  eventTitle: z.string().min(1).max(500).optional(),
  eventStartsAt: isoDateTime.optional(),
  eventEndsAt: isoDateTime.optional().nullable(),
  locationText: z.string().max(2000).optional(),
  contactEmail: z.string().email().optional().nullable(),
  contactPhone: z.string().max(50).optional().nullable(),
  grossAmountMinor: z.number().int().positive().optional(),
  currency: currency.optional(),
  notes: z.string().max(8000).optional().nullable(),
  notesInternal: z.string().max(8000).optional().nullable(),
  chapterPerEventFeePrepaid: z.boolean().optional(),
  expectedVersion: z.number().int().positive()
});

export const commissionLineSchema = z.object({
  lineType: z.enum([
    COMMISSION_LINE_TYPE.HQ,
    COMMISSION_LINE_TYPE.CHAPTER,
    COMMISSION_LINE_TYPE.PARTICIPANT
  ]),
  membershipId: z.string().uuid().optional().nullable(),
  amountMinor: z.number().int().positive()
});

export const bookingApproveSchema = z.object({
  commissionLines: z.array(commissionLineSchema).min(2),
  expectedVersion: z.number().int().positive()
});

export const bookingRejectSchema = z.object({
  reason: z.string().min(1).max(4000),
  expectedVersion: z.number().int().positive()
});

export const bookingTransitionActionSchema = z.object({
  expectedVersion: z.number().int().positive()
});

export const bookingPayoutUpdateSchema = z.object({
  payoutStatus: z.enum([
    BOOKING_PAYOUT_STATUS.PENDING,
    BOOKING_PAYOUT_STATUS.APPROVED,
    BOOKING_PAYOUT_STATUS.HELD,
    BOOKING_PAYOUT_STATUS.PAID,
    BOOKING_PAYOUT_STATUS.CANCELLED
  ]),
  expectedVersion: z.number().int().positive()
});

export const participantAssignSchema = z.object({
  membershipId: z.string().uuid(),
  participantRole: z.enum([
    PARTICIPANT_ROLE.TALENT,
    PARTICIPANT_ROLE.STAFF,
    PARTICIPANT_ROLE.OTHER
  ])
});

export const bookingStatusEnum = z.enum([
  BOOKING_STATUS.DRAFT,
  BOOKING_STATUS.SUBMITTED,
  BOOKING_STATUS.UNDER_REVIEW,
  BOOKING_STATUS.APPROVED,
  BOOKING_STATUS.CONFIRMED,
  BOOKING_STATUS.COMPLETED,
  BOOKING_STATUS.CANCELLED,
  BOOKING_STATUS.REJECTED
]);
