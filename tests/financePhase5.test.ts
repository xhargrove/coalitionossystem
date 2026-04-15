import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAPTER_FEE_STANDING,
  deriveRestrictionReadiness,
  FINANCE_RECOMMENDED_ACTION,
  FINANCE_REASON_CODE
} from "@/lib/domain/financeSemantics";
import { CHAPTER_STATUS } from "@/lib/domain/status";

const loadUserContextMock = vi.fn();
const getSupabaseServerClientMock = vi.fn();

vi.mock("@/lib/auth/context", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/context")>(
    "@/lib/auth/context"
  );
  return {
    ...actual,
    loadUserContext: loadUserContextMock,
    findHqPermission: vi.fn(() => ({ membershipId: "hq1" }))
  };
});

vi.mock("@/lib/auth/supabaseServer", () => ({
  getSupabaseServerClient: getSupabaseServerClientMock
}));

function makeSupabase(params: {
  chapterStatus?: string;
  rpcResult?: { data?: unknown; error?: { message: string } | null };
}) {
  return {
    from: (table: string) => {
      if (table !== "chapters") {
        throw new Error(`Unexpected table ${table}`);
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "10000000-0000-4000-8000-000000000003",
                status: params.chapterStatus ?? "active",
                name: "Test Chapter"
              },
              error: null
            })
          })
        })
      };
    },
    rpc: async () => ({
      data: params.rpcResult?.data ?? [{ payment_id: "11111111-0000-4000-8000-000000000111" }],
      error: params.rpcResult?.error ?? null
    })
  };
}

describe("Phase 5 restriction-readiness semantics", () => {
  it("warns when chapter is at risk but not overdue", () => {
    const row = deriveRestrictionReadiness({
      chapterStatus: CHAPTER_STATUS.ACTIVE,
      standing: CHAPTER_FEE_STANDING.AT_RISK,
      oldestOverdueDate: null,
      overdueCount: 0,
      overdueNetUnpaidMinor: 0,
      atRiskCount: 2
    });
    expect(row.recommendedAction).toBe(FINANCE_RECOMMENDED_ACTION.WARN);
    expect(row.reasonCodes).toEqual([FINANCE_REASON_CODE.UPCOMING_DUE_WINDOW]);
  });

  it("recommends restrict after grace period for delinquent chapter", () => {
    const oldDate = new Date(Date.now() - 16 * 86400000);
    const row = deriveRestrictionReadiness({
      chapterStatus: CHAPTER_STATUS.ACTIVE,
      standing: CHAPTER_FEE_STANDING.DELINQUENT,
      oldestOverdueDate: oldDate,
      overdueCount: 1,
      overdueNetUnpaidMinor: 150_00,
      atRiskCount: 0
    });
    expect(row.recommendedAction).toBe(FINANCE_RECOMMENDED_ACTION.RESTRICT);
    expect(row.reasonCodes).toEqual([FINANCE_REASON_CODE.OVERDUE_GRACE]);
  });

  it("requires manual suspend review for critical delinquency", () => {
    const oldDate = new Date(Date.now() - 45 * 86400000);
    const row = deriveRestrictionReadiness({
      chapterStatus: CHAPTER_STATUS.ACTIVE,
      standing: CHAPTER_FEE_STANDING.DELINQUENT,
      oldestOverdueDate: oldDate,
      overdueCount: 2,
      overdueNetUnpaidMinor: 600_00,
      atRiskCount: 0
    });
    expect(row.recommendedAction).toBe(FINANCE_RECOMMENDED_ACTION.SUSPEND_REVIEW);
    expect(row.manualReviewRequired).toBe(true);
    expect(row.reasonCodes).toEqual([FINANCE_REASON_CODE.OVERDUE_CRITICAL]);
  });
});

describe("Phase 5 atomic payment server contract", () => {
  beforeEach(() => {
    loadUserContextMock.mockReset();
    getSupabaseServerClientMock.mockReset();
    loadUserContextMock.mockResolvedValue({
      userId: "22222222-0000-4000-8000-000000000222",
      memberships: []
    });
  });

  it("returns payment id when atomic RPC succeeds", async () => {
    getSupabaseServerClientMock.mockReturnValue(makeSupabase({}));
    const { recordPayment } = await import("@/lib/server/financeOperations");

    const result = await recordPayment({
      chapterId: "10000000-0000-4000-8000-000000000003",
      amountMinor: 100_00,
      currency: "USD",
      receivedAt: "2026-04-16T00:00:00.000Z",
      method: "manual",
      allocations: [
        {
          obligationId: "10000000-0000-4000-8000-000000000011",
          amountMinor: 100_00
        }
      ]
    });

    expect(result.paymentId).toBe("11111111-0000-4000-8000-000000000111");
  });

  it("throws canonical atomic error when RPC fails (rollback path)", async () => {
    getSupabaseServerClientMock.mockReturnValue(
      makeSupabase({ rpcResult: { error: { message: "allocation sum mismatch" } } })
    );
    const { recordPayment } = await import("@/lib/server/financeOperations");

    await expect(
      recordPayment({
        chapterId: "10000000-0000-4000-8000-000000000003",
        amountMinor: 100_00,
        currency: "USD",
        receivedAt: "2026-04-16T00:00:00.000Z",
        method: "manual",
        allocations: [
          {
            obligationId: "10000000-0000-4000-8000-000000000011",
            amountMinor: 100_00
          }
        ]
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "payment_atomic_failed"
    });
  });

  it("rejects archived chapter before attempting payment mutation", async () => {
    getSupabaseServerClientMock.mockReturnValue(
      makeSupabase({ chapterStatus: CHAPTER_STATUS.ARCHIVED })
    );
    const { recordPayment } = await import("@/lib/server/financeOperations");

    await expect(
      recordPayment({
        chapterId: "10000000-0000-4000-8000-000000000003",
        amountMinor: 100_00,
        currency: "USD",
        receivedAt: "2026-04-16T00:00:00.000Z",
        method: "manual",
        allocations: [
          {
            obligationId: "10000000-0000-4000-8000-000000000011",
            amountMinor: 100_00
          }
        ]
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "chapter_archived"
    });
  });
});
