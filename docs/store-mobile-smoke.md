# Ecommerce store desk — local smoke (best practice)

## One-time (this machine)

1. **Backup** (before any SQL): `make db-backup` or `bash scripts/db-backup.sh`
2. **Roles migration** (additive only):
   ```bash
   psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_store_mobile_roles.sql
   ```
3. **Restart API** after migration: `pnpm dev:api`

## Daily dev

| Step | Command |
|------|---------|
| API | `pnpm dev:api` → `http://localhost:3000` |
| Mobile | `pnpm android:attach` or `pnpm android:run` |
| Ecom login | ECOMMERCE industry + tenant MPIN (same as web store admin) |

After login, app opens **`StoreDeskRoot`** (role tabs from JWT).

## Roles

Assign on tenant in DB / web team:

| Role code | Mobile experience |
|-----------|-------------------|
| `TENANT_ADMIN` | Owner — all tabs |
| `STORE_OPERATIONS` | Orders + shipping + COD |
| `FULFILLMENT` | Pack queue only |
| `ACCOUNTANT` | GSTR-1 only |

**Re-login** after role changes (JWT permissions).

## Real Nish Crafts catalog (production data on Mac)

Local seed has ~10 demo products. For **live server items** in the store desk app:

1. **Backup** local DB: `bash scripts/db-backup.sh`
2. **Download prod DB → local** (replaces entire local `gumasta` DB):
   ```bash
   bash scripts/nishcrafts-prod-dump-restore-local.sh
   ```
   Needs `~/.ssh/coolify` and server access. Re-use a dump:
   ```bash
   bash scripts/nishcrafts-prod-dump-restore-local.sh --from-dump backups/postgres/nishcrafts-prod-....sql.gz
   ```
3. **`pnpm dev:api`** — restart after restore; **re-login** on phone (production MPIN).
4. **`apps/mobile/.env`**: `EXPO_PUBLIC_STORE_SLUG=nishcrafts`, `EXPO_PUBLIC_API_USE_LAN=true`, `EXPO_PUBLIC_API_HOST=<Mac LAN IP>` (same Wi‑Fi as phone). Or USB/wireless adb: `EXPO_PUBLIC_ANDROID_ADB_REVERSE=true` + `pnpm android:reverse`.
5. Do **not** set `EXPO_PUBLIC_STORE_SAMPLE=true` — that forces fake bouquet demo items.

If Products shows 0 items or a toast error, the phone cannot reach `http://<Mac>:3000` — fix IP or adb reverse.

## Demo UI (no API)

`apps/mobile/.env`: `EXPO_PUBLIC_STORE_SAMPLE=true` — sample catalog + MPIN **2580** for demo accounts in code.

## Production APK

Uses `api.gumasta.amoghnya.in` — run migration on **production DB** separately before field rollout; never use wipe scripts.
