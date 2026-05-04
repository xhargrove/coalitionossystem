# Coalition OS — local / dev readiness

This document is the canonical checklist for proving **Phase 1–8** foundations: auth/session, chapter operations, people, chapter fee finance, atomic payments and restriction-readiness, lifecycle policy governance, bookings/commissions (revenue subsystem), and the DJ portal with assignment workflow and payout visibility. **Chapter fee finance** and **booking revenue** are intentionally separate domains—see §7 vs §10.

**Related docs:** [`HANDOFF.md`](./HANDOFF.md) (onboarding + quality gate summary), [`XCODE_ATTACH_READINESS.md`](./XCODE_ATTACH_READINESS.md) (web vs native shell / Xcode), [`LIVE_RUNTIME_MATRIX.md`](./LIVE_RUNTIME_MATRIX.md), [`AUTH_VERIFICATION_MATRIX.md`](./AUTH_VERIFICATION_MATRIX.md).

## 1. Environment variables

| Variable | Required for | Notes |
|----------|----------------|-------|
| `SUPABASE_URL` | App auth, API, pages | Project URL. |
| `SUPABASE_ANON_KEY` | App auth (browser + server client) | Must be the real anon key; placeholder values are flagged by `getRuntimeReadiness()` in `lib/validation/readiness.ts`. |
| `SUPABASE_SERVICE_ROLE_KEY` | `npm run seed:dev` | **Server-only.** Never expose to clients or commit. |
| `DATABASE_URL` | `npm run verify:migrations` | Direct Postgres connection string (e.g. Supabase **Session mode** pooler or direct). Not used by the Next.js app at runtime. |
| `APP_BASE_URL` | `npm run verify:live` (optional); `npm run verify:auth-routing` | e.g. `http://localhost:3000` — with `npm run dev` running, enables HTTP smoke for auth redirects/cookies/middleware (`verify:auth-routing`) and the unauthenticated API probe in `verify:live`. |
| `STRIPE_SECRET_KEY` | Bar module (optional) | Platform key for Stripe Connect + Checkout. Without it, bar checkout and webhooks return 503. |
| `STRIPE_PLATFORM_WEBHOOK_SECRET` | Bar (optional) | Verifies `POST /api/bar/webhooks/platform` (e.g. `account.updated`). |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | Bar (optional) | Verifies `POST /api/bar/webhooks/connect` (e.g. `checkout.session.completed` on connected accounts). |
| `NEXT_PUBLIC_APP_URL` | Bar (optional) | Public base URL for Checkout success/cancel and Connect Account Links. |

**Bar sales (QR + Connect):** see [`docs/BAR.md`](./BAR.md) for module boundaries, routes, and local `stripe listen` setup. Apply migration `20260419130000_bar_sales.sql` with `supabase db push` before using the bar UI.

Optional: add `DATABASE_URL` to `.env.local` (gitignored) for migration verification only.

## 2. Apply database migrations

From the repo root (with Supabase CLI linked to the project):

```bash
supabase db push
```

Or run SQL migrations in order from `supabase/migrations/` against your database.

## 3. Verify migrations (structural)

Requires `DATABASE_URL`:

```bash
npm run verify:migrations
```

This checks for required objects from Phase 2 through Phase 9: chapter hardening, finance (`financial_events`, `record_finance_payment_atomic`), lifecycle policy helpers, bookings (`booking_events`, atomic HQ approve + chapter submit), and DJ workflow (`assignment_state`, `dj_assignment_respond_atomic`, `current_user_can_read_booking_row`). See `scripts/verify-migrations.mjs` for the authoritative list.

**Exit codes:** `0` = checks passed, `1` = a required object is missing, `2` = `DATABASE_URL` not set.

### 3b. Live JWT + RLS verification (real sessions, not mocks)

Requires `SUPABASE_URL` + `SUPABASE_ANON_KEY` and a database that has been migrated and seeded (`npm run seed:dev`). Uses password login against the **anon** key so PostgREST runs with a real JWT and `auth.uid()` — this is the smallest automated check that **RLS + RPC error paths** match expectations.

```bash
npm run verify:live
```

