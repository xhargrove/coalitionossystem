import { z } from "zod";
import { FEE_CADENCE, PAYMENT_METHOD } from "@/lib/domain/financeSemantics";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

export const feePlanCreateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  amountMinor: z.number().int().positive(),
  currency: z.string().min(3).max(3).default("USD"),
  cadence: z.enum([
    FEE_CADENCE.MONTHLY,
    FEE_CADENCE.QUARTERLY,
    FEE_CADENCE.ANNUAL,
    FEE_CADENCE.ONE_TIME
  ])
});

export const feeObligationCreateSchema = z.object({
  chapterId: z.string().uuid(),
  feePlanId: z.string().uuid().optional().nullable(),
  billingPeriodStart: isoDate,
  billingPeriodEnd: isoDate,
  dueAt: z.string().datetime({ offset: true }),
  amountMinor: z.number().int().positive(),
  currency: z.string().min(3).max(3).default("USD")
});

export const paymentAllocationInputSchema = z.object({
  obligationId: z.string().uuid(),
  amountMinor: z.number().int().positive()
});

export const paymentRecordSchema = z
  .object({
    chapterId: z.string().uuid(),
    amountMinor: z.number().int().positive(),
    currency: z.string().min(3).max(3).default("USD"),
    receivedAt: z.string().datetime({ offset: true }),
    method: z.enum([PAYMENT_METHOD.MANUAL, PAYMENT_METHOD.EXTERNAL]),
    referenceNote: z.string().max(2000).optional().nullable(),
    allocations: z.array(paymentAllocationInputSchema).min(1)
  })
  .refine(
    (row) =>
      new Set(row.allocations.map((a) => a.obligationId)).size ===
      row.allocations.length,
    { message: "Each obligation may appear at most once per payment" }
  );

export const obligationWaiveSchema = z.object({
  waivedAmountMinor: z.number().int().nonnegative()
});
