import { findChapterViewMembership, requireUserContext } from "@/lib/auth/context";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ChapterDashboardPage() {
  const context = await requireUserContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    redirect("/");
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1100 }}>
      <h1>Chapter Dashboard</h1>
      <p>Role: {membership.role}</p>
      <p>Chapter Scope: {membership.chapterId}</p>
      <section
        style={{
          marginTop: "1rem",
          border: "1px solid #ddd",
          borderRadius: 8,
          padding: "1rem"
        }}
      >
        <h2>Empty State</h2>
        <p>
          <a href="/chapter/operations">Chapter operations</a> ·{" "}
          <a href="/chapter/roster">Roster</a> · <a href="/chapter/finance">Finance</a> ·{" "}
          <a href="/chapter/bookings">Bookings</a> · <a href="/chapter/dj">DJ workspace</a>
        </p>
      </section>
    </main>
  );
}