**Optional:** set `SUPABASE_SERVICE_ROLE_KEY` so the script can upsert the deterministic booking id `DEV_LIVE_PROOF_BOOKING_ID` from `scripts/seed-constants.mjs` (dev/staging only). Without the service role, the script falls back to the first booking visible to `hq_admin` (less deterministic).

**Optional:** with `APP_BASE_URL` and **`npm run dev` running**, the script also checks that unauthenticated `GET /api/hq/chapters` returns `401`.

**What this does *not* replace:** browser redirects, cookie refresh, lifecycle policy UI, full HQ approval with commission lines, or DJ portal pages — see **`docs/LIVE_RUNTIME_MATRIX.md`** for the full manual matrix.

**Exit codes:** `0` = passed, `1` = assertion failed, `2` = missing env / no booking data.

**Phase 10 (`verify:live`)** — With `SUPABASE_SERVICE_ROLE_KEY`, the script also upserts `booking_internal_notes` for the live-proof booking and asserts **RLS** on that table (HQ/chapter see the row; **DJ** and **finance_admin** get **0** rows). It asserts **RPC** denials for `booking_operator_notes_patch_atomic` and `booking_replacement_assign_atomic` as **finance_admin**, and logs whether the seeded DJ has multiple chapter rows (multi-chapter portal proof is still mainly **manual**). Decline→replacement **success path** remains manual — the script only proves **forbidden** paths for finance on those RPCs.

## 4. Seed dev role scenarios

Requires `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`:

```bash
npm run seed:dev
```

Creates deterministic network/chapter rows (see `scripts/seed-constants.mjs`), auth users (`dev+*@coalition.test`), memberships, sets `head_membership_id` on the active dev chapter, and (after Phase 4 migrations) upserts a sample `fee_plans` row, one `fee_obligations` row on the active chapter, and one `financial_events` row for local finance validation. Password for all seeded users is defined in `scripts/seed-constants.mjs` (local-only).

Re-running is idempotent (upserts).

## 5. Runtime auth verification (manual + scripted)

Automated tests cover **domain and guard logic** (Vitest). **Full browser E2E** is not in-repo.

**Canonical live matrix:** role-by-role and area-by-area checklist — **`docs/LIVE_RUNTIME_MATRIX.md`**. Use it for staging sign-off; run `npm run verify:live` first to catch RLS/RPC regressions quickly.

**Post-login routing + cookies (Phase auth hardening)**

- **Matrix (human + proof types):** **`docs/AUTH_VERIFICATION_MATRIX.md`** — post-login destinations, HQ/chapter cross-redirects (note: `hq_admin` has `dashboard.chapter.view`, so use **finance/compliance** to test “HQ without chapter shell”), `needs_*` banners on `/`, OAuth `next`, cookie merge behavior.
- **Vitest:** `npm run test` includes `tests/authRouting.test.ts` (`mergeCookieSets`, `isSafeInternalNextPath`, `resolvePostLoginRedirectPath`, layout predicates).
- **HTTP smoke (optional):** With **`npm run dev`** running and `APP_BASE_URL=http://localhost:3000`:

```bash
npm run verify:auth-routing
```

Exercises `POST /api/auth/sign-in`, redirect targets, cross-redirects for finance/chapter users, inactive-membership banner URL, and `GET /api/hq/chapters` with session cookies (middleware continuity). Exits `0` with **SKIP** if `APP_BASE_URL` is unset. **OAuth/magic link** end-to-end remains **manual** (browser).

**Baseline session + middleware**

1. Run `npm run dev`, open `http://localhost:3000/login`, and sign in with a seeded user (e.g. `dev+chapter_head@coalition.test` — password in `scripts/seed-constants.mjs`). Password auth uses `POST /api/auth/sign-in` and sets cookies. For OAuth/magic links, add `http://localhost:3000/auth/callback` to Supabase Auth URL settings.
2. Confirm middleware: unauthenticated visits to `/hq` and `/chapter` redirect to `/`; API calls without session return `401` JSON.
3. As a **chapter** user, open `/chapter/operations` and confirm roster visibility matches RLS.
4. As an **HQ** user (`dev+hq_admin@coalition.test`), call `GET /api/hq/chapters` with an authenticated session and expect `200` when `chapter.manage` is granted; as `dev+finance@coalition.test`, expect `403` (no `chapter.manage`).

