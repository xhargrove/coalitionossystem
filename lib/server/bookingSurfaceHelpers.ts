/**
 * Pure helpers for operator booking list/dashboard surfaces (no I/O).
 */

/** Count bookings by status string (RLS-filtered rows in, rollup out). */
export function rollupBookingStatuses(rows: Array<{ status: string }>): Record<string, number> {
  const byStatus: Record<string, number> = {};
  for (const b of rows) {
    const s = b.status;
    byStatus[s] = (byStatus[s] ?? 0) + 1;
  }
  return byStatus;
}

type ChapterEmbed = { name?: string } | null;

/** Supabase embed `chapters ( name )` on a booking row. */
export function chapterNameFromBookingRow(row: {
  chapters?: ChapterEmbed | ChapterEmbed[];
}): string | null {
  const c = row.chapters;
  if (!c) return null;
  const one = Array.isArray(c) ? c[0] : c;
  return one?.name ?? null;
}
