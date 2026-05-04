/**
 * Verifies required DB objects through Phase 8 (direct Postgres).
 * Requires DATABASE_URL (Supabase pooler or direct Postgres connection string).
 *
 * Usage: node --env-file=.env scripts/verify-migrations.mjs
 */
import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL?.trim();

if (!DATABASE_URL) {
  console.error(
    "FAIL: DATABASE_URL is missing or empty in the environment (e.g. .env for `node --env-file=.env`)."
  );
  console.error(
    "Set DATABASE_URL to the full Postgres URI from Supabase → Project Settings → Database → Connection string → URI (replace [YOUR-PASSWORD] with your DB password)."
  );
  process.exit(2);
}

const checks = [
  {
    label: "RLS enabled on public.networks",
    sql: `select 1 from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relname = 'networks' and c.relrowsecurity = true`
  },
  {
    label: "public.chapters.head_membership_id",
    sql: `select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'chapters' and column_name = 'head_membership_id'`
  },
  {
    label: "function public.chapter_allows_chapter_head_roster_updates",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'chapter_allows_chapter_head_roster_updates'`
  },
  {
    label: "policy membership_update_chapter_head on public.memberships",
    sql: `select 1 from pg_policies
          where schemaname = 'public' and tablename = 'memberships' and policyname = 'membership_update_chapter_head'`
  },
  {
    label: "trigger trg_enforce_chapter_status_transition on public.chapters",
    sql: `select 1 from information_schema.triggers
          where event_object_schema = 'public' and event_object_table = 'chapters'
            and trigger_name = 'trg_enforce_chapter_status_transition'`
  },
  {
    label: "table public.financial_events (Phase 4 append-only log)",
    sql: `select 1 from information_schema.tables
          where table_schema = 'public' and table_name = 'financial_events'`
  },
  {
    label: "policy financial_events_no_update on public.financial_events",
    sql: `select 1 from pg_policies
          where schemaname = 'public' and tablename = 'financial_events'
            and policyname = 'financial_events_no_update'`
  },
  {
    label: "function public.current_user_can_finance_hq_read (Phase 4 RLS)",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'current_user_can_finance_hq_read'`
  },
  {
    label: "function public.record_finance_payment_atomic (Phase 5 atomicity)",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'record_finance_payment_atomic'`
  },
  {
    label: "table public.lifecycle_policy_events (Phase 6 governance audit)",
    sql: `select 1 from information_schema.tables
          where table_schema = 'public' and table_name = 'lifecycle_policy_events'`
  },
  {
    label: "function public.current_user_can_lifecycle_policy_apply (Phase 6 permissions)",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'current_user_can_lifecycle_policy_apply'`
  },
  {
    label: "table public.bookings (bookings + commissions subsystem)",
    sql: `select 1 from information_schema.tables
          where table_schema = 'public' and table_name = 'bookings'`
  },
  {
    label: "function public.booking_hq_approve_with_commission_atomic",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'booking_hq_approve_with_commission_atomic'`
  },
  {
    label: "function public.booking_chapter_submit_draft_atomic (booking lifecycle seam)",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'booking_chapter_submit_draft_atomic'`
  },
  {
    label: "table public.booking_events (append-only booking audit)",
    sql: `select 1 from information_schema.tables
          where table_schema = 'public' and table_name = 'booking_events'`
  },
  {
    label: "column public.booking_participants.assignment_state (Phase 8 DJ workflow)",
    sql: `select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'booking_participants'
            and column_name = 'assignment_state'`
  },
  {
    label: "function public.dj_assignment_respond_atomic",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'dj_assignment_respond_atomic'`
  },
  {
    label: "function public.current_user_can_read_booking_row",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'current_user_can_read_booking_row'`
  },
  {
    label: "table public.booking_internal_notes (Phase 9 operator-only notes)",
    sql: `select 1 from information_schema.tables
          where table_schema = 'public' and table_name = 'booking_internal_notes'`
  },
  {
    label: "function public.current_user_can_manage_booking_operator_notes",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'current_user_can_manage_booking_operator_notes'`
  },
  {
    label: "function public.booking_replacement_assign_atomic (Phase 9)",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'booking_replacement_assign_atomic'`
  },
  {
    label: "function public.booking_operator_notes_patch_atomic (Phase 9)",
    sql: `select 1 from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'booking_operator_notes_patch_atomic'`
  }
];

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false }
});

function databaseUrlHost() {
  try {
    return new URL(DATABASE_URL).hostname;
  } catch {
    return "(could not parse DATABASE_URL)";
  }
}

try {
  await client.connect();
} catch (err) {
  const code = err?.code;
  const host = databaseUrlHost();
  console.error(`FAIL: could not connect to Postgres (${code ?? err?.message ?? "unknown"}).`);
  if (code === "ENOTFOUND") {
    console.error(
      `DNS did not resolve host: ${host}\n` +
        "Common cause: the direct host db.<project-ref>.supabase.co often has only IPv6 in DNS; IPv4-only networks and some resolvers fail with ENOTFOUND.\n" +
        "Fix (recommended): Supabase Dashboard → Project Settings → Database → copy the Session pooler (or Transaction pooler) Connection string → URI, put your DB password in it, and set DATABASE_URL to that. Pooler hosts (*.pooler.supabase.com) usually resolve on IPv4.\n" +
        "Also check: password is the database user password from the dashboard, not API keys; project ref matches; try DNS 1.1.1.1 or 8.8.8.8 if a resolver still fails."
    );
  } else {
    console.error(String(err?.message ?? err));
  }
  process.exit(2);
}

try {
  for (const { label, sql } of checks) {
    const result = await client.query(sql);
    if (result.rowCount === 0) {
      console.error(`FAIL: ${label}`);
      console.error(
        "Hint: apply every file in supabase/migrations/ to this database in timestamp order (e.g. `supabase db push` from the repo root), then re-run."
      );
      process.exit(1);
    }
    console.log(`OK: ${label}`);
  }
  console.log("Migration verification passed for required objects.");
} finally {
  await client.end();
}
