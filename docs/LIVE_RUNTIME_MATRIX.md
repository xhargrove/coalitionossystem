# Live runtime validation matrix (real Supabase JWT + RLS)

Use this with a **staging or dev** Supabase project after `supabase db push`, `npm run seed:dev`, and (for automated DB checks) `SUPABASE_SERVICE_ROLE_KEY` so `npm run verify:live` can upsert the deterministic booking fixture.

**Legend**

- **Auto (script)** — covered by `npm run verify:live` (JWT + PostgREST; real `auth.uid()`).
- **Manual (browser)** — session cookies + UI or DevTools; not replaced by the script.
- **Manual (API)** — `curl`/fetch with session cookie from a logged-in browser, or Route Handler tests later.

## Roles / sessions

| Role / session | Seed email (default password in `scripts/seed-constants.mjs`) | Notes |
|----------------|----------------------------------------------------------------|--------|
| Unauthenticated | — | No cookies / no Bearer token. |
| `super_admin` | `dev+super_admin@coalition.test` | HQ-wide. |
| `hq_admin` | `dev+hq_admin@coalition.test` | HQ bookings write/read in DB. |
| `finance_admin` | `dev+finance@coalition.test` | Finance HQ; **no** bookings HQ read in RLS. |
| `compliance_admin` | `dev+compliance@coalition.test` | HQ role but **no** bookings HQ read (same RLS as finance for bookings). |
| `chapter_head` | `dev+chapter_head@coalition.test` | `DEV_CHAPTER_ACTIVE_ID` chapter. |
| `chapter_manager` | `dev+chapter_manager@coalition.test` | Same chapter (use for dual-role scenarios with DJ — add DJ membership manually if needed). |
| `dj` | `dev+dj@coalition.test` | Assigned-only booking reads when `role = dj` only. |
| `viewer` | `dev+viewer@coalition.test` | Chapter member, non-operator. |
| Wrong chapter | `dev+viewer_restricted@coalition.test` | Membership on `DEV_CHAPTER_RESTRICTED_ID`, not active chapter. |
| Inactive membership | `dev+inactive_membership@coalition.test` | `viewer` + **suspended** on active chapter. |
| Dual-role | — | e.g. same user: `chapter_manager` + `dj` on one chapter — validate each route’s scope; not auto-tested in v1 script. |

## Proof areas (what to verify)

### 1. Protected route behavior

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `GET /hq/...` without session | Redirect to `/` | Manual (browser) |
| `GET /chapter/...` without session | Redirect to `/` | Manual (browser) |
| `GET /api/hq/chapters` without session | `401` JSON | Auto if `APP_BASE_URL` set (optional) |
| `GET /api/chapter/bookings` without session | `401` | Auto if `APP_BASE_URL` set (optional) |

### 1b. Post-login routing + session cookies (sign-in → not “fake sign-out”)

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `hq_admin` / `chapter_head` password sign-in landing | `/hq` / `/chapter` respectively | **Auto** `npm run verify:auth-routing` (needs dev server + `APP_BASE_URL`) |
| `finance_admin` sign-in landing | `/hq` (HQ role; `resolvePostLoginRedirectPath` prefers HQ) | **Auto** `verify:auth-routing` |
| No active membership (`dev+inactive_membership@coalition.test`) | `/?signed_in=1&needs_membership=1` | **Auto** `verify:auth-routing` |
| `finance_admin` visits `/chapter` | Redirect to `/hq` (no `dashboard.chapter.view`) | **Auto** `verify:auth-routing` |
| `chapter_head` visits `/hq` | Redirect to `/chapter` | **Auto** `verify:auth-routing` |
| Session after sign-in on protected API | `GET /api/hq/chapters` with cookie **not** `401` | **Auto** `verify:auth-routing` |
| `mergeCookieSets` / `resolvePostLoginRedirectPath` / safe `next` | Matches `lib/auth/*` | **Auto** Vitest `tests/authRouting.test.ts` |
| OAuth / magic link + `next=` | Browser + Supabase redirect URL config | **Manual** — see **`docs/AUTH_VERIFICATION_MATRIX.md`** |

**Important:** `hq_admin` has `dashboard.chapter.view`; a user with both HQ and chapter memberships may **stay on `/chapter`** when navigating there by design. For “HQ without chapter shell” cross-redirect proof, use **finance** or **compliance** seeded users.

### 2. HQ vs chapter API boundaries

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `hq_admin` `GET /api/hq/chapters` | `200` when permitted | Manual (browser session) |
| `finance_admin` `GET /api/hq/chapters` | `403` (no `chapter.manage`) | Manual |
| `chapter_head` cannot call HQ-only routes | `403` / honest error | Manual |

### 3. Finance visibility boundaries

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `finance_admin` `SELECT` on `fee_obligations` (own project) | Sees rows RLS allows | Auto (script: read sample obligation id) |
| `finance_admin` `SELECT` on `bookings` for live-proof id | **No row** (not HQ bookings reader) | Auto |
| `chapter_head` reads chapter obligations | Sees own chapter | Auto (optional count ≥ 0) |

