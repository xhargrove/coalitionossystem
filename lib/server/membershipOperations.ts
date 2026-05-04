import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { getSupabaseServiceClient } from "@/lib/auth/supabaseService";
import {
  findChapterViewMembership,
  findPermissionMembership,
  loadUserContext,
  type UserContext
} from "@/lib/auth/context";
import { canActorMutateRoster } from "@/lib/domain/chapterLifecycle";
import { canChapterHeadManageRole } from "@/lib/domain/chapterRoster";
import { canActorAssignMembershipRole } from "@/lib/domain/membershipAssignment";
import { canTransitionMembershipStatus } from "@/lib/domain/membershipLifecycle";
import { applyChapterRosterPiiPolicy, canViewChapterRosterPii } from "@/lib/domain/rosterVisibility";
import { isHqRole } from "@/lib/domain/permissions";
import type { Role } from "@/lib/domain/roles";
import { ROLE } from "@/lib/domain/roles";
import {
  CHAPTER_STATUS,
  type ChapterStatus,
  MEMBERSHIP_STATUS,
  type MembershipStatus
} from "@/lib/domain/status";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import { requireSameChapter } from "@/lib/server/chapterGuards";
import {
  inviteMemberSchema,
  membershipProfileUpdateSchema,
  membershipStatusUpdateBodySchema,
  provisionMemberSchema
} from "@/lib/validation/membership";
import { enrichRosterWithSignInEmail } from "@/lib/server/authUserLookup";
import { chapterRosterRoleUpdateSchema } from "@/lib/validation/chapter";

