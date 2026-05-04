import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import {
  findChapterViewMembership,
  findPermissionMembership,
  loadUserContext,
  type UserContext
} from "@/lib/auth/context";
import {
  canAssignChapterHead,
  canHqEditChapterMetadata,
  canTransitionChapterStatus,
  getChapterOperationalSemantics
} from "@/lib/domain/chapterLifecycle";
import type { Role } from "@/lib/domain/roles";
import { ROLE } from "@/lib/domain/roles";
import { applyChapterRosterPiiPolicy, canViewChapterRosterPii } from "@/lib/domain/rosterVisibility";
import { CHAPTER_STATUS, type ChapterStatus } from "@/lib/domain/status";
import { enrichRosterWithSignInEmail } from "@/lib/server/authUserLookup";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import { updateMembershipRole } from "@/lib/server/membershipOperations";
import {
  chapterCreateSchema,
  chapterHeadAssignmentSchema,
  chapterRosterRoleUpdateSchema,
  chapterStatusUpdateSchema,
  chapterUpdateSchema
} from "@/lib/validation/chapter";

type ChapterCreateInput = {
  networkId: string;
  name: string;
  slug: string;
  profileSummary?: string;
  city?: string;
  region?: string;
  notes?: string;
  adminFlags?: Record<string, boolean>;
};

type ChapterUpdateInput = {
  name?: string;
  profileSummary?: string;
  city?: string;
  region?: string;
  notes?: string;
  adminFlags?: Record<string, boolean>;
};

function requireContext(): Promise<UserContext> {
  return loadUserContext().then((context) => {
    if (!context) {
      throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
    }
    return context;
  });
}

/**
 * Networks the caller may attach new chapters to (RLS on `networks` + `chapter.create`).
 * Used by HQ create UI — no hardcoded seed UUIDs in product code.
 */
export async function listNetworksForChapterCreate(): Promise<{ id: string; name: string }[]> {
  const context = await requireContext();
  if (!findPermissionMembership(context, "chapter.create")) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase.from("networks").select("id, name").order("name", { ascending: true });
  if (error) {
    throw new ChapterOperationError(`Failed to list networks: ${error.message}`, 500, "networks_list_failed");
  }
  return (data ?? []).map((row) => ({ id: row.id as string, name: row.name as string }));
}

export async function listChaptersForHq() {
  const context = await requireContext();
  const allowed = findPermissionMembership(context, "chapter.manage");
  if (!allowed) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data, error } = await supabase
    .from("chapters")
    .select("id, name, slug, status, city, region, profile_summary, head_membership_id");

  if (error) {
    throw new ChapterOperationError(
      `Failed to list chapters: ${error.message}`,
      500,
      "list_failed"
    );
  }

  return data ?? [];
}

export async function createChapter(input: ChapterCreateInput) {
  const parsed = chapterCreateSchema.parse(input);
  const context = await requireContext();
  const allowed = findPermissionMembership(context, "chapter.create");
  if (!allowed) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data, error } = await supabase
    .from("chapters")
    .insert({
      network_id: parsed.networkId,
      name: parsed.name,
      slug: parsed.slug,
      profile_summary: parsed.profileSummary ?? null,
      city: parsed.city ?? null,
      region: parsed.region ?? null,
      notes: parsed.notes ?? null,
      admin_flags: parsed.adminFlags ?? {}
    })
    .select("id, slug")
    .single();

  if (error) {
    const code = "code" in error ? String((error as { code?: string }).code ?? "") : "";
    let message = `Failed to create chapter: ${error.message}`;
    if (code === "23505") {
      message =
        "A chapter with this slug already exists, or this network already has a chapter with that name. Use a different slug or chapter name.";
    }
    throw new ChapterOperationError(message, 400, "create_failed");
  }

  return data;
}

export async function updateChapterProfile(chapterId: string, input: ChapterUpdateInput) {
  const parsed = chapterUpdateSchema.parse(input);
  const context = await requireContext();
  const allowed = findPermissionMembership(context, "chapter.manage");
  if (!allowed) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data: chapterRow, error: loadError } = await supabase
    .from("chapters")
    .select("status")
    .eq("id", chapterId)
    .single();

  if (loadError || !chapterRow) {
    throw new ChapterOperationError("Chapter not found", 404, "not_found");
  }

  const status = chapterRow.status as ChapterStatus;
  if (!canHqEditChapterMetadata(status)) {
    throw new ChapterOperationError(
      "Chapter metadata is read-only while archived.",
      409,
      "chapter_read_only"
    );
  }

  const updatePayload: Record<string, unknown> = {};
  if (parsed.name !== undefined) updatePayload.name = parsed.name;
  if (parsed.profileSummary !== undefined) {
    updatePayload.profile_summary = parsed.profileSummary;
  }
  if (parsed.city !== undefined) updatePayload.city = parsed.city;
  if (parsed.region !== undefined) updatePayload.region = parsed.region;
  if (parsed.notes !== undefined) updatePayload.notes = parsed.notes;
  if (parsed.adminFlags !== undefined) updatePayload.admin_flags = parsed.adminFlags;

  const { error } = await supabase
    .from("chapters")
    .update(updatePayload)
    .eq("id", chapterId);

  if (error) {
    throw new ChapterOperationError(
      `Failed to update chapter: ${error.message}`,
      400,
      "update_failed"
    );
  }
}