**Role boundaries (cross-phase sanity)**

| Concern | HQ admin | Finance admin | Chapter head | DJ |
|--------|----------|---------------|--------------|-----|
| `chapter.manage` / HQ chapter APIs | yes | no | no | no |
| Fee finance HQ write (`record_finance_payment_atomic` path) | yes | yes | chapter-scoped read only | no |
| Lifecycle policy **apply** / override | yes | no | no | no |
| Lifecycle policy evaluate/view audit | yes | evaluate + view (no apply) | no | no |
| Bookings HQ list/approve | yes | no | no | no |
| Bookings chapter create/submit/assign | chapter ops | no | yes | no (DJ uses portal) |
| DJ portal / respond / payout visibility | no | no | no | yes (when also DJ membership) |

**Multi-role:** If a user holds both chapter operator and DJ roles on the same chapter, server context resolves **per-request** permissions; validate that DJ-scoped routes still only expose assigned bookings, and chapter booking lists still follow chapter rules—do not assume “union of all roles” on every route.

**Atomic paths (must not partially apply in DB)**

- `POST /api/hq/finance/payments` → `record_finance_payment_atomic`
- HQ booking approve with commission → `booking_hq_approve_with_commission_atomic` (via booking actions API)

Re-run `npm run verify:migrations` after every migration push against the same database you test in the browser.

## 6. Phase 3 people / roster APIs (server routes)

- `GET /api/hq/people/directory` — requires `people.hq.directory`
- `POST /api/hq/people/invite` — requires `people.invite` + service role for email invite
- `POST /api/hq/people/provision` — HQ-only; requires service role
- `PATCH /api/hq/people/memberships/:id/status` — membership lifecycle (server + DB rules)
- `PATCH /api/hq/people/memberships/:id/profile` — chapter-scoped display / internal notes
- `POST /api/chapter/people/invite` — chapter-scoped invite (same server checks)
- `PATCH /api/chapter/memberships/:id/status` and `/profile` — chapter context
- `PATCH /api/chapter/roster/:membershipId/role` — role changes (centralized `membershipOperations`)

Apply migration `20260415120000_phase3_people_management.sql` before using contractor role and new membership columns.

## 7. Phase 4 finance (fee obligations, payments, immutable events)

Apply migration `20260416100000_phase4_finance_control.sql`. It creates `fee_plans`, `fee_obligations`, `payment_records`, `payment_allocations`, `financial_events`, RLS policies, and `current_user_can_finance_hq_read()` so finance HQ reads/mutations align with `super_admin` / `hq_admin` / `finance_admin` (not generic HQ roles such as `compliance_admin`).

**No new environment variables** beyond existing Supabase/Postgres usage.

**Canonical layers**

- Domain semantics: `lib/domain/financeSemantics.ts`, `lib/domain/financeDerived.ts`
- Server mutations / reads: `lib/server/financeOperations.ts`
- Validation: `lib/validation/finance.ts`
- Permissions: `lib/domain/permissions.ts` (`finance.hq.view`, `finance.chapter.view`, `finance.obligation.create`, etc.)

**HQ API (authenticated, permission-gated in app + RLS)**

- `GET/POST /api/hq/finance/obligations`
- `POST /api/hq/finance/payments`
- `POST /api/hq/finance/fee-plans`
- `GET /api/hq/finance/events?chapterId=&limit=`
- `GET /api/hq/finance/chapters/:chapterId/snapshot`
- `POST /api/hq/finance/obligations/:obligationId/waive`
- `POST /api/hq/finance/obligations/:obligationId/void`

**Chapter read API**

- `GET /api/chapter/finance/:chapterId` — same snapshot model as HQ when the caller has chapter-scoped `finance.chapter.view`.

**Pages**

- `/hq/finance` — HQ obligation list (empty state is truthful).
- `/chapter/finance` — chapter read snapshot; no client-side payment actions.

