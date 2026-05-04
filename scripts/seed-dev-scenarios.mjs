/**
 * Deterministic dev seed: networks, chapters (all status variants), auth users, memberships.
 * Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (service role — never ship to clients).
 *
 * Safe to re-run: upserts by deterministic IDs / conflict keys.
 *
 * Usage: node --env-file=.env scripts/seed-dev-scenarios.mjs
 *
 * **“Real” display names (optional, same fixed UUIDs):** set in `.env` before running:
 *   SEED_NETWORK_NAME            — default "Coalition Dev Network"
 *   SEED_HQ_CHAPTER_NAME         — default "HQ Anchor"
 *   SEED_HQ_CHAPTER_SLUG         — default "hq-anchor-dev"
 *   SEED_ACTIVE_CHAPTER_NAME     — default "Chapter Active" (main demo chapter)
 *   SEED_ACTIVE_CHAPTER_SLUG     — default "chapter-active-dev"
 *   SEED_ACTIVE_CHAPTER_CITY     — default "Austin"
 *   SEED_ACTIVE_CHAPTER_REGION   — default "TX"
 *   SEED_ACTIVE_CHAPTER_PROFILE  — short profile_summary for the active chapter
 *
 * For **production or staging with real people**, prefer creating data in-app (HQ → Chapters, invites,
 * bookings) so RLS, audit, and email flows stay correct. Use this script for dev/staging fixtures only.
 */
import { createClient } from "@supabase/supabase-js";
import {
  DEV_CHAPTER_ACTIVE_ID,
  DEV_CHAPTER_ARCHIVED_ID,
  DEV_CHAPTER_HQ_ID,
  DEV_CHAPTER_RESTRICTED_ID,
  DEV_CHAPTER_SUSPENDED_ID,
  DEV_FEE_OBLIGATION_ID,
  DEV_FEE_PLAN_ID,
  DEV_FINANCIAL_EVENT_ID,
  DEV_NETWORK_ID,
  DEV_PASSWORD
} from "./seed-constants.mjs";

const url = process.env.SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !serviceKey) {
  console.error("FAIL: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for seeding.");
  process.exit(2);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

async function ensureAuthUser(email) {
  const { data: page, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200
  });
  if (listError) {
    throw listError;
  }
  const want = email.trim().toLowerCase();
  const existing = page.users.find((u) => (u.email ?? "").toLowerCase() === want);
  if (existing) {
    // Re-seed must reset password + confirmation or "Invalid login credentials" persists
    // (e.g. user created earlier without confirmation, or password changed in Supabase UI).
    const { error: updateError } = await supabase.auth.admin.updateUserById(existing.id, {
      password: DEV_PASSWORD,
      email_confirm: true
    });
    if (updateError) {
      throw updateError;
    }
    console.log(`Reset password + email confirmation for existing user ${email}`);
    return existing.id;
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: DEV_PASSWORD,
    email_confirm: true
  });
  if (error) {
    throw error;
  }
  return data.user.id;
}

