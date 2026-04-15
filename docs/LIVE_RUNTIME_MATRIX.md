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

## Interpretation

- **`verify:live` fails** — JWT login failed (wrong password / user missing), fixture upsert failed (run `seed:dev`), or RLS/regression detected. Fix before trusting staging.
- **Script passes, manual fails** — often **Next.js app layer** vs DB mismatch; debug route handlers and `loadUserContext` first.
- **All green** — Strong evidence for **RLS + RPC error paths** covered by the script; **browser redirects, full commission approval, and lifecycle UI** remain manual until E2E exists.
