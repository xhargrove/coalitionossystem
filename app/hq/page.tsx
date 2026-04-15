import { findHqMembership, requireUserContext } from "@/lib/auth/context";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HqDashboardPage() {
  const context = await requireUserContext();
  const membership = findHqMembership(context);
  if (!membership) {
    redirect("/chapter");
  }

  return (
    <main style={{ padding: "2rem", maxWidth: 1100 }}>
      <h1>HQ Dashboard</h1>
      <p>Role: {membership.role}</p>
      <p>Scope: Cross-chapter visibility based on centralized permissions.</p>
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
          Chapter operations: <a href="/hq/chapters">Chapters</a>. People directory:{" "}
          <a href="/hq/people">HQ People</a>. Finance: <a href="/hq/finance">HQ Finance</a>.
          Bookings: <a href="/hq/bookings">HQ Bookings</a>. Lifecycle policy:{" "}
          <a href="/hq/lifecycle-policy">Lifecycle Policy</a>.
        </p>
      </section>
    </main>
  );
}
