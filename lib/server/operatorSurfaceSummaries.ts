import {
  findChapterBookingEditor,
  findHqBookingsView,
  type UserContext
} from "@/lib/auth/context";
import { hasPermission } from "@/lib/domain/permissions";
import { BOOKING_STATUS } from "@/lib/domain/bookingSemantics";
import { rollupBookingStatuses } from "@/lib/server/bookingSurfaceHelpers";
import { listDeclinedAssignmentsNeedingReplacement } from "@/lib/server/bookingExecutionOperations";
import { listBookingsForChapter, listBookingsForHq } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";

const ATTENTION_STATUSES = new Set<string>([
  BOOKING_STATUS.SUBMITTED,
  BOOKING_STATUS.UNDER_REVIEW
]);

export type HqBookingsSurfaceSummary = {
  total: number;
  needsAttention: number;
  byStatus: Record<string, number>;
};

export type ChapterBookingsSurfaceSummary = {
  total: number;
  needsAttention: number;
  byStatus: Record<string, number>;
  /** Declined assignments needing replacement in this chapter; null if viewer cannot see the queue. */
  replacementQueueCount: number | null;
};

/**
 * HQ dashboard booking counts from existing list API (RLS-respecting).
 */
export async function summarizeHqBookingsSurface(): Promise<HqBookingsSurfaceSummary> {
  const rows = await listBookingsForHq();
  const byStatus = rollupBookingStatuses(rows.map((b) => ({ status: b.status as string })));
  let needsAttention = 0;
  for (const b of rows) {
    const s = b.status as string;
    if (ATTENTION_STATUSES.has(s)) {
      needsAttention += 1;
    }
  }
  return { total: rows.length, needsAttention, byStatus };
}

/**
 * Chapter operator snapshot: booking counts + optional replacement queue depth.
 */
export async function summarizeChapterBookingsSurface(
  context: UserContext,
  chapterId: string
): Promise<ChapterBookingsSurfaceSummary> {
  const rows = await listBookingsForChapter(chapterId);
  const byStatus = rollupBookingStatuses(rows.map((b) => ({ status: b.status as string })));
  let needsAttention = 0;
  for (const b of rows) {
    const s = b.status as string;
    if (ATTENTION_STATUSES.has(s)) {
      needsAttention += 1;
    }
  }

  const hq = findHqBookingsView(context);
  const editor = findChapterBookingEditor(context, chapterId);
  const canSeeQueue =
    (!!hq && hasPermission(hq.role, "bookings.reassign")) ||
    (!!editor && hasPermission(editor.role, "bookings.reassign"));

  let replacementQueueCount: number | null = null;
  if (canSeeQueue) {
    try {
      const q = await listDeclinedAssignmentsNeedingReplacement(chapterId);
      replacementQueueCount = q.items.length;
    } catch (error) {
      if (isChapterOperationError(error) && error.statusCode === 403) {
        replacementQueueCount = null;
      } else {
        throw error;
      }
    }
  }

  return {
    total: rows.length,
    needsAttention,
    byStatus,
    replacementQueueCount
  };
}
