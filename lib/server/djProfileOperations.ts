import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { findDjPortalMembership, loadUserContext, type UserContext } from "@/lib/auth/context";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import { patchDjChapterProfileSchema, type PatchDjChapterProfileInput } from "@/lib/validation/djProfile";

export type DjChapterProfileView = {
  stageName: string | null;
  primaryCity: string | null;
  phone: string | null;
  shortBio: string | null;
  onboardingCompletedAt: string | null;
};

/** Local DB without migration `20260418100000_dj_chapter_profiles.sql` — PostgREST cannot resolve the table. */
function isDjProfilesTableMissing(error: { message?: string } | null | undefined): boolean {
  const m = error?.message ?? "";
  if (!m.includes("dj_chapter_profiles")) {
    return false;
  }
  return (
    m.includes("schema cache") ||
    m.includes("Could not find") ||
    m.includes("does not exist") ||
    m.toLowerCase().includes("relation")
  );
}

async function requireUser(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

export async function getDjChapterProfileForUser(
  userId: string,
  chapterId: string
): Promise<DjChapterProfileView | null> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("dj_chapter_profiles")
    .select("stage_name, primary_city, phone, short_bio, onboarding_completed_at")
    .eq("user_id", userId)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (error) {
    if (isDjProfilesTableMissing(error)) {
      return null;
    }
    throw new ChapterOperationError(error.message, 500, "profile_load_failed");
  }
  if (!data) {
    return null;
  }

  return {
    stageName: (data.stage_name as string | null) ?? null,
    primaryCity: (data.primary_city as string | null) ?? null,
    phone: (data.phone as string | null) ?? null,
    shortBio: (data.short_bio as string | null) ?? null,
    onboardingCompletedAt: (data.onboarding_completed_at as string | null) ?? null
  };
}

/** True after the DJ has finished onboarding for this chapter (timestamp set). */
export async function isDjProfileOnboardingComplete(
  userId: string,
  chapterId: string
): Promise<boolean> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("dj_chapter_profiles")
    .select("onboarding_completed_at")
    .eq("user_id", userId)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (error && isDjProfilesTableMissing(error)) {
    return true;
  }
  if (error) {
    throw new ChapterOperationError(error.message, 500, "profile_load_failed");
  }
  const at = data?.onboarding_completed_at;
  return at != null && String(at).length > 0;
}

export async function upsertDjChapterProfile(raw: unknown) {
  const parsed = patchDjChapterProfileSchema.parse(raw);
  const context = await requireUser();
  const m = findDjPortalMembership(context, parsed.chapterId);
  if (!m) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  return upsertDjChapterProfileWithContext(context.userId, parsed);
}

export async function upsertDjChapterProfileWithContext(
  userId: string,
  parsed: PatchDjChapterProfileInput
) {
  const supabase = getSupabaseServerClient();
  const primaryCity = parsed.primaryCity?.trim() || null;
  const phone = parsed.phone?.trim() || null;
  const shortBio = parsed.shortBio?.trim() || null;
  const stageName = parsed.stageName.trim();

  const { data: existing, error: loadErr } = await supabase
    .from("dj_chapter_profiles")
    .select("id, onboarding_completed_at")
    .eq("user_id", userId)
    .eq("chapter_id", parsed.chapterId)
    .maybeSingle();

  if (loadErr) {
    if (isDjProfilesTableMissing(loadErr)) {
      throw new ChapterOperationError(
        "DJ profile storage is not available — apply migration 20260418100000_dj_chapter_profiles.sql to your database (e.g. supabase migration up / db push).",
        503,
        "dj_profiles_migration_required"
      );
    }
    throw new ChapterOperationError(loadErr.message, 500, "profile_load_failed");
  }

  const onboarding_completed_at = existing?.onboarding_completed_at
    ? (existing.onboarding_completed_at as string)
    : new Date().toISOString();

  const payload = {
    user_id: userId,
    chapter_id: parsed.chapterId,
    stage_name: stageName,
    primary_city: primaryCity,
    phone,
    short_bio: shortBio,
    onboarding_completed_at,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabase.from("dj_chapter_profiles").upsert(payload, {
    onConflict: "user_id,chapter_id"
  });

  if (error) {
    if (isDjProfilesTableMissing(error)) {
      throw new ChapterOperationError(
        "DJ profile storage is not available — apply migration 20260418100000_dj_chapter_profiles.sql to your database (e.g. supabase migration up / db push).",
        503,
        "dj_profiles_migration_required"
      );
    }
    throw new ChapterOperationError(error.message, 400, "profile_upsert_failed");
  }

  return { ok: true as const };
}
