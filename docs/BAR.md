# Bar sales (QR + Stripe Connect)

Self-contained module: **not** part of booking gross, per-event fee retention, DJ ledger, or chapter finance obligations.

## Routes

| Audience | Path |
|----------|------|
| Customer | `/bar/[slug]` · `/bar/[slug]/success` · `/bar/[slug]/cancel` |
| Chapter | `/chapter/bar` · `/chapter/bar/orders` · `/chapter/bar/connect` · `/chapter/bar/connect/return` |
| HQ | `/hq/bar` |

## APIs (`/api/bar/...`)

- Public: `POST .../public/[venueSlug]/checkout`, `GET .../public/order-status?session_id=`
- Chapter (cookie session): `PATCH .../chapter/venue`, `POST .../chapter/menu`, `PATCH|DELETE .../chapter/menu/[itemId]`, `GET .../chapter/orders`, `PATCH .../chapter/orders/[orderId]/status`, `POST .../chapter/connect/start`, `POST .../chapter/connect/dashboard`
- HQ: `GET .../hq/snapshot`, `PATCH .../hq/chapters/[chapterId]/platform-fee`
- Webhooks: `POST .../webhooks/platform`, `POST .../webhooks/connect` (raw body + `Stripe-Signature`)

## Code

- Domain + server: `lib/bar/*` (no imports from booking/finance domain).
- UI: `components/bar/*`, `app/bar/*`, `app/chapter/bar/*`, `app/hq/bar/*`

## Environment

| Variable | Purpose |
|----------|---------|
| `STRIPE_SECRET_KEY` | Platform secret key |
| `STRIPE_PLATFORM_WEBHOOK_SECRET` | `account.updated` (and other platform events) |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | Connect endpoint (e.g. `checkout.session.completed` on connected accounts) |
| `NEXT_PUBLIC_APP_URL` | Optional; public base URL for Checkout redirect + Account Links (else `VERCEL_URL` or `http://localhost:3000`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for order creation, webhooks, Connect upserts |

## Local Stripe webhooks

With Stripe CLI, forward both endpoints to your dev server, e.g.:

```bash
stripe listen --forward-to localhost:3000/api/bar/webhooks/platform
# In another terminal, for Connect (or use --forward-connect-to if your CLI supports it)
stripe listen --forward-to localhost:3000/api/bar/webhooks/connect
```

Use the printed **signing secrets** for the two `STRIPE_*_WEBHOOK_SECRET` variables.