**Manual validation (live Supabase)**

1. As `dev+hq_admin@coalition.test` or `dev+finance@coalition.test`, create a fee plan (`POST /api/hq/finance/fee-plans`), then an obligation for the active dev chapter (`POST /api/hq/finance/obligations` with `chapterId` = active chapter UUID from seed).
2. Record a payment with allocations that sum to the payment amount (`POST /api/hq/finance/payments`).
3. Confirm rows in `financial_events` append-only (no updates/deletes via RLS).
4. As `dev+chapter_head@coalition.test`, open `/chapter/finance` and confirm obligations/events match RLS.
5. As `dev+compliance@coalition.test`, confirm **no** cross-chapter finance read via Supabase client on finance tables (RLS excludes compliance from finance HQ path).

**Intentionally not production-complete**

- No distributed DB transaction wrapper around multi-step payment writes (server performs ordered inserts; production hardening may add a single Postgres transaction or RPC).
- No Stripe/checkout, payouts, commissions, or double-entry ledger.

## 8. Phase 5 delinquency automation readiness + atomic finance hardening

Apply migration `20260416140000_phase5_atomic_payments_and_readiness.sql`.

This migration adds `record_finance_payment_atomic(...)`, the canonical single-unit payment write path:

- payment record insert
- payment allocation inserts
- obligation status recalculation + persisted updates
- append-only financial event inserts (`payment_recorded`, `payment_allocated`, `obligation_status_changed`)

All of the above happen in one RPC transaction boundary. If any check fails, the operation fails and rolls back.

**Canonical server behavior**

- `lib/server/financeOperations.ts` now calls `supabase.rpc("record_finance_payment_atomic", ...)` from `recordPayment`.
- Chapter snapshots and HQ standing/restriction-readiness views are derived centrally in the same server layer.
- Restriction readiness is derived from canonical finance semantics (`good_standing` / `at_risk` / `delinquent` / `unknown`) and does **not** mutate chapter lifecycle in Phase 5.

**New minimal surfaces**

- `GET /api/hq/finance/snapshots` — HQ chapter-by-chapter standing + restriction-readiness summary.
- Existing chapter snapshot route now includes finance metrics + readiness recommendation.

**Manual validation (live Supabase)**

1. Apply migrations through Phase 5 and run `npm run verify:migrations`.
2. Create an obligation and record payment via `POST /api/hq/finance/payments`.
3. Force a failing payload (e.g. allocation sum mismatch) and verify no partial payment/alloc/event rows persist.
4. Call `GET /api/hq/finance/snapshots` and verify recommendation changes across due/overdue scenarios.
5. Verify chapter user can only read own chapter snapshot; HQ can read all.
6. Confirm chapter `status` is unchanged by finance standing/restriction recommendations.

**No new environment variables** were added.

## 9. Phase 6 lifecycle policy governance (review/apply/override/audit)

Apply migration `20260416170000_phase6_lifecycle_policy_governance.sql`.

This adds canonical governance tables and policies:

- `lifecycle_policy_evaluations` (persisted recommendation snapshots)
- `lifecycle_policy_overrides` (explicit HQ defer/override records)
- `lifecycle_policy_chapter_state` (tracks finance-driven restriction marker)
- `lifecycle_policy_events` (append-only governance audit trail)
- helper functions `current_user_can_lifecycle_policy_view()` and `current_user_can_lifecycle_policy_apply()`

**Canonical layers**

- Domain policy semantics: `lib/domain/lifecyclePolicy.ts`
- Validation: `lib/validation/lifecyclePolicy.ts`
- Server operations: `lib/server/lifecyclePolicyOperations.ts`

**HQ governance API**

- `GET /api/hq/lifecycle/policy/queue`
- `POST /api/hq/lifecycle/policy/evaluate`
- `POST /api/hq/lifecycle/policy/action`
- `POST /api/hq/lifecycle/policy/override`
- `DELETE /api/hq/lifecycle/policy/override`
- `GET /api/hq/lifecycle/policy/audit`

**HQ UI**

- `/hq/lifecycle-policy` (review queue + audit feed + action endpoints reference)

