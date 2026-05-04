import { getSupabaseServerClient } from "@/lib/auth/supabaseServer";
import { findDjPortalMembership, loadUserContext, type UserContext } from "@/lib/auth/context";
import type { DjSimActivityPreset } from "@/lib/domain/djSimulatedFinancialActivity";
import { findDjSimPresetById } from "@/lib/domain/djSimulatedFinancialActivity";
import { ChapterOperationError } from "@/lib/server/chapterErrors";
import { createDjSimulatedActivitySchema } from "@/lib/validation/djSimulatedActivity";

async function requireUser(): Promise<UserContext> {
  const context = await loadUserContext();
  if (!context) {
    throw new ChapterOperationError("Unauthorized", 401, "unauthorized");
  }
  return context;
}

export type DjSimActivityRow = {
  id: string;
  activityType: string;
  presetId: string;
  eventOrCampaignLabel: string;
  artistOrDetail: string | null;
  grossAmountMinor: number;
  djCommissionMinor: number;
  notes: string | null;
  createdAt: string;
};

export async function listDjSimulatedActivity(chapterId: string, userId: string) {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("dj_simulated_financial_activity")
    .select(
      "id, activity_type, preset_id, event_or_campaign_label, artist_or_detail, gross_amount_minor, dj_commission_minor, notes, created_at"
    )
    .eq("chapter_id", chapterId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    if (error.message.includes("dj_simulated_financial_activity") && error.message.includes("schema cache")) {
      return [] as DjSimActivityRow[];
    }
    throw new ChapterOperationError(error.message, 500, "activity_list_failed");
  }

  return (data ?? []).map((r) => ({
    id: r.id as string,
    activityType: r.activity_type as string,
    presetId: r.preset_id as string,
    eventOrCampaignLabel: r.event_or_campaign_label as string,
    artistOrDetail: (r.artist_or_detail as string | null) ?? null,
    grossAmountMinor: Number(r.gross_amount_minor),
    djCommissionMinor: Number(r.dj_commission_minor),
    notes: (r.notes as string | null) ?? null,
    createdAt: String(r.created_at)
  }));
}

export async function createDjSimulatedActivity(raw: unknown) {
  const parsed = createDjSimulatedActivitySchema.parse(raw);
  const context = await requireUser();
  const m = findDjPortalMembership(context, parsed.chapterId);
  if (!m) {
    throw new ChapterOperationError("Forbidden", 403, "forbidden");
  }

  const preset = findDjSimPresetById(parsed.presetId);
  if (!preset) {
    throw new ChapterOperationError("Unknown activity preset", 400, "invalid_preset");
  }

  let artistOrDetail: string | null = null;
  if (preset.activityType === "artist_booking") {
    const name = parsed.artistBooked?.trim() ?? "";
    if (!name) {
      throw new ChapterOperationError(
        "Enter which artist was booked for this performance.",
        400,
        "artist_required"
      );
    }
    artistOrDetail = name;
  }

  return insertDjSimulatedActivityRow(
    context.userId,
    parsed.chapterId,
    preset,
    artistOrDetail,
    parsed.notes?.trim() ?? null
  );
}

async function insertDjSimulatedActivityRow(
  userId: string,
  chapterId: string,
  preset: DjSimActivityPreset,
  artistOrDetail: string | null,
  notes: string | null
) {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("dj_simulated_financial_activity")
    .insert({
      chapter_id: chapterId,
      user_id: userId,
      activity_type: preset.activityType,
      preset_id: preset.id,
      event_or_campaign_label: preset.eventLabel,
      artist_or_detail: artistOrDetail,
      gross_amount_minor: preset.grossMinor,
      dj_commission_minor: preset.djCommissionMinor,
      notes: notes || null
    })
    .select("id")
    .single();

  if (error) {
    if (error.message.includes("dj_simulated_financial_activity") && error.message.includes("schema cache")) {
      throw new ChapterOperationError(
        "Simulated activity storage is not available — apply migration 20260418120000_dj_simulated_financial_activity.sql.",
        503,
        "migration_required"
      );
    }
    throw new ChapterOperationError(error.message, 400, "activity_insert_failed");
  }

  return { id: data?.id as string };
}
