import { chapterHeadPerEventFeePolicySummary } from "@/lib/domain/chapterEventFeePolicy";
import { ROLE, type Role } from "@/lib/domain/roles";

type Props = {
  role: Role;
};

/** Chapter-head-only policy callout for event fees vs org retention on gross revenue. */
export function ChapterHeadEventFeePolicyCallout({ role }: Props) {
  if (role !== ROLE.CHAPTER_HEAD) {
    return null;
  }

  return (
    <section className="cos-callout" style={{ marginTop: "1rem" }} aria-labelledby="ch-event-fee-policy">
      <h2 className="cos-section-title" id="ch-event-fee-policy" style={{ marginTop: 0 }}>
        Per-event fee &amp; revenue retention
      </h2>
      <p style={{ marginBottom: 0 }}>{chapterHeadPerEventFeePolicySummary()}</p>
    </section>
  );
}
