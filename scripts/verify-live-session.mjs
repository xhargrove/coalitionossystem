/**
 * Live JWT + RLS verification against a real Supabase project (no mocks).
 *
 * Uses the anon key + password login so PostgREST runs with real auth.uid().
 * Optional service role upserts a deterministic booking row for visibility tests.
 *
 * Requires: SUPABASE_URL, SUPABASE_ANON_KEY, and seeded users (`npm run seed:dev`).
 * Optional: SUPABASE_SERVICE_ROLE_KEY — upserts DEV_LIVE_PROOF_BOOKING_ID fixture.
 * Optional: APP_BASE_URL — e.g. http://localhost:3000 — GET /api/hq/chapters without cookies (expect 401).
 *
 * Phase 10 additions (when service role upserts fixtures):
 * - booking_internal_notes: HQ/chapter operators see row; DJ + finance see 0 rows (RLS)
 * - booking_operator_notes_patch_atomic + booking_replacement_assign_atomic denied for finance_admin
 * - Multi-chapter DJ hint when seed has >1 DJ membership
 *
 * Usage: node --env-file=.env scripts/verify-live-session.mjs
 *
 * Exit: 0 = pass, 1 = assertion failed, 2 = missing env / prerequisites
 */
import { createClient } from "@supabase/supabase-js";
import {
  DEV_CHAPTER_ACTIVE_ID,
  DEV_FEE_OBLIGATION_ID,
  DEV_LIVE_PROOF_BOOKING_ID,
  DEV_PASSWORD
} from "./seed-constants.mjs";

const url = process.env.SUPABASE_URL?.trim();
const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const appBase = process.env.APP_BASE_URL?.trim();

if (!url || !anonKey) {
  console.error("FAIL: SUPABASE_URL and SUPABASE_ANON_KEY are required.");
  process.exit(2);
}

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

function ok(label) {
  console.log(`OK: ${label}`);
}

async function signIn(email) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password: DEV_PASSWORD
  });
  if (error || !data.session) {
    fail(`login ${email}: ${error?.message ?? "no session"}`);
  }
  return { client, userId: data.user.id };
}

async function withSignedInClient(email, fn) {
  const { client, userId } = await signIn(email);
  try {
    return await fn(client, userId);
  } finally {
    await client.auth.signOut();
  }
}

async function ensureFixtureBooking() {
  if (!serviceKey) {
    console.log(
      "SKIP fixture upsert: SUPABASE_SERVICE_ROLE_KEY not set (RLS tests need existing booking or add service key)."
    );
    return false;
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: list, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 200
  });
  if (listErr) {
    fail(`listUsers for fixture: ${listErr.message}`);
  }

  const headEmail = "dev+chapter_head@coalition.test";
  const headUser = list.users.find((u) => u.email === headEmail);
  if (!headUser) {
    fail(`Missing seeded user ${headEmail}. Run: npm run seed:dev`);
  }

  const row = {
    id: DEV_LIVE_PROOF_BOOKING_ID,
    chapter_id: DEV_CHAPTER_ACTIVE_ID,
    created_by_user_id: headUser.id,
    version: 1,
    status: "draft",
    payout_status: "none",
    client_name: "Live proof",
    event_title: "RLS fixture",
    event_starts_at: new Date().toISOString(),
    event_ends_at: null,
    location_text: "",
    contact_email: null,
    contact_phone: null,
    gross_amount_minor: 10000,
    currency: "USD",
    commission_basis: "gross",
    notes: "verify-live-session fixture"
  };

  const { error } = await admin.from("bookings").upsert(row, { onConflict: "id" });
  if (error) {
    fail(`fixture upsert: ${error.message}`);
  }
  ok(`fixture booking ${DEV_LIVE_PROOF_BOOKING_ID} (service role)`);

  const { error: niErr } = await admin.from("booking_internal_notes").upsert(
    {
      booking_id: DEV_LIVE_PROOF_BOOKING_ID,
      body: "verify-live internal fixture (Phase 10)",
      updated_by_user_id: headUser.id
    },
    { onConflict: "booking_id" }
  );
  if (niErr) {
    fail(`fixture booking_internal_notes: ${niErr.message}`);
  }
  ok(`fixture booking_internal_notes for ${DEV_LIVE_PROOF_BOOKING_ID} (service role)`);
  return true;
}

