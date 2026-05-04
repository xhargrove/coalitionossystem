import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import { requireUserContext, resolveDjPortalChapterId } from "@/lib/auth/context";
import { redirectIfDjOnboardingIncomplete } from "@/lib/auth/djOnboarding";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { listDjAssignments } from "@/lib/server/djPortalOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";

export const dynamic = "force-dynamic";

export default async function DjPortalHomePage({
  searchParams
}: {
  searchParams?: { chapterId?: string };
}) {
  const context = await requireUserContext();

  const resolved = resolveDjPortalChapterId(context, searchParams?.chapterId);
  if (resolved.ok === false && resolved.code === "no_dj_access") {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">DJ portal</h1>
        <p className="cos-page-subtitle">
          This workspace is for users with an active DJ membership and DJ portal permissions.
        </p>
        <p className="cos-backlink">
          <a href="/chapter">← Chapter home</a>
        </p>
      </main>
    );
  }

  if (resolved.ok === false && resolved.code === "chapter_context_required") {
    return (
      <main className="cos-main cos-main--sm">
        <h1 className="cos-page-title">DJ portal</h1>
        <p className="cos-page-subtitle">You have DJ access in more than one chapter. Pick a chapter to continue.</p>
        <ul className="cos-list">
          {resolved.options.map((o) => (
            <li key={o.chapterId}>
              <a href={`/chapter/dj?chapterId=${encodeURIComponent(o.chapterId)}`}>{o.chapterName}</a>
            </li>
          ))}
        </ul>
        <p className="cos-muted-block">
          Or append <code className="cos-code">?chapterId=&lt;uuid&gt;</code> to any DJ portal URL.
        </p>
        <p className="cos-backlink">
          <a href="/chapter">← Chapter home</a>
        </p>
      </main>
    );
  }

  if (!resolved.ok) {
    return null;
  }
  const djChapterId = resolved.chapterId;
  await redirectIfDjOnboardingIncomplete(context.userId, djChapterId);

  let snapshot: Awaited<ReturnType<typeof listDjAssignments>> | null = null;
  try {
    snapshot = await listDjAssignments(djChapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--sm">
          <h1 className="cos-page-title">DJ portal</h1>
          <p className="cos-page-subtitle">Your role does not allow DJ portal access for this chapter.</p>
        </main>
      );
    }
    throw error;
  }

  const pending = snapshot.assignments.filter(
    (a) => a && (a.assignmentState as string) === ASSIGNMENT_STATE.PENDING_RESPONSE
  ).length;

  return (
    <main className="cos-main cos-main--lg">
      <p className="cos-backlink">
        <a href="/chapter">← Chapter</a>
      </p>
      <p className="cos-ops-kicker">DJ workspace</p>
      <h1 className="cos-page-title">Gigs</h1>
      <p className="cos-page-subtitle">
        Chapter <strong>{snapshot.chapter.name as string}</strong> — respond to assignments, see where you earn when a
        booking is approved with your commission line.
      </p>
      {snapshot.notice ? <p className="cos-callout">{snapshot.notice}</p> : null}
      {pending > 0 ? (
        <p className="cos-callout" role="status">
          <strong>{pending}</strong> assignment{pending === 1 ? "" : "s"} need a response (accept / decline).
        </p>
      ) : null}

      <section className="cos-panel" style={{ marginTop: "1.25rem" }}>
        <h2 className="cos-section-title">Your gigs</h2>
        {snapshot.assignments.length === 0 ? (
          <p className="cos-empty-honest">No active assignments in this chapter.</p>
        ) : (
          <ul className="cos-list">
            {snapshot.assignments.map((a) => {
              if (!a) return null;
              const b = a.booking as { event_title?: string; status?: string };
              const needsYou = (a.assignmentState as string) === ASSIGNMENT_STATE.PENDING_RESPONSE;
              return (
                <li key={String(a.participantId)}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                    <a
                      href={`/chapter/dj/bookings/${String(a.bookingId)}?chapterId=${encodeURIComponent(djChapterId)}`}
                    >
                      <strong>{b.event_title ?? "Booking"}</strong>
                    </a>
                    <WorkflowBadge tone={needsYou ? "attention" : "neutral"}>{String(a.assignmentState)}</WorkflowBadge>
                    <span className="cos-text-muted" style={{ fontSize: "0.88rem" }}>
                      Booking {String(b.status ?? "—")}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title">Earning with the organization</h2>
        <p style={{ marginTop: 0 }}>
          Coalition treats DJs as partners: you help place talent on events and can sell add-ons like email outreach.
          When HQ approves a booking and records commission lines, your share shows on the gig detail page. Selling email
          blast packages and paying you a sales commission is planned; use your chapter&apos;s tools for campaigns until
          that ships here.
        </p>
      </section>

      <section className="cos-panel">
        <h2 className="cos-section-title">More</h2>
        <p style={{ margin: 0, display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          <a className="cos-btn cos-btn--secondary" href={`/chapter/dj/activity?chapterId=${djChapterId}`}>
            Simulated ledger
          </a>
          <a className="cos-btn cos-btn--secondary" href={`/chapter/dj/announcements?chapterId=${djChapterId}`}>
            Announcements &amp; outreach
          </a>
        </p>
      </section>

      <p className="cos-muted-block" style={{ marginBottom: 0 }}>
        Accept or decline when the booking is in a respondable window. Payout execution stays with HQ and chapter finance;
        this app tracks assignments and approved commission lines.
      </p>
    </main>
  );
}
