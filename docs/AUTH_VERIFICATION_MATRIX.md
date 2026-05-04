# Auth routing + cookie continuity verification matrix

**Purpose:** Prove (or clearly scope) post-login behavior, HQ/chapter cross-redirects, cookie merging, OAuth `next` handling, and honest home-page banners. Complements **`npm run verify:live`** (JWT + RLS to PostgREST), which does **not** exercise Next.js cookie redirects.

**Legend**

| Proof | Meaning |
|-------|---------|
| **Auto (vitest)** | `npm run test` — pure functions, no network. |
| **Auto (HTTP smoke)** | `npm run verify:auth-routing` — needs **`npm run dev`** + `APP_BASE_URL` + seeded DB. |
| **Manual (browser)** | Human in Chrome/Firefox; required for OAuth PKCE end-to-end. |

---

## Seeded users (default password: `scripts/seed-constants.mjs` → `DEV_PASSWORD`)

| Shape | Example email | Active `memberships` row |
|-------|-----------------|---------------------------|
| HQ (any HQ role) | `dev+hq_admin@coalition.test` | yes |
| HQ (finance) | `dev+finance@coalition.test` | yes |
| Chapter operator | `dev+chapter_head@coalition.test` | yes |
| Chapter viewer | `dev+viewer@coalition.test` | yes |
| No usable membership | `dev+inactive_membership@coalition.test` | **no** active row (suspended) |

---

## Matrix (cases 1–11)

| # | Case | Actor / setup | Route entered | Expected redirect / response | Banner / message | Proof |
|---|------|---------------|---------------|-----------------------------|------------------|--------|
| 1 | HQ-only sign-in | `dev+hq_admin@coalition.test` | `POST /api/auth/sign-in` (form) | `302` → `/hq` (path) | none | Auto (HTTP), Manual |
| 2 | Chapter-only sign-in | `dev+chapter_head@coalition.test` | same | `302` → `/chapter` | none | Auto (HTTP), Manual |
| 3 | HQ + chapter memberships | e.g. `dev+super_admin@coalition.test` (HQ + chapter perms) | same | `302` → **`/hq`** | none | **Deterministic:** `resolvePostLoginRedirectPath` prefers **HQ first** (`findHqMembership` before `findChapterViewMembership`). Documented in `lib/auth/postLoginRedirect.ts`. | Auto (vitest) + Manual |
| 4 | HQ role **without** `dashboard.chapter.view` visits `/chapter` | `dev+finance@coalition.test` (session) | `GET /chapter` | `307`/`302` → `/hq` | none | **Not** `hq_admin`: HQ admin has `dashboard.chapter.view` and may legitimately render the chapter shell. Use **finance_admin** or **compliance_admin** (HQ role, no chapter dashboard perm). | Auto (HTTP), Manual |
| 5 | Chapter-only visits `/hq` | `dev+chapter_head@coalition.test` (session) | `GET /hq` | `307`/`302` → `/chapter` | none | Auto (HTTP), Manual |
| 6 | Auth, no active membership | `dev+inactive_membership@coalition.test` | `POST /api/auth/sign-in` | `302` → `/?signed_in=1&needs_membership=1` | Callout: **no active Coalition membership** | Auto (HTTP), Manual |
| 7 | Auth, memberships but no HQ/chapter dashboard scope | Synthetic: memberships exist where **no** row is HQ and **no** row has `dashboard.chapter.view` (not representable by current seeded roles — see below) | sign-in or layout | `/?signed_in=1&needs_scope=1` | Callout: **no HQ or chapter dashboard permission matched** | Auto (vitest) for resolver; **live** only if DB role is contrived | 
| 8 | OAuth `next` safe | Session from magic link/OAuth (or mock: not covered) | `GET /auth/callback?code=…&next=/hq/bookings` | Redirect includes **`/hq/bookings`** when code exchange succeeds | n/a | **Manual (browser)** for real OAuth; logic covered by **vitest** for `isSafeInternalNextPath` + callback composition |
| 9 | OAuth `next` unsafe | — | `next=https://evil.test` or `next=//evil.com` | **Ignored**; destination = `resolvePostLoginRedirectPath(ctx)` | n/a | Auto (vitest); Manual for full callback |
| 10 | Session continuity after redirect | Any seeded user | Sign-in → follow `Location` → `GET` final URL | Final page **200** on `/hq` or `/chapter`; **not** bounced to `/` by middleware | none | Auto (HTTP) |
| 11 | Cookie multi-pass merge | Implementation | `setAll` called twice with different cookie names | Both names present on response | n/a | Auto (vitest) `mergeCookieSets` |

**Case 7 note:** All current `ROLE` values that appear on normal chapter memberships include `dashboard.chapter.view` or are HQ roles. `needs_scope` is still returned by `resolvePostLoginRedirectPath` for malformed/future role data; Vitest uses a non-`Role` string cast to prove the branch.

---

## Pass / fail criteria

**Pass**

- Sign-in no longer **looks** like sign-out: user with valid HQ or chapter dashboard membership lands on `/hq` or `/chapter` with **200**, not dumped to `/` without banner explanation.
- Cross-redirects (4)(5) send users to the correct shell.
- `needs_membership` and `needs_*_scope` show **explicit** callouts on `/` (`app/page.tsx`).
- Vitest + build green; optional `verify:auth-routing` green when dev server runs.

**Fail**

- Valid operator lands on `/` without query flags.
- Middleware drops session on first authenticated navigation after sign-in (would show as case 10 failure in HTTP smoke).
- Unsafe `next` is honored (open redirect).

---

## What remains manual

- **Full OAuth / magic link** with real email and Supabase redirect URL configuration.
- **Production** cookie `Secure` / `SameSite` behavior (localhost differs from HTTPS).

---

## Commands

```bash
npm run test              # merge + redirect + safe-next regression
npm run verify:auth-routing   # HTTP smoke (requires dev server + APP_BASE_URL)
```

See also: `docs/DEV_READINESS.md` §5.