async function main() {
  const hasFixture = await ensureFixtureBooking();

  // --- Unauthenticated anon client (no JWT)
  const anonOnly = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: anonRows, error: anonErr } = await anonOnly.from("bookings").select("id").limit(1);
  if (anonErr) {
    ok(`anon bookings select error (expected without session): ${anonErr.message}`);
  } else if (anonRows && anonRows.length > 0) {
    fail("unauthenticated client should not see bookings rows via RLS");
  } else {
    ok("anon bookings select returns no rows (RLS)");
  }

  // --- Optional: Next.js API without cookie
  if (appBase) {
    const res = await fetch(`${appBase.replace(/\/$/, "")}/api/hq/chapters`, {
      headers: { Accept: "application/json" }
    });
    if (res.status !== 401) {
      fail(`unauthenticated GET /api/hq/chapters expected 401, got ${res.status}`);
    }
    ok(`GET /api/hq/chapters without session → 401 (${appBase})`);
  } else {
    console.log("SKIP: APP_BASE_URL not set — API middleware 401 not checked.");
  }

  let effectiveBookingId = null;
  if (hasFixture) {
    effectiveBookingId = DEV_LIVE_PROOF_BOOKING_ID;
  } else {
    const { client } = await signIn("dev+hq_admin@coalition.test");
    const { data: rows } = await client.from("bookings").select("id").limit(1);
    await client.auth.signOut();
    effectiveBookingId = rows?.[0]?.id ?? null;
    if (!effectiveBookingId) {
      console.error(
        "FAIL: No booking rows and no fixture. Set SUPABASE_SERVICE_ROLE_KEY or create a booking manually."
      );
      process.exit(2);
    }
    console.log(
      "WARN: Using first HQ-visible booking id (set SUPABASE_SERVICE_ROLE_KEY for deterministic DEV_LIVE_PROOF_BOOKING_ID)."
    );
  }

  async function countBookingForUser(email, expect) {
    await withSignedInClient(email, async (client) => {
      const { count, error } = await client
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("id", effectiveBookingId);
      if (error) {
        fail(`${email} bookings: ${error.message}`);
      }
      const n = count ?? 0;
      if (expect === 0 && n !== 0) {
        fail(`${email} expected 0 booking rows for filter, got ${n}`);
      }
      if (expect === 1 && n !== 1) {
        fail(`${email} expected 1 booking row for filter, got ${n}`);
      }
      ok(`${email} bookings visibility count=${n} (expected ${expect})`);
    });
  }

  // HQ flow: hq_admin can read target booking
  await countBookingForUser("dev+hq_admin@coalition.test", 1);
  await countBookingForUser("dev+super_admin@coalition.test", 1);

  // Finance: must NOT see bookings as HQ reader (RLS)
  await countBookingForUser("dev+finance@coalition.test", 0);

  // Compliance: same as finance for bookings HQ read
  await countBookingForUser("dev+compliance@coalition.test", 0);

  // Chapter flow: chapter_head sees chapter booking
  await countBookingForUser("dev+chapter_head@coalition.test", 1);

  // DJ: assigned-only — fixture has no participant for dev+dj → 0 rows
  await countBookingForUser("dev+dj@coalition.test", 0);

  // Wrong chapter: viewer on restricted chapter should not see active chapter booking
  await countBookingForUser("dev+viewer_restricted@coalition.test", 0);

  // Inactive membership on active chapter: no active membership → no booking via chapter path
  await countBookingForUser("dev+inactive_membership@coalition.test", 0);

  // Finance can read fee obligations (sanity: finance path works while bookings denied)
  await withSignedInClient("dev+finance@coalition.test", async (client) => {
    const { data, error } = await client
      .from("fee_obligations")
      .select("id")
      .eq("id", DEV_FEE_OBLIGATION_ID)
      .maybeSingle();
    if (error) {
      fail(`finance fee_obligations: ${error.message}`);
    }
    if (!data) {
      fail("finance_admin should read seeded DEV_FEE_OBLIGATION_ID — run seed:dev");
    }
    ok("finance_admin reads fee_obligations (RLS allows finance HQ)");
  });

  // Atomic finance RPC: empty allocations → fast fail, no success
  await withSignedInClient("dev+finance@coalition.test", async (client, uid) => {
    const { data, error } = await client.rpc("record_finance_payment_atomic", {
      p_chapter_id: DEV_CHAPTER_ACTIVE_ID,
      p_amount_minor: 100,
      p_currency: "USD",
      p_received_at: new Date().toISOString(),
      p_method: "manual",
      p_reference_note: "live proof invalid",
      p_actor_user_id: uid,
      p_allocations: []
    });
    if (!error) {
      fail("record_finance_payment_atomic should fail on empty allocations");
    }
    if (data && Array.isArray(data) && data.length) {
      fail("record_finance_payment_atomic should not return rows on error");
    }
    ok(`record_finance_payment_atomic rejects empty allocations: ${error.message}`);
  });

  // --- Phase 10: internal notes table RLS (fixture row must exist)
  async function countInternalNotes(email, expect) {
    await withSignedInClient(email, async (client) => {
      const { count, error } = await client
        .from("booking_internal_notes")
        .select("booking_id", { count: "exact", head: true })
        .eq("booking_id", effectiveBookingId);
      if (error) {
        fail(`${email} booking_internal_notes: ${error.message}`);
      }
      const n = count ?? 0;
      if (n !== expect) {
        fail(`${email} booking_internal_notes count expected ${expect}, got ${n}`);
      }
      ok(`${email} booking_internal_notes count=${n} (expected ${expect})`);
    });
  }

  if (hasFixture) {
    await countInternalNotes("dev+hq_admin@coalition.test", 1);
    await countInternalNotes("dev+chapter_head@coalition.test", 1);
    await countInternalNotes("dev+dj@coalition.test", 0);
    await countInternalNotes("dev+finance@coalition.test", 0);
  } else {
    console.log("SKIP: Phase 10 internal-notes RLS counts (need fixture upsert + migration Phase 9).");
  }

  // Phase 10: finance cannot patch operator notes RPC
  await withSignedInClient("dev+finance@coalition.test", async (client, uid) => {
    const { error } = await client.rpc("booking_operator_notes_patch_atomic", {
      p_booking_id: effectiveBookingId,
      p_notes_dj_visible: "should-not-apply",
      p_notes_internal: null,
      p_actor_user_id: uid,
      p_patch_dj_visible: true,
      p_patch_internal: false
    });
    if (!error) {
      fail("booking_operator_notes_patch_atomic should fail for finance_admin");
    }
    ok(`booking_operator_notes_patch_atomic blocked for finance_admin: ${error.message}`);
  });

  // Phase 10: finance cannot run replacement RPC (bogus ids — must fail before mutating)
  await withSignedInClient("dev+finance@coalition.test", async (client, uid) => {
    const { error } = await client.rpc("booking_replacement_assign_atomic", {
      p_booking_id: effectiveBookingId,
      p_old_participant_id: "00000000-0000-4000-8000-000000000099",
      p_new_membership_id: "00000000-0000-4000-8000-000000000098",
      p_participant_role: "talent",
      p_actor_user_id: uid
    });
    if (!error) {
      fail("booking_replacement_assign_atomic should fail for finance_admin");
    }
    ok(`booking_replacement_assign_atomic blocked for finance_admin: ${error.message}`);
  });

  // Multi-chapter DJ: informational (default seed is usually single chapter)
  await withSignedInClient("dev+dj@coalition.test", async (client) => {
    const { data, error } = await client
      .from("memberships")
      .select("chapter_id")
      .eq("role", "dj");
    if (error) {
      fail(`dj memberships list: ${error.message}`);
    }
    const djChapters = [...new Set((data ?? []).map((r) => r.chapter_id))];
    if (djChapters.length > 1) {
      ok(`DJ seed has ${djChapters.length} DJ chapter rows — require ?chapterId= for deterministic portal`);
    } else {
      console.log(
        "INFO: Default seed has a single DJ chapter — multi-chapter picker proof remains manual (add a second DJ membership to test)."
      );
    }
  });

  // Booking HQ approve RPC: chapter_head → forbidden at gate
  await withSignedInClient("dev+chapter_head@coalition.test", async (client, uid) => {
    const { error } = await client.rpc("booking_hq_approve_with_commission_atomic", {
      p_booking_id: effectiveBookingId,
      p_actor_user_id: uid,
      p_expected_version: 1,
      p_lines: []
    });
    if (!error) {
      fail("booking_hq_approve_with_commission_atomic should fail for chapter_head");
    }
    if (!String(error.message).toLowerCase().includes("forbidden")) {
      console.log(`WARN: expected 'forbidden' in message, got: ${error.message}`);
    }
    ok(`booking_hq_approve_with_commission_atomic blocked for chapter_head: ${error.message}`);
  });

  console.log("");
  console.log("Live session + RLS checks passed.");
  console.log(
    "Reminder: full decline→replacement happy path, browser-only multi-chapter UX, and lifecycle policy UI remain manual — see docs/LIVE_RUNTIME_MATRIX.md § Phase 10."
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
