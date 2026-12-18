# DryTuch Web — Shop + Admin

One Next.js app for the public storefront and ecommerce admin panel.

## Run

```bash
# from repo root
pnpm install
pnpm --filter @gumasta/web dev
```

Open:

- Shop: http://localhost:3100
- Admin: http://localhost:3100/admin/login

API must be running (default `http://localhost:3000`):

```bash
pnpm dev:api    # :3000
pnpm dev:web    # :3100 — use this URL for admin, not :3000
```

## Nish Crafts (local admin)

In `apps/web/.env` set `NEXT_PUBLIC_STORE_SLUG=nishcrafts` (already in repo for Nish work).

One-time on your Mac DB (uses root `.env` `DATABASE_URL`):

```bash
set -a && source .env && set +a
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_store_payment_gateway.sql
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_store_mobile_roles.sql
pnpm --filter @gumasta/database db:seed-nish-crafts
```

Then open **http://localhost:3100/admin/login** (hard refresh after env changes).

| | |
|---|---|
| Mobile | `9182859932` |
| MPIN | `1947` |
| Email | `nishcrafts@gmail.com` / `Store@1947` |

If login says invalid credentials, re-run `db:seed-nish-crafts` (updates MPIN for that tenant only).

## Env

Copy [`apps/web/.env.example`](.env.example):

```
NEXT_PUBLIC_API_URL=http://localhost:3000
API_PROXY_TARGET=http://127.0.0.1:3000
NEXT_PUBLIC_STORE_SLUG=drytuch
# Nish Crafts local: NEXT_PUBLIC_STORE_SLUG=nishcrafts
```

Production:

```
NEXT_PUBLIC_API_URL=https://api.drytuch.com
NEXT_PUBLIC_STORE_SLUG=drytuch
```

## Demo admin

- Mobile: `9100100005`
- MPIN: `1005`

## Scripts

```bash
pnpm --filter @gumasta/web build
pnpm --filter @gumasta/web start
pnpm dev:web   # from monorepo root
```