**Manual validation (live Supabase)**

1. As `dev+hq_admin@coalition.test`, open `/hq/lifecycle-policy` and confirm queue rows appear from real finance snapshots.
2. Use `POST /api/hq/lifecycle/policy/evaluate` for a chapter and verify an entry appears in `lifecycle_policy_evaluations` plus `policy_evaluated` in `lifecycle_policy_events`.
3. Apply `apply_restriction` through `POST /api/hq/lifecycle/policy/action` and verify:
   - chapter `status` transitions only when valid by lifecycle rules
   - `lifecycle_policy_chapter_state.finance_restriction_active = true`
   - `policy_action_applied` audit event exists
4. Create and clear overrides with `/override` POST/DELETE and verify `override_created` / `override_cleared` events.
5. Confirm `finance_admin` can evaluate/view policy but cannot apply actions requiring `lifecycle.policy.apply`.

**Intentionally manual in Phase 6**

- No background scheduler or unattended lifecycle mutation.
- HQ explicitly triggers evaluate/apply/reject/override actions.

## 10. Bookings + commissions (revenue operations)

Apply migration `20260416180000_bookings_commissions.sql`. This subsystem is **separate from** chapter fee finance (`fee_obligations`, standing, lifecycle policy). It models client/event booking revenue, commission splits, and payout **control state** (not payment rails).

**Canonical layers**

- Domain: `lib/domain/bookingSemantics.ts`, `lib/domain/bookingLifecycle.ts`, `lib/domain/bookingCommission.ts`
- Server: `lib/server/bookingOperations.ts`
- Validation: `lib/validation/bookings.ts`
- Permissions: `lib/domain/permissions.ts` (`bookings.*`)

**Booking statuses**

`draft` → `submitted` → `under_review` (optional) → `approved` → `confirmed` → `completed`, plus `cancelled` / `rejected` terminals.

**Payout statuses**

`none` → `pending` (on HQ approval) → `approved` / `held` / `paid` / `cancelled`.

**API (authenticated)**

- `GET/POST /api/hq/bookings`, `GET /api/hq/bookings/:bookingId`, `POST /api/hq/bookings/:bookingId/actions`
- `GET/POST /api/chapter/bookings?chapterId=`, `GET /api/chapter/bookings/:bookingId`, `POST /api/chapter/bookings/:bookingId/actions`

**Pages**

- `/hq/bookings`, `/hq/bookings/:id` (read-focused)
- `/chapter/bookings`, `/chapter/bookings/:id`

**Manual validation**

1. As chapter head, `POST /api/chapter/bookings` with `chapterId` = seeded chapter and required fields; confirm `bookings` row + `booking_events` (`booking_created` via trigger).
2. `POST .../actions` `{ "action": "submit", "payload": { "expectedVersion": 1 } }`; status becomes `submitted`.
3. As `dev+hq_admin@coalition.test`, approve with `{ "action": "approve", "payload": { "expectedVersion": 2, "commissionLines": [ { "lineType": "hq", "amountMinor": 5000 }, { "lineType": "chapter", "amountMinor": 5000 } ] } }` for `grossAmountMinor` 10000 — confirm commission rows and payout `pending`.
4. Confirm `finance_admin` cannot list HQ bookings (no `bookings.hq.view`).

**Intentionally not implemented**

- Payment disbursement / Stripe / external payout execution
- File attachments (optional follow-up)
- Background jobs for booking state

## 11. Phase 8 — DJ portal + assignment workflow

Apply migration `20260416190000_dj_portal_assignment_workflow.sql`. This builds on bookings/participants; it does **not** add chat, feeds, or payout rails.

**Assignment states** (on `booking_participants.assignment_state`): `pending_response`, `accepted`, `declined`, `superseded` (Phase 9), `removed`, `completed` — orthogonal to booking status.

**Permissions**

- DJ: `dj.portal.view`, `dj.assignment.respond`, `dj.payout.view`
- Operators: `bookings.assignment.manage` together with `bookings.assign` for assign/remove (server checks both where applicable). There is **no** separate `bookings.assignment.override` permission in code—if a future “force override” guardrail is added, introduce a distinct permission and wire it in one place.

