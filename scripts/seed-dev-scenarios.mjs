/**
 * Deterministic dev seed: networks, chapters (all status variants), auth users, memberships.
 * Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (service role — never ship to clients).
 *
 * Safe to re-run: upserts by deterministic IDs / conflict keys.
 *
 * Usage: node --env-file=.env scripts/seed-dev-scenarios.mjs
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
  const existing = page.users.find((u) => u.email === email);
  if (existing) {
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

async function upsertMembership({ userId, chapterId, role, status }) {
  const { error } = await supabase.from("memberships").upsert(
    {
      user_id: userId,
      chapter_id: chapterId,
      role,
      status
    },
    { onConflict: "user_id,chapter_id,role" }
  );
  if (error) {
    throw error;
  }
}

const { error: netError } = await supabase.from("networks").upsert(
  { id: DEV_NETWORK_ID, name: "Coalition Dev Network" },
  { onConflict: "id" }
);
if (netError) {
  throw netError;
}

const chapters = [
  {
    id: DEV_CHAPTER_HQ_ID,
    name: "HQ Anchor",
    slug: "hq-anchor-dev",
    status: "active",
    city: "Remote",
    region: "HQ"
  },
  {
    id: DEV_CHAPTER_ACTIVE_ID,
    name: "Chapter Active",
    slug: "chapter-active-dev",
    status: "active",
    city: "Austin",
    region: "TX"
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
    profile_summary: "Dev seed chapter",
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
    status: row.status ?? "active"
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