/** Readable roster label from dev+scenario_tag@… → "Scenario Tag" */
function devDisplayNameFromEmail(email) {
  const localPart = email.split("@")[0] ?? "";
  const tag = localPart.includes("+") ? localPart.split("+")[1] : localPart;
  return tag
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

async function upsertMembership({ userId, chapterId, role, status, contactEmail, displayName }) {
  const { error } = await supabase.from("memberships").upsert(
    {
      user_id: userId,
      chapter_id: chapterId,
      role,
      status,
      contact_email: contactEmail ?? null,
      display_name: displayName ?? null
    },
    { onConflict: "user_id,chapter_id,role" }
  );
  if (error) {
    throw error;
  }
}

const seedNetworkName = process.env.SEED_NETWORK_NAME?.trim() || "Coalition Dev Network";
const seedHqName = process.env.SEED_HQ_CHAPTER_NAME?.trim() || "HQ Anchor";
const seedHqSlug = process.env.SEED_HQ_CHAPTER_SLUG?.trim() || "hq-anchor-dev";
const seedActiveName = process.env.SEED_ACTIVE_CHAPTER_NAME?.trim() || "Chapter Active";
const seedActiveSlug = process.env.SEED_ACTIVE_CHAPTER_SLUG?.trim() || "chapter-active-dev";
const seedActiveCity = process.env.SEED_ACTIVE_CHAPTER_CITY?.trim() || "Austin";
const seedActiveRegion = process.env.SEED_ACTIVE_CHAPTER_REGION?.trim() || "TX";
const seedActiveProfile =
  process.env.SEED_ACTIVE_CHAPTER_PROFILE?.trim() || "Dev seed chapter";

const { error: netError } = await supabase.from("networks").upsert(
  { id: DEV_NETWORK_ID, name: seedNetworkName },
  { onConflict: "id" }
);
if (netError) {
  throw netError;
}

const chapters = [
  {
    id: DEV_CHAPTER_HQ_ID,
    name: seedHqName,
    slug: seedHqSlug,
    status: "active",
    city: "Remote",
    region: "HQ"
  },
  {
    id: DEV_CHAPTER_ACTIVE_ID,
    name: seedActiveName,
    slug: seedActiveSlug,
    status: "active",
    city: seedActiveCity,
    region: seedActiveRegion
  },
  {
    id: DEV_CHAPTER_RESTRICTED_ID,
    name: "Chapter Restricted",
    slug: "chapter-restricted-dev",
    status: "restricted",
    city: "Denver",
    region: "CO"
  },
  {
    id: DEV_CHAPTER_SUSPENDED_ID,
    name: "Chapter Suspended",
    slug: "chapter-suspended-dev",
    status: "suspended",
    city: "Chicago",
    region: "IL"
  },
  {
    id: DEV_CHAPTER_ARCHIVED_ID,
    name: "Chapter Archived",
    slug: "chapter-archived-dev",
    status: "archived",
    city: "Seattle",
    region: "WA"
  }
];

const { error: chError } = await supabase.from("chapters").upsert(
  chapters.map((c) => ({
    id: c.id,
    network_id: DEV_NETWORK_ID,
    name: c.name,
    slug: c.slug,
    status: c.status,
    city: c.city,
    region: c.region,
    profile_summary: c.id === DEV_CHAPTER_ACTIVE_ID ? seedActiveProfile : "Dev seed chapter",
    notes: "Non-production seed data",
    admin_flags: { dev_seed: true }
  })),
  { onConflict: "id" }
);
if (chError) {
  throw chError;
}

const { error: fpErr } = await supabase.from("fee_plans").upsert(
  {
    id: DEV_FEE_PLAN_ID,
    name: "Dev chapter fee",
    description: "Seed fee plan for Phase 4 validation",
    amount_minor: 50000,
    currency: "USD",
    cadence: "monthly",
    active: true
  },
  { onConflict: "id" }
);
if (fpErr) {
  throw fpErr;
}

const { error: foErr } = await supabase.from("fee_obligations").upsert(
  {
    id: DEV_FEE_OBLIGATION_ID,
    chapter_id: DEV_CHAPTER_ACTIVE_ID,
    fee_plan_id: DEV_FEE_PLAN_ID,
    billing_period_start: "2026-04-01",
    billing_period_end: "2026-04-30",
    due_at: "2026-05-15T12:00:00.000Z",
    amount_minor: 50000,
    currency: "USD",
    waived_amount_minor: 0,
    status: "open",
    version: 1
  },
  { onConflict: "id" }
);
if (foErr) {
  throw foErr;
}

const { error: fevErr } = await supabase.from("financial_events").upsert(
  {
    id: DEV_FINANCIAL_EVENT_ID,
    chapter_id: DEV_CHAPTER_ACTIVE_ID,
    event_type: "obligation_created",
    actor_user_id: null,
    payload: { source: "seed", obligationId: DEV_FEE_OBLIGATION_ID },
    related_obligation_id: DEV_FEE_OBLIGATION_ID,
    related_payment_id: null
  },
  { onConflict: "id" }
);
if (fevErr) {
  throw fevErr;
}
console.log("Seeded dev fee plan, obligation, and sample financial event.");

const scenarios = [
  { email: "dev+super_admin@coalition.test", chapter: DEV_CHAPTER_HQ_ID, role: "super_admin" },
  { email: "dev+hq_admin@coalition.test", chapter: DEV_CHAPTER_HQ_ID, role: "hq_admin" },
  { email: "dev+finance@coalition.test", chapter: DEV_CHAPTER_HQ_ID, role: "finance_admin" },
  { email: "dev+compliance@coalition.test", chapter: DEV_CHAPTER_HQ_ID, role: "compliance_admin" },
  { email: "dev+chapter_head@coalition.test", chapter: DEV_CHAPTER_ACTIVE_ID, role: "chapter_head" },
  { email: "dev+chapter_manager@coalition.test", chapter: DEV_CHAPTER_ACTIVE_ID, role: "chapter_manager" },
  { email: "dev+dj@coalition.test", chapter: DEV_CHAPTER_ACTIVE_ID, role: "dj" },
  { email: "dev+staff@coalition.test", chapter: DEV_CHAPTER_ACTIVE_ID, role: "staff" },
  { email: "dev+artist@coalition.test", chapter: DEV_CHAPTER_ACTIVE_ID, role: "artist" },
  { email: "dev+viewer@coalition.test", chapter: DEV_CHAPTER_ACTIVE_ID, role: "viewer" },
  { email: "dev+viewer_restricted@coalition.test", chapter: DEV_CHAPTER_RESTRICTED_ID, role: "viewer" },
  { email: "dev+viewer_suspended_ch@coalition.test", chapter: DEV_CHAPTER_SUSPENDED_ID, role: "viewer" },
  { email: "dev+viewer_archived@coalition.test", chapter: DEV_CHAPTER_ARCHIVED_ID, role: "viewer" },
  {
    email: "dev+inactive_membership@coalition.test",
    chapter: DEV_CHAPTER_ACTIVE_ID,
    role: "viewer",
    status: "suspended"
  }
];

for (const row of scenarios) {
  const userId = await ensureAuthUser(row.email);
  await upsertMembership({
    userId,
    chapterId: row.chapter,
    role: row.role,
    status: row.status ?? "active",
    contactEmail: row.email,
    displayName: devDisplayNameFromEmail(row.email)
  });
  console.log(`Seeded ${row.email} -> ${row.role} @ ${row.chapter}`);
}

const { data: headMembership, error: headLookupError } = await supabase
  .from("memberships")
  .select("id")
  .eq("chapter_id", DEV_CHAPTER_ACTIVE_ID)
  .eq("role", "chapter_head")
  .maybeSingle();

if (headLookupError) {
  throw headLookupError;
}

if (headMembership?.id) {
  const { error: headSetError } = await supabase
    .from("chapters")
    .update({ head_membership_id: headMembership.id })
    .eq("id", DEV_CHAPTER_ACTIVE_ID);
  if (headSetError) {
    throw headSetError;
  }
  console.log("Set head_membership_id on active dev chapter.");
}

console.log("Seed complete. Password for all dev users:", DEV_PASSWORD);