**RLS**

- `current_user_can_read_booking_row`: DJs (`role = dj`) only see bookings they are assigned to (non-removed participant row). Non-DJ chapter members retain chapter-wide booking reads.
- Commission lines: DJs only see their own `participant` line for a booking they can read.

**API**

- `GET /api/chapter/dj/assignments?chapterId=`
- `GET /api/chapter/dj/bookings/:bookingId?chapterId=`
- `GET /api/chapter/dj/payout-visibility?chapterId=`
- `POST /api/chapter/dj/assignment/respond` body `{ participantId, action: "accept" | "decline" }` (calls `dj_assignment_respond_atomic`)

**Pages**

- `/chapter/dj`, `/chapter/dj/bookings/:id`, `/chapter/dj/payout`

**Manual validation**

1. Seed or create a DJ membership on a chapter; assign that DJ as **talent** on a **submitted** booking — `assignment_state` should be `pending_response`.
2. As that DJ, open `/chapter/dj` and confirm only assigned bookings appear in lists.
3. Call respond `accept` / `decline` while booking is `submitted` or `under_review`; confirm `booking_events` rows `assignment_accepted` / `assignment_declined`.
4. Confirm a **viewer** or **chapter_head** in the same chapter still sees chapter booking lists (non-DJ broad read).
5. Confirm `finance_admin` has no DJ portal permissions.

**Intentionally not implemented**

- Messaging, social feed, community features
- Bank / Stripe payout execution
- Separate “internal booking notes” vs DJ-visible — **Phase 9** (`booking_internal_notes` + `bookings.notes`)

## 11b. Phase 9 — DJ execution: reassignment + notes boundaries

Apply migrations `20260417120000_phase9_dj_execution_reassignment_notes.sql` and `20260417120100_phase9_execution_rpc_grants.sql`.

**Model**

- **Decline → replacement:** `assignment_state = declined` remains until an operator runs replacement; the prior row becomes `superseded`, a new `booking_participants` row is inserted (talent → `pending_response`). Events: `assignment_superseded`, `assignment_replacement_assigned`.
- **Notes:** `bookings.notes` is **DJ-visible** copy. **Internal** operator copy lives in `booking_internal_notes` (RLS: operators only — not selectable by DJ role paths used for portal reads).
- **Multi-chapter DJs:** `resolveDjPortalChapterId` — if more than one active DJ membership, require `?chapterId=` (see `/chapter/dj` picker).

**Permissions**

- Operators: `bookings.reassign`, `bookings.notes.internal.view`, `bookings.notes.internal.manage`, `bookings.notes.dj_visible.manage` (HQ + chapter head/manager; **not** `finance_admin`).
- DJs: `dj.portal.multi_chapter.select` (explicit chapter context for multi-chapter users).

**API**

- `GET /api/chapter/bookings/replacement-queue?chapterId=` (HQ mirror: `/api/hq/bookings/replacement-queue?chapterId=`)
- `POST /api/chapter/bookings/:bookingId/replacement` body `{ declinedParticipantId, membershipId, participantRole }`
- `PATCH /api/chapter/bookings/:bookingId/operator-notes` body `{ notesDjVisible?, notesInternal? }` (at least one field)

**Manual validation**

1. Decline as DJ → chapter operator sees row on `/chapter/bookings/replacement-queue?chapterId=…` and on booking detail.
2. Replace via POST or booking detail form → old participant `superseded`, new `pending_response`, events in `booking_events`.
3. Confirm DJ cannot read `booking_internal_notes` (RLS); DJ detail shows only `bookings.notes` as “DJ-visible notes”.
4. Multi-chapter DJ: open `/chapter/dj` without `chapterId` → chapter picker; with `?chapterId=` → deterministic workspace.
5. `finance_admin` cannot call replacement-queue or replacement APIs (403).

## 11c. Phase 10 — live proof + operator UX (current)