### 4. Lifecycle policy view / apply boundaries

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `finance_admin` evaluate/view vs apply | Evaluate allowed where RPC + app agree; **apply** denied in app | Manual (§9 in DEV_READINESS) |
| `hq_admin` apply | Allowed when policy rules allow | Manual |

### 5. Booking create / review / approval boundaries

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| Chapter creates draft | RLS + app | Manual / existing Phase 10 steps |
| `booking_hq_approve_with_commission_atomic` as non-HQ | `forbidden` | Auto (script: `chapter_head` RPC) |
| HQ approves with commission | Atomic success path | Manual |

### 6–7. DJ assigned-only booking + payout visibility

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `dj` without participant link to live-proof booking | **No** booking row | Auto |
| `chapter_head` same booking | Sees row | Auto |
| DJ portal pages | Only assigned gigs | Manual |

### 6b. Phase 9 — decline / replacement / notes / multi-chapter

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| After DJ **decline**, operator `GET replacement-queue` | Lists declined participant for chapter | Manual (API) |
| **Replacement** POST with new membership | Prior row `superseded`, new talent `pending_response`, audit events | Manual |
| DJ `SELECT` on `booking_internal_notes` | **Denied** by RLS (use SQL editor as DJ JWT) | Manual |
| DJ booking detail | Shows **DJ-visible** `bookings.notes` only | Manual |
| Multi-chapter DJ `/chapter/dj` | Picker or `?chapterId=` required | Manual |
| `finance_admin` replacement API | **403** | Manual |

### 8–9. Atomic RPC paths

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| `record_finance_payment_atomic` with invalid payload (e.g. empty allocations) | Error; **no** partial payment rows | Auto |
| `booking_hq_approve_with_commission_atomic` as non-writer | Error before mutation | Auto |

### 10–11. Chapter vs HQ row visibility + multi-role

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| User scoped to **wrong** chapter | No rows for other chapter’s booking | Auto (`viewer_restricted`) |
| Multi-role user | Per-route behavior; DJ list still assigned-only | Manual |

### 12. Blocked / forbidden honesty

| Check | Expected | Auto / manual |
|-------|-----------|---------------|
| HTTP status for unauthenticated API | `401` | Auto (optional `APP_BASE_URL`) |
| Permission denied in app | `403` + stable error shape | Manual |

### Phase 10 — explicit proof map (script vs manual)

| # | Role / area | Action | Expected | Proved by |
|---|-------------|--------|----------|-----------|
| P1 | (none) | `SELECT bookings` with anon key | 0 rows or RLS error | **Auto** `verify:live` |
| P2 | (none) | `GET /api/hq/chapters` | **401** JSON | **Auto** if `APP_BASE_URL` set |
| P3 | `hq_admin` | `SELECT bookings` filtered to fixture id | 1 row | **Auto** |
| P4 | `finance_admin` | same filter | **0** rows | **Auto** |
| P5 | `chapter_head` | same filter | 1 row | **Auto** |
| P6 | `dj` | same filter (no assignment to fixture) | **0** rows | **Auto** |
| P7 | `hq_admin` / `chapter_head` | `SELECT booking_internal_notes` for fixture | **1** row when fixture + Phase 9 migration | **Auto** |
| P8 | `dj` / `finance_admin` | `SELECT booking_internal_notes` for fixture | **0** rows | **Auto** |
| P9 | `finance_admin` | `booking_operator_notes_patch_atomic` | **Error** (forbidden) | **Auto** |
| P10 | `finance_admin` | `booking_replacement_assign_atomic` (invalid ids) | **Error** (forbidden / not found) | **Auto** |
| P11 | `chapter_head` | `booking_hq_approve_with_commission_atomic` | **Error** (HQ-only) | **Auto** |
| P12 | `finance_admin` | `record_finance_payment_atomic` empty allocations | **Error** | **Auto** |
| P13 | Multi-chapter DJ | `/chapter/dj` without `chapterId` | Picker or redirect | **Manual** (browser) |
| P14 | Operator | Decline → replacement **success** path | New participant + events | **Manual** (API/UI) |
| P15 | DJ | Booking detail shows only DJ-visible notes | No internal copy | **Manual** (browser) |

**Honesty rule:** Anything marked **Manual** is not replaced by the script; a green `verify:live` still means you must complete manual rows for full operational confidence.

## Interpretation

- **`verify:live` fails** — JWT login failed (wrong password / user missing), fixture upsert failed (run `seed:dev` + migrations through Phase 9), or RLS/regression detected. Fix before trusting staging.
- **Script passes, manual fails** — often **Next.js app layer** vs DB mismatch; debug route handlers and `loadUserContext` first.
- **All green (script)** — Strong evidence for **RLS + key RPC denial paths**; **browser redirects, full commission approval success, decline→replacement success, lifecycle UI** remain **manual** until E2E exists.