async function requireContext(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

function actorMayManageTargetChapter(
  context: UserContext,
  chapterId: string,
  requireMembershipManage: boolean
): { actorIsHq: boolean; chapterActor: ReturnType<typeof findChapterViewMembership> } {
  const actorIsHq = context.memberships.some((m) => isHqRole(m.role));
  if (actorIsHq) {
    return { actorIsHq: true, chapterActor: findChapterViewMembership(context) };
  }
  const chapterActor = findChapterViewMembership(context, chapterId);
  if (!chapterActor || chapterActor.chapterId !== chapterId) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  if (requireMembershipManage && !findPermissionMembership(context, "membership.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  return { actorIsHq: false, chapterActor };
}

export async function listMembershipsHqDirectory() {
  const context = await requireContext();
  if (!findPermissionMembership(context, "people.hq.directory")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("memberships")
    .select(
      `id, user_id, chapter_id, role, status, contact_email, display_name, internal_notes,
       created_at, assigned_by, last_status_changed_at,
       chapter:chapters(name, slug, status)`
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw new ChapterOperationError(
      `Failed to list memberships: ${error.message}`,
      500,
      "list_failed"
    );
  }
  return await enrichRosterWithSignInEmail(data ?? []);
}

export async function listMembershipsForChapterRoster() {
  const context = await requireContext();
  const chapterActor = findChapterViewMembership(context);
  if (!chapterActor || !findPermissionMembership(context, "chapter.roster.view")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("memberships")
    .select(
      `id, user_id, role, status, contact_email, display_name, internal_notes, created_at, assigned_by`
    )
    .eq("chapter_id", chapterActor.chapterId)
    .order("role", { ascending: true });

  if (error) {
    throw new ChapterOperationError(
      `Failed to load roster: ${error.message}`,
      500,
      "roster_failed"
    );
  }
  const canViewRosterPii = canViewChapterRosterPii(context, chapterActor);
  const raw = data ?? [];
  const enriched = canViewRosterPii ? await enrichRosterWithSignInEmail(raw) : raw;
  const memberships = applyChapterRosterPiiPolicy(enriched, canViewRosterPii);
  return { chapterId: chapterActor.chapterId, memberships, canViewRosterPii };
}

export async function inviteMember(raw: unknown) {
  const parsed = inviteMemberSchema.parse(raw);
  const context = await requireContext();
  if (!findPermissionMembership(context, "people.invite")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const actorIsHq = context.memberships.some((m) => isHqRole(m.role));
  const supabasePeek = getSupabaseServerClient();
  const { data: chapterRow } = await supabasePeek
    .from("chapters")
    .select("status")
    .eq("id", parsed.chapterId)
    .single();

  if (
    chapterRow?.status === CHAPTER_STATUS.SUSPENDED ||
    chapterRow?.status === CHAPTER_STATUS.ARCHIVED
  ) {
    throw new ChapterOperationError(
      "Cannot invite members while the chapter is suspended or archived.",
      409,
      "chapter_blocked"
    );
  }

  if (!actorIsHq) {
    const m = findChapterViewMembership(context, parsed.chapterId);
    if (!m || m.chapterId !== parsed.chapterId) {
      throw new ChapterOperationError("Forbidden", 403, "wrong_chapter");
    }
  }

  const chapterActor = findChapterViewMembership(context, parsed.chapterId);
  const assign = canActorAssignMembershipRole({
    actorIsHq,
    actorRole: actorIsHq ? ROLE.SUPER_ADMIN : chapterActor?.role ?? ROLE.VIEWER,
    targetRole: parsed.role
  });
  if (!assign.ok) {
    throw new ChapterOperationError(assign.reason, 400, "invalid_role");
  }

  if (!actorIsHq && !chapterActor) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  let service;
  try {
    service = getSupabaseServiceClient();
  } catch {
    throw new ChapterOperationError(
      "Invite requires service role configuration.",
      503,
      "no_service_role"
    );
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
  const redirectTo = `${site}/`;

  let userId: string;
  const { data: invited, error: inviteErr } = await service.auth.admin.inviteUserByEmail(
    parsed.email,
    { redirectTo }
  );

  if (inviteErr) {
    const { data: list, error: listErr } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listErr) {
      throw new ChapterOperationError(inviteErr.message, 400, "invite_failed");
    }
    const existing = list.users.find((u) => u.email?.toLowerCase() === parsed.email.toLowerCase());
    if (!existing) {
      throw new ChapterOperationError(inviteErr.message, 400, "invite_failed");
    }
    userId = existing.id;
  } else {
    const uid = invited?.user?.id;
    if (!uid) {
      throw new ChapterOperationError("Invite did not return a user id.", 500, "invite_incomplete");
    }
    userId = uid;
  }

  const supabase = getSupabaseServerClient();
  const { data: row, error: insErr } = await supabase
    .from("memberships")
    .insert({
      user_id: userId,
      chapter_id: parsed.chapterId,
      role: parsed.role,
      status: MEMBERSHIP_STATUS.INVITED,
      contact_email: parsed.email,
      assigned_by: context.userId
    })
    .select("id")
    .single();

  if (insErr) {
    throw new ChapterOperationError(insErr.message, 400, "membership_insert_failed");
  }

  return { membershipId: row.id, userId };
}

export async function provisionMember(raw: unknown) {
  const parsed = provisionMemberSchema.parse(raw);
  const context = await requireContext();
  if (!findPermissionMembership(context, "people.invite")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  if (!context.memberships.some((m) => isHqRole(m.role))) {
    throw new ChapterOperationError("Provisioning requires an HQ role.", 403, "hq_only");
  }

  const supabasePeek = getSupabaseServerClient();
  const { data: chapterRow } = await supabasePeek
    .from("chapters")
    .select("status")
    .eq("id", parsed.chapterId)
    .single();

  if (
    chapterRow?.status === CHAPTER_STATUS.SUSPENDED ||
    chapterRow?.status === CHAPTER_STATUS.ARCHIVED
  ) {
    throw new ChapterOperationError(
      "Cannot provision members while the chapter is suspended or archived.",
      409,
      "chapter_blocked"
    );
  }

  const assign = canActorAssignMembershipRole({
    actorIsHq: true,
    actorRole: ROLE.SUPER_ADMIN,
    targetRole: parsed.role
  });
  if (!assign.ok) {
    throw new ChapterOperationError(assign.reason, 400, "invalid_role");
  }

  let service;
  try {
    service = getSupabaseServiceClient();
  } catch {
    throw new ChapterOperationError(
      "Provisioning requires service role configuration.",
      503,
      "no_service_role"
    );
  }

  const { data: created, error: createErr } = await service.auth.admin.createUser({
    email: parsed.email,
    password: parsed.password,
    email_confirm: true
  });

  if (createErr) {
    throw new ChapterOperationError(createErr.message, 400, "provision_failed");
  }

  const status =
    parsed.activateImmediately === true ? MEMBERSHIP_STATUS.ACTIVE : MEMBERSHIP_STATUS.INVITED;

  const supabase = getSupabaseServerClient();
  const { data: row, error: insErr } = await supabase
    .from("memberships")
    .insert({
      user_id: created.user.id,
      chapter_id: parsed.chapterId,
      role: parsed.role,
      status,
      contact_email: parsed.email,
      assigned_by: context.userId
    })
    .select("id")
    .single();

  if (insErr) {
    throw new ChapterOperationError(insErr.message, 400, "membership_insert_failed");
  }

  return { membershipId: row.id, userId: created.user.id };
}

export async function updateMembershipRole(membershipId: string, role: Role) {
  const parsed = chapterRosterRoleUpdateSchema.parse({ role });
  const context = await requireContext();
  if (!findPermissionMembership(context, "chapter.roster.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const actorIsHq = context.memberships.some((entry) => isHqRole(entry.role));

  const { data: target, error: targetError } = await supabase
    .from("memberships")
    .select("id, chapter_id, role, status")
    .eq("id", membershipId)
    .single();

  if (targetError || !target) {
    throw new ChapterOperationError("Target membership not found", 404, "not_found");
  }

  const actorMembership = findChapterViewMembership(context, target.chapter_id);
  if (!actorIsHq) {
    if (!actorMembership || actorMembership.chapterId !== target.chapter_id) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
  }

  const { data: chapter, error: chapterError } = await supabase
    .from("chapters")
    .select("status")
    .eq("id", target.chapter_id)
    .single();

  if (chapterError || !chapter) {
    throw new ChapterOperationError("Unable to load chapter", 500, "load_failed");
  }

  const chapterStatus = chapter.status as ChapterStatus;
  const gate = canActorMutateRoster(
    chapterStatus,
    actorIsHq,
    actorMembership?.role ?? ROLE.SUPER_ADMIN
  );
  if (!gate.ok) {
    throw new ChapterOperationError(gate.reason, 409, "roster_blocked");
  }

  const assign = canActorAssignMembershipRole({
    actorIsHq,
    actorRole: actorIsHq ? ROLE.SUPER_ADMIN : actorMembership!.role,
    targetRole: parsed.role
  });
  if (!assign.ok) {
    throw new ChapterOperationError(assign.reason, 403, "invalid_role");
  }

  if (target.status !== MEMBERSHIP_STATUS.ACTIVE) {
    throw new ChapterOperationError(
      "Cannot change role for a non-active membership",
      409,
      "target_inactive"
    );
  }

  if (!actorIsHq) {
    if (
      actorMembership!.role !== ROLE.CHAPTER_HEAD &&
      actorMembership!.role !== ROLE.CHAPTER_MANAGER
    ) {
      throw new ChapterOperationError(
        "Only Chapter Head or Chapter Manager can manage local roster",
        403,
        "forbidden"
      );
    }

    if (!canChapterHeadManageRole(target.role as Role)) {
      throw new ChapterOperationError(
        "Chapter Head cannot modify this roster role",
        403,
        "role_not_manageable"
      );
    }

    if (!canChapterHeadManageRole(parsed.role)) {
      throw new ChapterOperationError("Chapter Head cannot assign this role", 403, "escalation");
    }
  }

  const { error } = await supabase
    .from("memberships")
    .update({ role: parsed.role })
    .eq("id", membershipId);

  if (error) {
    throw new ChapterOperationError(
      `Failed to update roster role: ${error.message}`,
      400,
      "update_failed"
    );
  }
}

export async function updateMembershipStatus(membershipId: string, raw: unknown) {
  const { status: next } = membershipStatusUpdateBodySchema.parse(raw);
  const context = await requireContext();
  if (!findPermissionMembership(context, "membership.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const supabase = getSupabaseServerClient();
  const { data: row, error: loadErr } = await supabase
    .from("memberships")
    .select("id, chapter_id, role, status, user_id")
    .eq("id", membershipId)
    .single();

  if (loadErr || !row) {
    throw new ChapterOperationError("Membership not found", 404, "not_found");
  }

  const actorIsHq = context.memberships.some((m) => isHqRole(m.role));
  if (!actorIsHq) {
    const ch = findChapterViewMembership(context, row.chapter_id);
    if (!ch || ch.chapterId !== row.chapter_id) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
  }

  const from = row.status as MembershipStatus;
  if (!canTransitionMembershipStatus(from, next)) {
    throw new ChapterOperationError("Invalid membership status transition.", 409, "invalid_transition");
  }

  const actorHasInvite = !!findPermissionMembership(context, "people.invite");

  if (
    (next === MEMBERSHIP_STATUS.SUSPENDED || (from === MEMBERSHIP_STATUS.ACTIVE && next === MEMBERSHIP_STATUS.ARCHIVED)) &&
    !actorIsHq
  ) {
    throw new ChapterOperationError(
      "Suspending or deactivating members requires HQ.",
      403,
      "hq_only"
    );
  }

  if (from === MEMBERSHIP_STATUS.INVITED && next === MEMBERSHIP_STATUS.ACTIVE) {
    if (!actorIsHq && !(findChapterViewMembership(context, row.chapter_id) && actorHasInvite)) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
  }

  if (from === MEMBERSHIP_STATUS.INVITED && next === MEMBERSHIP_STATUS.ARCHIVED) {
    if (!actorIsHq && !findChapterViewMembership(context, row.chapter_id)) {
      throw new ChapterOperationError("Forbidden", 403, "forbidden");
    }
  }

  if (from === MEMBERSHIP_STATUS.SUSPENDED && next === MEMBERSHIP_STATUS.ACTIVE && !actorIsHq) {
    throw new ChapterOperationError("Reactivation requires HQ.", 403, "hq_only");
  }

  const { error } = await supabase
    .from("memberships")
    .update({
      status: next,
      last_status_changed_at: new Date().toISOString(),
      last_status_changed_by: context.userId
    })
    .eq("id", membershipId);

  if (error) {
    throw new ChapterOperationError(error.message, 400, "status_update_failed");
  }
}

export async function updateMembershipProfile(membershipId: string, raw: unknown) {
  const parsed = membershipProfileUpdateSchema.parse(raw);
  const context = await requireContext();
  if (!findPermissionMembership(context, "membership.manage")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const supabase = getSupabaseServerClient();
  const { data: row, error: loadErr } = await supabase
    .from("memberships")
    .select("id, chapter_id")
    .eq("id", membershipId)
    .single();

  if (loadErr || !row) {
    throw new ChapterOperationError("Membership not found", 404, "not_found");
  }

  const actorIsHq = context.memberships.some((m) => isHqRole(m.role));
  if (!actorIsHq) {
    actorMayManageTargetChapter(context, row.chapter_id, true);
  }

  const payload: Record<string, unknown> = {};
  if (parsed.displayName !== undefined) payload.display_name = parsed.displayName;
  if (parsed.internalNotes !== undefined) payload.internal_notes = parsed.internalNotes;

  const { error } = await supabase.from("memberships").update(payload).eq("id", membershipId);

  if (error) {
    throw new ChapterOperationError(error.message, 400, "profile_update_failed");
  }
}