export async function updateChapterStatus(chapterId: string, nextStatus: ChapterStatus) {
  const parsed = chapterStatusUpdateSchema.parse({ status: nextStatus });
  const context = await requireContext();
  const allowed = findPermissionMembership(context, "chapter.status.manage");
  if (!allowed) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data: chapter, error: chapterError } = await supabase
    .from("chapters")
    .select("id, status")
    .eq("id", chapterId)
    .single();

  if (chapterError || !chapter) {
    throw new ChapterOperationError("Chapter not found", 404, "not_found");
  }

  if (!canTransitionChapterStatus(chapter.status as ChapterStatus, parsed.status)) {
    throw new ChapterOperationError(
      `Invalid chapter status transition from ${chapter.status} to ${parsed.status}`,
      409,
      "invalid_transition"
    );
  }

  const { error } = await supabase
    .from("chapters")
    .update({ status: parsed.status })
    .eq("id", chapterId);

  if (error) {
    throw new ChapterOperationError(
      `Failed to update chapter status: ${error.message}`,
      400,
      "status_failed"
    );
  }
}

export async function assignChapterHead(chapterId: string, membershipId: string) {
  const parsed = chapterHeadAssignmentSchema.parse({ membershipId });
  const context = await requireContext();
  const allowed = findPermissionMembership(context, "chapter.assign_head");
  if (!allowed) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data: chapterRow, error: chapterErr } = await supabase
    .from("chapters")
    .select("status")
    .eq("id", chapterId)
    .single();

  if (chapterErr || !chapterRow) {
    throw new ChapterOperationError("Chapter not found", 404, "not_found");
  }

  const chapterStatus = chapterRow.status as ChapterStatus;
  if (!canAssignChapterHead(chapterStatus)) {
    throw new ChapterOperationError(
      "Head assignment is not allowed in this chapter state.",
      409,
      "head_not_allowed"
    );
  }

  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("id, chapter_id, role, status")
    .eq("id", parsed.membershipId)
    .single();

  if (membershipError || !membership) {
    throw new ChapterOperationError(
      "Membership not found for chapter head assignment",
      400,
      "membership_not_found"
    );
  }

  if (membership.chapter_id !== chapterId) {
    throw new ChapterOperationError(
      "Chapter head assignment must reference a membership in the same chapter",
      400,
      "wrong_chapter"
    );
  }

  if (membership.role !== ROLE.CHAPTER_HEAD || membership.status !== "active") {
    throw new ChapterOperationError(
      "Assigned chapter head must be an active chapter_head membership",
      400,
      "invalid_head_membership"
    );
  }

  const { error } = await supabase
    .from("chapters")
    .update({ head_membership_id: parsed.membershipId })
    .eq("id", chapterId);

  if (error) {
    throw new ChapterOperationError(
      `Failed to assign chapter head: ${error.message}`,
      400,
      "head_failed"
    );
  }
}

export async function getLocalChapterOperationsView() {
  const context = await requireContext();
  const membership = findChapterViewMembership(context);
  if (!membership) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const rosterView = findPermissionMembership(context, "chapter.roster.view");
  if (!rosterView) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }
  const supabase = getSupabaseServerClient();

  const { data: chapter, error: chapterError } = await supabase
    .from("chapters")
    .select("id, name, slug, status, city, region, profile_summary, notes, admin_flags")
    .eq("id", membership.chapterId)
    .single();

  if (chapterError || !chapter) {
    throw new ChapterOperationError("Unable to load chapter details", 500, "load_failed");
  }

  const { data: roster, error: rosterError } = await supabase
    .from("memberships")
    .select("id, user_id, role, status, contact_email, display_name, created_at")
    .eq("chapter_id", membership.chapterId);

  if (rosterError) {
    throw new ChapterOperationError(
      `Unable to load chapter roster: ${rosterError.message}`,
      500,
      "roster_failed"
    );
  }

  const canViewRosterPii = canViewChapterRosterPii(context, membership);
  const raw = roster ?? [];
  const enriched = canViewRosterPii ? await enrichRosterWithSignInEmail(raw) : raw;
  const rosterRows = applyChapterRosterPiiPolicy(enriched, canViewRosterPii);

  return {
    actorMembership: membership,
    chapter,
    roster: rosterRows,
    canViewRosterPii,
    semantics: getChapterOperationalSemantics(chapter.status as ChapterStatus)
  };
}

export async function updateLocalRosterRole(membershipId: string, role: Role) {
  chapterRosterRoleUpdateSchema.parse({ role });
  await updateMembershipRole(membershipId, role);
}
