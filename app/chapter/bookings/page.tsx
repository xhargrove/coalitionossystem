import { findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { listBookingsForChapter } from "@/lib/server/bookingOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterBookingsPage() {
  const context = await requireUserContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    redirect("/");
  }

  let bookings: Awaited<ReturnType<typeof listBookingsForChapter>>;
  try {
    bookings = await listBookingsForChapter(membership.chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main style={{ padding: "2rem", maxWidth: 900 }}>
          <h1>Chapter bookings</h1>
          <p>Your role does not include booking visibility for this chapter.</p>
        </main>
      );
    }
    throw error;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 900 }}>
      <p>
        <a href="/chapter">← Chapter</a>
      </p>
      <h1>Chapter bookings</h1>
      <p>Chapter-scoped booking list (same chapter only).</p>
      {bookings.length === 0 ? (
        <p>No bookings for this chapter.</p>
      ) : (
        <ul>
          {bookings.map((b) => (
            <li key={b.id as string} style={{ marginBottom: "0.5rem" }}>
              <a href={`/chapter/bookings/${b.id as string}`}>
                <strong>{b.event_title as string}</strong>
              </a>{" "}
              — {b.status as string}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