- **Tooling:** `scripts/verify-live-session.mjs` extended (internal notes fixture + RLS counts + finance RPC denials + DJ multi-chapter info). No second verification system — same `npm run verify:live` entrypoint.
- **UX:** Chapter booking detail uses **separate** DJ-visible vs internal note save actions (`lib/domain/operatorBookingUi.ts`) so sessions never PATCH both fields when only one permission applies.
- **Truth:** See **`docs/LIVE_RUNTIME_MATRIX.md`** Phase 10 table for **auto vs manual** proof; script success ≠ browser/session proof for every flow.

## 11e. Phase 12 — product-expression / frontend–backend gap closure (workflow surfaces)

This phase **does not change core booking/finance domain rules**. It makes existing server workflows **visible and operable** in the UI.

**What improved**

- **HQ booking detail** (`/hq/bookings/[id]`) now matches chapter-level workflow expression: participants & assignment states, notes boundaries (DJ-visible + internal when permitted), operator note patches via **`/api/hq/bookings`**, declined-assignment replacement via the same API path, commission snapshot, audit events — with honest copy about approve/commission still on JSON actions.
- **HQ declined queue** (`/hq/bookings/replacement-queue`) — chapter picker when `?chapterId=` is omitted; queue rows link to **HQ booking detail**.
- **HQ bookings list** — chapter **name** (PostgREST embed `chapters(name)`), client line under event, **status mix** rollup from real list rows, removed raw “API reference” block from the default queue view.
- **Chapter bookings list** — status mix rollup, client line, clearer copy.
- **HQ / chapter home dashboards** — **status mix** strip (real `byStatus` from `summarize*BookingsSurface`).
- **DJ workspace** — attention callout for pending responses, badges for assignment/booking/payout state; **payout visibility** as a scannable table.
- **Shared helpers** — `lib/server/bookingSurfaceHelpers.ts` (`rollupBookingStatuses`, `chapterNameFromBookingRow`); `listChaptersForHqBookingNavigation()` for HQ cross-chapter navigation; `BookingStatusRollup` component.

**Operational verification (real data, not “looking full”)**

- Apply migrations and run `npm run seed:dev` if you need deterministic dev users — then create bookings and finance rows through the app or APIs so **submitted / under_review** and obligations exist; dashboards and badges reflect **actual** counts from `lib/server/*` loaders, not placeholders.
- Role smoke: **`dev+hq_admin@coalition.test`** (HQ bookings + replacement when `bookings.reassign`), **`dev+chapter_head@coalition.test`** (chapter surfaces), **`dev+dj@coalition.test`** (DJ portal after assignment exists).

**Tests:** `tests/bookingSurfaceHelpers.test.ts` protects rollup/embed helpers.

## 17. No-mock / product-honesty runtime (maintenance sprint)

**Goal:** Runtime `app/*` pages must not masquerade as full product via API cheat-sheets, hardcoded seed-only IDs, or doc-style endpoint lists. Empty states and “read-only” surfaces must be explicit.

**Implemented patterns**

- **HQ chapter create:** Network choice comes from `listNetworksForChapterCreate()` (RLS on `networks`) — no hardcoded dev network UUID in UI.
- **HQ finance obligations table:** Chapter **name** via PostgREST embed (`chapter:chapters(name)`), not only raw UUIDs.
- **Lifecycle policy UI:** Read-only queue + audit; subtitle states that evaluate/apply/override are not embedded in the page (server routes remain the enforcement path).
- **People / roster / finance / booking footers:** Copy describes behavior and permissions without listing routes as primary UX.

**Still manual / not CI-proven:** Full browser matrix — see §16 and `docs/LIVE_RUNTIME_MATRIX.md`.

Staging reviewers: prioritize **HQ booking detail**, **HQ bookings**, **chapter booking detail**, **DJ home**, and **replacement queues** when validating this phase.

## 11d. Phase 11 — operator product surface (HQ / chapter / DJ)

Phase 11 is **UX and navigation only**: no new business rules, no new RPCs, no permission widening.

