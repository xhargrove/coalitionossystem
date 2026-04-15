import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAPTER_STATUS } from "@/lib/domain/status";
import { ChapterOperationError } from "@/lib/server/chapterErrors";

const loadUserContextMock = vi.fn();
const findHqPermissionMock = vi.fn();
const getSupabaseServerClientMock = vi.fn();
const getChapterFinanceSnapshotMock = vi.fn();
const listChapterFinanceStandingSnapshotsMock = vi.fn();

vi.mock("@/lib/auth/context", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/context")>(
    "@/lib/auth/context"
  );
  return {
    ...actual,
    loadUserContext: loadUserContextMock,
    findHqPermission: findHqPermissionMock
  };
});

vi.mock("@/lib/auth/supabaseServer", () => ({
  getSupabaseServerClient: getSupabaseServerClientMock
}));

vi.mock("@/lib/server/financeOperations", () => ({
  getChapterFinanceSnapshot: getChapterFinanceSnapshotMock,
  listChapterFinanceStandingSnapshots: listChapterFinanceStandingSnapshotsMock
}));

function makeSupabase(chapterStatus: string = CHAPTER_STATUS.ACTIVE) {
  const events: Array<Record<string, unknown>> = [];
  const updates: Array<Record<string, unknown>> = [];

  const supabase = {
    events,
    updates,
    from(table: string) {
      if (table === "chapters") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "10000000-0000-4000-8000-000000000003",
                  name: "Chapter A",
                  status: chapterStatus
                },
                error: null
              })
            })
          }),
          update: (payload: Record<string, unknown>) => {
            updates.push({ table, payload });
            return {
              eq: async () => ({ error: null })
            };
          }
        };
      }
      if (table === "lifecycle_policy_overrides") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                or: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: null, error: null })
                    })
                  })
                })
              })
            })
          })
        };
      }
      if (table === "lifecycle_policy_chapter_state") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  chapter_id: "10000000-0000-4000-8000-000000000003",
                  finance_restriction_active: false
                },
                error: null
              })
            })
          }),
          upsert: async (payload: Record<string, unknown>) => {
            updates.push({ table, payload });
            return { error: null };
          }
        };
      }
      if (table === "lifecycle_policy_evaluations") {
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({ data: { id: "eval-1" }, error: null })
            })
          })
        };
      }
      if (table === "lifecycle_policy_events") {
        return {
          insert: async (payload: Record<string, unknown>) => {
            events.push(payload);
            return { error: null };
          }
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    }
  };

  return supabase;
}

describe("lifecycle policy operations", () => {
  beforeEach(() => {
    loadUserContextMock.mockReset();
    findHqPermissionMock.mockReset();
    getSupabaseServerClientMock.mockReset();
    getChapterFinanceSnapshotMock.mockReset();
    listChapterFinanceStandingSnapshotsMock.mockReset();
    loadUserContextMock.mockResolvedValue({ userId: "u1", memberships: [] });
    findHqPermissionMock.mockImplementation((_ctx, permission: string) =>
      permission === "lifecycle.policy.apply" || permission === "lifecycle.policy.evaluate"
        ? { membershipId: "hq1" }
        : undefined
    );
    getChapterFinanceSnapshotMock.mockResolvedValue({
      standing: "delinquent",
      restrictionReadiness: {
        recommendedAction: "restrict",
        reasonCodes: ["overdue_grace"]
      },
      metrics: {}
    });
  });

  it("applies restriction through canonical policy action path and writes audit events", async () => {
    const supabase = makeSupabase(CHAPTER_STATUS.ACTIVE);
    getSupabaseServerClientMock.mockReturnValue(supabase);
    const { applyLifecyclePolicyAction } = await import(
      "@/lib/server/lifecyclePolicyOperations"
    );

    const result = await applyLifecyclePolicyAction({
      chapterId: "10000000-0000-4000-8000-000000000003",
      action: "apply_restriction"
    });

    expect(result.statusMutated).toBe(true);
    expect(supabase.updates.some((u) => u.table === "chapters")).toBe(true);
    expect(
      supabase.events.some((e) => e.event_type === "policy_action_applied")
    ).toBe(true);
  });

  it("rejects unauthorized apply attempts", async () => {
    const supabase = makeSupabase(CHAPTER_STATUS.ACTIVE);
    getSupabaseServerClientMock.mockReturnValue(supabase);
    findHqPermissionMock.mockReturnValue(undefined);
    const { applyLifecyclePolicyAction } = await import(
      "@/lib/server/lifecyclePolicyOperations"
    );

    await expect(
      applyLifecyclePolicyAction({
        chapterId: "10000000-0000-4000-8000-000000000003",
        action: "apply_restriction"
      })
    ).rejects.toBeInstanceOf(ChapterOperationError);
  });

  it("blocks invalid transition through policy path and audits block", async () => {
    const supabase = makeSupabase(CHAPTER_STATUS.SUSPENDED);
    getSupabaseServerClientMock.mockReturnValue(supabase);
    getChapterFinanceSnapshotMock.mockResolvedValue({
      standing: "good_standing",
      restrictionReadiness: {
        recommendedAction: "none",
        reasonCodes: ["no_active_obligations"]
      },
      metrics: {}
    });
    const { applyLifecyclePolicyAction } = await import(
      "@/lib/server/lifecyclePolicyOperations"
    );

    await expect(
      applyLifecyclePolicyAction({
        chapterId: "10000000-0000-4000-8000-000000000003",
        action: "clear_finance_restriction"
      })
    ).rejects.toMatchObject({ code: "action_blocked" });
    expect(
      supabase.events.some((e) => e.event_type === "policy_action_blocked")
    ).toBe(true);
  });
});
