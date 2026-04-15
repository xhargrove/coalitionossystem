import { CHAPTER_STATUS, type ChapterStatus } from "@/lib/domain/status";
import type { Role } from "@/lib/domain/roles";
import { ROLE } from "@/lib/domain/roles";

const allowedTransitions: Record<ChapterStatus, ReadonlySet<ChapterStatus>> = {
  [CHAPTER_STATUS.ACTIVE]: new Set([
    CHAPTER_STATUS.RESTRICTED,
    CHAPTER_STATUS.SUSPENDED,
    CHAPTER_STATUS.ARCHIVED
  ]),
  [CHAPTER_STATUS.RESTRICTED]: new Set([
    CHAPTER_STATUS.ACTIVE,
    CHAPTER_STATUS.SUSPENDED,
    CHAPTER_STATUS.ARCHIVED
  ]),
  [CHAPTER_STATUS.SUSPENDED]: new Set([
    CHAPTER_STATUS.RESTRICTED,
    CHAPTER_STATUS.ARCHIVED
  ]),
  [CHAPTER_STATUS.ARCHIVED]: new Set([])
};

/**
 * Canonical operational semantics for chapter lifecycle (single source of truth).
 * Used by server logic, DB helpers, and UI messaging — not a separate policy engine.
 */
export type ChapterOperationalSemantics = {
  status: ChapterStatus;
  /** Who can see chapter + roster rows (subject to RLS and membership). */
  visibility: "standard" | "read_only_snapshot";
  /** HQ roles with chapter.manage may edit profile/location/notes/admin_flags when true. */
  hqCanEditMetadata: boolean;
  /** Chapter-scoped users may open the local operations page (read). */
  chapterOpsPageViewable: boolean;
  /** Chapter Head may mutate roster roles (subject to role bounds elsewhere). */
  rosterMutationsChapterHead: boolean;
  /** HQ (chapter.roster.manage + HQ role) may mutate roster when true. */
  rosterMutationsHq: boolean;
  /** HQ with chapter.assign_head may set head when true. */
  headAssignmentHq: boolean;
  /** How downstream operational systems should treat the chapter. */
  futureOperationalPosture: "open" | "limited" | "blocked" | "closed";
};

export function getChapterOperationalSemantics(
  status: ChapterStatus
): ChapterOperationalSemantics {
  switch (status) {
    case CHAPTER_STATUS.ACTIVE:
      return {
        status,
        visibility: "standard",
        hqCanEditMetadata: true,
        chapterOpsPageViewable: true,
        rosterMutationsChapterHead: true,
        rosterMutationsHq: true,
        headAssignmentHq: true,
        futureOperationalPosture: "open"
      };
    case CHAPTER_STATUS.RESTRICTED:
      return {
        status,
        visibility: "standard",
        hqCanEditMetadata: true,
        chapterOpsPageViewable: true,
        rosterMutationsChapterHead: false,
        rosterMutationsHq: true,
        headAssignmentHq: true,
        futureOperationalPosture: "limited"
      };
    case CHAPTER_STATUS.SUSPENDED:
      return {
        status,
        visibility: "standard",
        hqCanEditMetadata: true,
        chapterOpsPageViewable: true,
        rosterMutationsChapterHead: false,
        rosterMutationsHq: true,
        headAssignmentHq: false,
        futureOperationalPosture: "blocked"
      };
    case CHAPTER_STATUS.ARCHIVED:
      return {
        status,
        visibility: "read_only_snapshot",
        hqCanEditMetadata: false,
        chapterOpsPageViewable: true,
        rosterMutationsChapterHead: false,
        rosterMutationsHq: false,
        headAssignmentHq: false,
        futureOperationalPosture: "closed"
      };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

export function canTransitionChapterStatus(
  currentStatus: ChapterStatus,
  nextStatus: ChapterStatus
): boolean {
  if (currentStatus === nextStatus) {
    return true;
  }

  return allowedTransitions[currentStatus].has(nextStatus);
}

export function chapterStatusAccessMessage(status: ChapterStatus): string | null {
  const semantics = getChapterOperationalSemantics(status);
  if (semantics.status === CHAPTER_STATUS.ACTIVE) {
    return null;
  }

  if (semantics.status === CHAPTER_STATUS.RESTRICTED) {
    return "Chapter is restricted. HQ retains full controls; local self-serve roster changes are disabled.";
  }

  if (semantics.status === CHAPTER_STATUS.SUSPENDED) {
    return "Chapter is suspended. Operational changes are HQ-only until reactivated.";
  }

  if (semantics.status === CHAPTER_STATUS.ARCHIVED) {
    return "Chapter is archived. Data is read-only; mutations and head assignment are disabled.";
  }

  return null;
}

/** DB-aligned: chapter head roster updates only when chapter is active. */
export function chapterAllowsChapterHeadRosterUpdates(status: ChapterStatus): boolean {
  return status === CHAPTER_STATUS.ACTIVE;
}

export function canActorMutateRoster(
  status: ChapterStatus,
  actorIsHq: boolean,
  actorRole: Role
): { ok: true } | { ok: false; reason: string } {
  const semantics = getChapterOperationalSemantics(status);

  if (!semantics.rosterMutationsHq && !semantics.rosterMutationsChapterHead) {
    return { ok: false, reason: "Roster mutations are disabled for this chapter status." };
  }

  if (actorIsHq) {
    return semantics.rosterMutationsHq
      ? { ok: true }
      : { ok: false, reason: "HQ cannot mutate roster in this chapter state." };
  }

  if (actorRole !== ROLE.CHAPTER_HEAD) {
    return { ok: false, reason: "Only Chapter Head or HQ can mutate the local roster." };
  }

  if (!semantics.rosterMutationsChapterHead) {
    return {
      ok: false,
      reason:
        "Local roster changes are disabled while the chapter is restricted, suspended, or archived."
    };
  }

  if (!chapterAllowsChapterHeadRosterUpdates(status)) {
    return { ok: false, reason: "Chapter Head roster updates require an active chapter." };
  }

  return { ok: true };
}

export function canAssignChapterHead(status: ChapterStatus): boolean {
  return getChapterOperationalSemantics(status).headAssignmentHq;
}

export function canHqEditChapterMetadata(status: ChapterStatus): boolean {
  return getChapterOperationalSemantics(status).hqCanEditMetadata;
}