- **Layouts:** `app/hq/layout.tsx` and `app/chapter/layout.tsx` wrap authenticated HQ and chapter trees with role-filtered section navigation (`lib/product/navigation.ts`). HQ uses `HqChrome`; chapter uses client `ChapterChrome` (DJ sub-bar when URL is under `/chapter/dj/*`). Sign-out uses `POST /api/auth/sign-out` via `components/product/SignOutButton.tsx`.
- **Dashboards:** `/hq` and `/chapter` show **real** booking snapshot metrics from `lib/server/operatorSurfaceSummaries.ts` (same list APIs as elsewhere). If the user cannot load bookings, the UI states that honestly instead of showing zeros.
- **Nav badges:** Attention counts (submitted / under review) and replacement-queue depth are shown **only** when the underlying summary call succeeds; forbidden paths omit badges rather than guessing.
- **Queues:** `/hq/bookings` and `/chapter/bookings` use scan-friendly tables and callouts for items needing attention.
- **Booking detail (chapter):** `app/chapter/bookings/[bookingId]/page.tsx` groups **participants**, **notes boundaries**, **replacement**, **commission**, and **events** with permission-honest copy (`WorkflowBadge` is presentation-only).
- **Design tokens:** Extended `app/globals.css` (product shell, side nav, tab bar for DJ, metric cards, honest empty blocks). No Tailwind added.
- **Removed:** `components/layout/DashboardShell.tsx` (replaced by layout + chrome). **Tests:** `tests/navActive.test.ts` for `lib/product/navActive.ts` (active link matching).

Staging reviewers should walk **`docs/LIVE_RUNTIME_MATRIX.md`** role rows after pulling Phase 11; automated `verify:live` expectations are unchanged.

## 12. NPM scripts reference

| Script | Purpose |
|--------|---------|
| `npm run typecheck` | TypeScript (`tsconfig.typecheck.json`) |
| `npm run lint` | ESLint (Next core-web-vitals) |
| `npm run test` | Vitest regression tests |
| `npm run build` | Production build |
| `npm run verify:migrations` | DB structural verification (objects exist) |
| `npm run verify:live` | **Live** JWT + RLS + RPC smoke (real Supabase; see §3b) |
| `npm run verify:auth-routing` | **Optional** HTTP smoke: post-login redirects + cookies + middleware (`APP_BASE_URL` + dev server) |
| `npm run seed:dev` | Dev users + chapters + memberships |

## 13. Assumptions (explicit)

- **Archived chapters:** The current transition graph does not allow leaving `archived` via `updateChapterStatus` (empty transition set). Unarchive would require a deliberate migration/product decision later.
- **E2E:** There is no Playwright/Cypress suite in-repo; `verify:live` narrows the gap for **RLS + RPC** but not for **middleware redirects** or **full UI flows** without `APP_BASE_URL` + manual browser steps.
- **TS vs Postgres:** Booking and finance transitions are enforced in SQL/RPCs and mirrored in `lib/domain/*` for UI and server validation. **`npm run verify:live`** proves JWT-scoped RLS for key roles; it does not prove every route handler or every policy branch.

## 15. What “staging-ready” means

- Migrations applied (`verify:migrations` passes).
- Seed run (`seed:dev`) so matrix emails exist.
- `verify:live` passes against that project (or document why not: e.g. no service role in CI).
- Manual rows in **`docs/LIVE_RUNTIME_MATRIX.md`** completed for UI and API session checks that scripts skip.

## 16. What is still not CI-proven

- Full authenticated **HTTP** API matrix (would need session cookies or Playwright).
- **Multi-role** same-user scenarios (DJ + chapter_manager) unless exercised manually.
- **Lifecycle policy apply** outcomes vs chapter `status` (manual §9).
- **Successful** `record_finance_payment_atomic` and **successful** `booking_hq_approve_with_commission_atomic` happy paths (scripts intentionally use **invalid** inputs to avoid mutating dev data unexpectedly — run manual finance/booking steps for success paths).

## 14. Environment variables by subsystem

| Subsystem | Required vars |
|-----------|-----------------|
| App (all routes) | `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| `npm run seed:dev` | `SUPABASE_SERVICE_ROLE_KEY` (server-only) |
| `npm run verify:migrations` | `DATABASE_URL` |
| Fee finance + bookings + DJ | same as app—no additional env keys for Phase 8 |
