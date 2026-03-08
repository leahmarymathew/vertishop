# VertiShop

A multi-merchant video commerce platform — shop products through a TikTok-style vertical video feed. Independent merchants upload short-form product videos; customers discover, like, and purchase without leaving the feed.

```
┌─────────────────────────────────────────────────────────────────┐
│                        VertiShop Architecture                   │
│                                                                 │
│   ┌──────────────────┐                                          │
│   │   PWA / Browser  │  Service Worker (cache-first static,    │
│   │   (React 19)     │  network-first API, background sync)    │
│   └────────┬─────────┘                                          │
│            │ HTTPS                                              │
│   ┌────────▼─────────────────────────────────────────────────┐  │
│   │           Next.js 15 App Router (Node 20)                │  │
│   │                                                          │  │
│   │  /                 — VideoFeed (RSC + Client)            │  │
│   │  /api/feed         — Paginated feed with cursor          │  │
│   │  /api/products     — Product CRUD                        │  │
│   │  /api/stripe/*     — Connect onboarding + webhooks       │  │
│   │  /admin/*          — Protected merchant/order dashboard  │  │
│   └──────┬──────────────────────┬──────────────────┬─────────┘  │
│          │                      │                  │             │
│   ┌──────▼──────┐    ┌──────────▼────────┐  ┌─────▼──────────┐ │
│   │  Supabase   │    │  PostgreSQL 16 +  │  │ Stripe Connect │ │
│   │  Auth +     │    │  Drizzle ORM      │  │ Webhooks +     │ │
│   │  Realtime   │    │  (merchants,      │  │ Transfers      │ │
│   │  (live feed │    │   products,       │  │                │ │
│   │   inserts)  │    │   orders,         │  └────────────────┘ │
│   └─────────────┘    │   payouts,        │                     │
│                      │   videos)         │                     │
│                      └───────────────────┘                     │
└─────────────────────────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, PPR) |
| UI | React 19, Tailwind CSS v4 |
| Language | TypeScript 5 (strict) |
| Database | PostgreSQL 16 via Supabase |
| ORM | Drizzle ORM |
| Auth / Realtime | Supabase (SSR pattern) |
| Payments | Stripe Connect (Express accounts) |
| Containerization | Docker (node:20-alpine, multi-stage) |
| CI/CD | GitHub Actions → GHCR → VPS |
| PWA | Custom Service Worker (cache-first + background sync) |

## Features

- **Vertical video feed** — infinite scroll with snap scrolling, IntersectionObserver auto-play, real-time new video notifications via Supabase
- **Stripe Connect** — merchants onboard with Express accounts; platform fee is split automatically on each payment
- **Optimistic UI** — like counts update instantly using React 19's `useOptimistic`
- **Product drawer** — swipe-up drawer with variant selection (color/size swatches) and inventory awareness
- **Admin dashboard** — server-rendered tables for products, merchants, and orders with Drizzle aggregate queries
- **PWA** — installable, works offline for browsed content, background sync for cart actions
- **Docker** — multi-stage build keeps final image lean; non-root user for security
- **Type-safe** — Drizzle infers all types from schema; Zod validates all API inputs

## Local Setup

```bash
# 1. Clone the repo
git clone https://github.com/your-org/vertishop.git
cd vertishop

# 2. Copy environment variables and fill in values
cp .env.example .env.local

# 3. Start local database (or point DATABASE_URL at Supabase)
docker compose up db -d

# 4. Install dependencies
npm install

# 5. Run database migrations
npm run db:migrate

# 6. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server only) |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_live_` or `sk_test_`) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_`) |
| `NEXT_PUBLIC_APP_URL` | Public URL of the app (for Stripe return URLs) |

See [`.env.example`](.env.example) for full details.

## Deployment

The GitHub Actions workflow (`.github/workflows/deploy.yml`) runs on every push to `main`:

1. **Lint** — ESLint check
2. **Build & Push** — builds the Docker image with build-time `NEXT_PUBLIC_*` args, pushes to GHCR tagged with commit SHA and `latest`
3. **Deploy** — SSH into VPS, pulls the new image, stops the old container, starts a new one with runtime secrets injected via environment variables

Required GitHub secrets: `GHCR_TOKEN`, `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_URL`.

## Database

Drizzle ORM with three migration files:

| Migration | Tables |
|---|---|
| `0001_initial_merchants.sql` | `merchants` |
| `0002_products_catalog.sql` | `products`, `variants`, `videos` |
| `0003_orders_payouts.sql` | `orders`, `order_items`, `payouts` |

```bash
npm run db:generate   # generate migration from schema changes
npm run db:migrate    # apply pending migrations
npm run db:studio     # open Drizzle Studio UI
```

## License

MIT
