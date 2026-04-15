import { describe, expect, it } from "vitest";
import {
  canActorMutateRoster,
  canAssignChapterHead,
  canHqEditChapterMetadata,
  canTransitionChapterStatus,
  getChapterOperationalSemantics
} from "@/lib/domain/chapterLifecycle";
import { ROLE } from "@/lib/domain/roles";
import { CHAPTER_STATUS } from "@/lib/domain/status";

describe("chapter lifecycle transitions", () => {
  it("allows active -> restricted", () => {
    expect(canTransitionChapterStatus(CHAPTER_STATUS.ACTIVE, CHAPTER_STATUS.RESTRICTED)).toBe(true);
  });

  it("forbids archived -> active", () => {
    expect(canTransitionChapterStatus(CHAPTER_STATUS.ARCHIVED, CHAPTER_STATUS.ACTIVE)).toBe(false);
  });

  it("allows suspended -> restricted", () => {
    expect(canTransitionChapterStatus(CHAPTER_STATUS.SUSPENDED, CHAPTER_STATUS.RESTRICTED)).toBe(true);
  });
});

describe("chapter operational semantics", () => {
  it("archived is closed and read-only for metadata", () => {
    const s = getChapterOperationalSemantics(CHAPTER_STATUS.ARCHIVED);
    expect(s.hqCanEditMetadata).toBe(false);
    expect(s.rosterMutationsHq).toBe(false);
    expect(s.futureOperationalPosture).toBe("closed");
  });

  it("restricted limits chapter head roster but not HQ", () => {
    const s = getChapterOperationalSemantics(CHAPTER_STATUS.RESTRICTED);
    expect(s.rosterMutationsChapterHead).toBe(false);
    expect(s.rosterMutationsHq).toBe(true);
    expect(s.futureOperationalPosture).toBe("limited");
  });

  it("suspended blocks head assignment", () => {
    expect(canAssignChapterHead(CHAPTER_STATUS.SUSPENDED)).toBe(false);
  });

  it("archived blocks HQ metadata edit", () => {
    expect(canHqEditChapterMetadata(CHAPTER_STATUS.ARCHIVED)).toBe(false);
  });
});

describe("canActorMutateRoster", () => {
  it("blocks chapter head when restricted", () => {
    const r = canActorMutateRoster(CHAPTER_STATUS.RESTRICTED, false, ROLE.CHAPTER_HEAD);
    expect(r.ok).toBe(false);
  });

  it("allows HQ when restricted", () => {
    const r = canActorMutateRoster(CHAPTER_STATUS.RESTRICTED, true, ROLE.HQ_ADMIN);
    expect(r.ok).toBe(true);
  });

  it("blocks chapter head when suspended", () => {
    const r = canActorMutateRoster(CHAPTER_STATUS.SUSPENDED, false, ROLE.CHAPTER_HEAD);
    expect(r.ok).toBe(false);
  });

  it("allows HQ roster mutation when suspended", () => {
    const r = canActorMutateRoster(CHAPTER_STATUS.SUSPENDED, true, ROLE.SUPER_ADMIN);
    expect(r.ok).toBe(true);
  });

  it("blocks everyone roster mutation when archived", () => {
    expect(canActorMutateRoster(CHAPTER_STATUS.ARCHIVED, true, ROLE.SUPER_ADMIN).ok).toBe(false);
    expect(canActorMutateRoster(CHAPTER_STATUS.ARCHIVED, false, ROLE.CHAPTER_HEAD).ok).toBe(false);
  });
});
