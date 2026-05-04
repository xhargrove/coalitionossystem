# Coalition OS — engineer handoff

Use this file as the **entry point** for a new owner. Deep procedures remain in the linked docs.

## Read first

1. [`DEV_READINESS.md`](./DEV_READINESS.md) — env vars, migrations, seeds, phase behavior, intentional non-goals.
2. [`LIVE_RUNTIME_MATRIX.md`](./LIVE_RUNTIME_MATRIX.md) — manual role × surface sign-off (not replaced by CI).
3. [`AUTH_VERIFICATION_MATRIX.md`](./AUTH_VERIFICATION_MATRIX.md) — cookies, redirects, OAuth/`next` caveats.
4. [`XCODE_ATTACH_READINESS.md`](./XCODE_ATTACH_READINESS.md) — **no native repo today**; how Xcode fits (usually: it does not).

## Repo shape

- **Stack:** Next.js 14 (App Router) + React 18 + TypeScript + Supabase (Postgres, RLS, RPCs).
- **App:** `app/` (pages + `app/api/**` route handlers), `middleware.ts`.
- **Domain / server:** `lib/domain/*`, `lib/server/*`, `lib/auth/*`, `lib/validation/*`.
- **Database:** `supabase/migrations/*.sql` (apply in order or `supabase db push`).

### Supabase CLI: “Remote migration versions not found in local migrations directory”

That means **Supabase’s `schema_migrations` (or equivalent) table on the linked project lists version IDs that do not exist as files under `supabase/migrations/` in this clone** — often another machine applied ad-hoc migrations, or migrations were deleted locally after they ran on remote.

**Effect:** `supabase db push` refuses to run, so newer **repo** migrations (for example `20260416200000_public_networks_rls.sql`) may never apply → `npm run verify:migrations` can fail (e.g. missing RLS on `public.networks`).

**If this is a disposable dev project** and you accept dropping those remote-only history rows (the CLI does not automatically undo their SQL):

Run each command on its **own line** (do not paste `repair`, `db push`, and `npm` concatenated — the shell will treat `20260419215307supabase` as a bogus migration version).

```bash
supabase migration repair --status reverted 20260419214012 20260419215307
supabase db push --debug
npm run verify:migrations
```

Replace the version numbers with whatever the CLI prints for your project.

**If `db push` fails** with a long SQL echo and only “Try rerunning with `--debug`”: scroll **up** to the **first** `ERROR:` / `FATAL:` line (the bottom of the terminal is often only the tail of the migration SQL). Or run `supabase db push --debug 2>&1 | tee /tmp/push.log` and `grep -n ERROR /tmp/push.log`.

Failures inside `20260416180000_bookings_commissions.sql` block **later** migrations such as `20260416200000_public_networks_rls.sql`, which is why `verify:migrations` may still report missing RLS on `public.networks`.

**Note:** That migration file must define a valid FK for `bookings.created_by_user_id` (PostgreSQL rejects `NOT NULL` columns with `ON DELETE SET NULL`). The repo uses `ON DELETE RESTRICT` for that column.

**Note:** In `20260416180000_bookings_commissions.sql`, triggers use `EXECUTE PROCEDURE …()` for compatibility with Postgres **before 14** (`EXECUTE FUNCTION` can error with “syntax error at or near FUNCTION”). Older migrations are left unchanged to avoid checksum drift on databases that already applied them.

If push still fails, capture the **first** `ERROR:` line — the CLI often prints a long SQL tail without repeating the message at the bottom.

**If you already marked an older checksum of `20260416180000` as applied** on remote, editing the file locally will cause checksum mismatch — use `supabase migration repair` / `db pull` per Supabase docs, or apply a corrective SQL migration only after coordinating with your team. Use `supabase migration list` to compare local vs remote.

**If those migrations mattered:** recover their SQL from backup / teammate / `supabase db pull` (advanced), add matching files under `supabase/migrations/` with the **exact** version prefixes, then reconcile — do **not** run `repair` on production without knowing what changed.

## Runtime environment (summary)

| Variable | App runtime | Scripts |
|----------|-------------|---------|
| `SUPABASE_URL` | Required | `seed:dev`, `verify:live`, `verify:auth-routing` |
| `SUPABASE_ANON_KEY` | Required (real key; not placeholder) | Same |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional for app | **Required** for `seed:dev`; **recommended** for full `verify:live` fixtures |
| `DATABASE_URL` | **Not** used by Next.js | **Required** for `verify:migrations` (Postgres URI; pooler URI often works better than raw `db.*.supabase.co` on IPv4-only networks) |
| `APP_BASE_URL` | Optional | Set to `http://localhost:3000` + run `npm run dev` to enable `verify:auth-routing` and the extra `verify:live` middleware probe |

Strict server env parsing: `lib/validation/env.ts` (`getEnv()`). Readiness snapshot (non-throwing): `lib/validation/readiness.ts`.

## Quality gate (local)

Run from repository root:

```bash
npm install
npm run typecheck
npm run lint
npm run test
npm run build
```

With `.env` (or `.env.local` merged into your shell for scripts that use `--env-file=.env`):

```bash
npm run verify:migrations   # needs DATABASE_URL; fails if DB is behind repo migrations
npm run verify:live         # needs real Supabase + seeded dev users; optional service role for deterministic fixtures
npm run verify:auth-routing # needs APP_BASE_URL + dev server for full run (otherwise SKIP)
```

**Interpreting `verify:migrations` failure:** Any `FAIL: <label>` means the connected database does not match what this revision of the repo expects. Apply all migrations in `supabase/migrations/` to that database, then re-run. The script prints a short hint after the first failure.

**Interpreting `verify:live`:** Success proves JWT-scoped RLS/RPC paths exercised by the script; it does **not** replace the live matrix or browser OAuth flows — see `DEV_READINESS.md` §16.

## Product constraints (do not regress without explicit scope)

- HQ-driven lifecycle policy remains the source of truth for restriction transitions (no background automation in-repo).
- DJ-visible notes vs `booking_internal_notes` boundaries (Phase 9).
- Phase 9 decline → replacement participant model (`superseded`, replacement RPCs).
- No mock “happy product” surfaces where real data is missing — see `DEV_READINESS.md` §17.

## Xcode / iOS

There is **no** `.xcodeproj`, Capacitor, Expo, React Native, or Tauri in this repository. Coalition OS is a **server-rendered web application**. See [`XCODE_ATTACH_READINESS.md`](./XCODE_ATTACH_READINESS.md) for options if you need an iOS shell.

## Staging-ready checklist (short)

- Migrations applied; `npm run verify:migrations` passes.
- `npm run seed:dev` on non-production environments as needed.
- `npm run verify:live` passes against that project (document skips if service role unavailable).
- Manual rows in `LIVE_RUNTIME_MATRIX.md` completed for release scope.
