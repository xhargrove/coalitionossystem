import { WorkflowBadge } from "@/components/product/WorkflowBadge";
import { findDjPortalMembership, requireUserContext, resolveDjPortalChapterId } from "@/lib/auth/context";
import { redirectIfDjOnboardingIncomplete } from "@/lib/auth/djOnboarding";
import { ASSIGNMENT_STATE } from "@/lib/domain/djAssignmentWorkflow";
import { getDjBookingDetail } from "@/lib/server/djPortalOperations";
import { isChapterOperationError } from "@/lib/server/chapterErrors";

export const dynamic = "force-dynamic";

export default async function DjBookingDetailPage({
  params,
  searchParams
}: {
  params: { bookingId: string };
  searchParams: { chapterId?: string };
}) {
  const context = await requireUserContext();

  const resolved = resolveDjPortalChapterId(context, searchParams?.chapterId);
  if (resolved.ok === false && resolved.code === "chapter_context_required") {
    return (
      <main className="cos-main cos-main--sm">
          <p className="cos-page-subtitle">Choose a chapter for DJ portal.</p>
          <ul className="cos-list">
            {resolved.options.map((o) => (
              <li key={o.chapterId}>
                <a
                  href={`/chapter/dj/bookings/${params.bookingId}?chapterId=${encodeURIComponent(o.chapterId)}`}
                >
                  {o.chapterName}
                </a>
              </li>
            ))}
          </ul>
        </main>
    );
  }

  if (!resolved.ok || !findDjPortalMembership(context, resolved.chapterId)) {
    return (
      <main className="cos-main cos-main--md">
          <p className="cos-page-subtitle">Missing or invalid chapter context for DJ portal.</p>
        </main>
    );
  }

  const chapterId = resolved.chapterId;
  await redirectIfDjOnboardingIncomplete(context.userId, chapterId);

  let detail: Awaited<ReturnType<typeof getDjBookingDetail>>;
  try {
    detail = await getDjBookingDetail(params.bookingId, chapterId);
  } catch (error) {
    if (isChapterOperationError(error) && error.statusCode === 403) {
      return (
        <main className="cos-main cos-main--sm">
            <h1 className="cos-page-title">Booking</h1>
            <p className="cos-page-subtitle">You are not assigned to this booking or cannot access it.</p>
          </main>
      );
    }
    throw error;
  }

  const assignTone =
    detail.myParticipant.assignmentState === ASSIGNMENT_STATE.PENDING_RESPONSE ? "attention" : "neutral";

  return (
    <main className="cos-main cos-main--md">
        <p className="cos-backlink">
          <a href={`/chapter/dj?chapterId=${encodeURIComponent(chapterId)}`}>← DJ workspace</a>
        </p>
        <p className="cos-ops-kicker">DJ booking</p>
        <h1 className="cos-page-title">{detail.eventTitle}</h1>
        <p className="cos-page-subtitle" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
          <span>Booking</span>
          <WorkflowBadge>{detail.bookingStatus}</WorkflowBadge>
          <span>·</span>
          <span>Payout</span>
          <WorkflowBadge>{detail.payoutStatus}</WorkflowBadge>
        </p>
        <p>
          Starts: {detail.eventStartsAt}
          {detail.eventEndsAt ? ` · Ends: ${detail.eventEndsAt}` : null}
        </p>
        <p>Location: {detail.locationText || "—"}</p>
        <p style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
          Your assignment: <WorkflowBadge tone={assignTone}>{detail.myParticipant.assignmentState}</WorkflowBadge>
        </p>
        <p className="cos-muted-block" style={{ marginTop: "0.5rem" }}>
          Payout control is not a bank transfer status.
        </p>
        {detail.myShareAmountMinor !== null ? (
          <p>
            Your share (if set at approval): {(detail.myShareAmountMinor / 100).toFixed(2)} {detail.currency}
          </p>
        ) : (
          <p>Your commission share appears here after HQ approves the booking with participant lines.</p>
        )}
        {detail.notes ? (
          <section className="cos-panel" style={{ marginTop: "1rem" }}>
            <h2>DJ-visible notes</h2>
            <p style={{ whiteSpace: "pre-wrap" }}>{detail.notes}</p>
          </section>
        ) : null}
        {detail.notice ? <p className="cos-callout">{detail.notice}</p> : null}
        <p className="cos-muted-block" style={{ marginBottom: 0 }}>
          Use the respond controls above when your assignment awaits a response; the server enforces booking state and
          permissions.
        </p>
      </main>
  );
}
