# Manufacturing finance — local test first, then production deploy

> **Status (Sep 2026):** Deploy to `cofoods.amoghnya.in` **only after local testing is complete.**  
> Do not run production migrations or rebuild until the local checklist below passes.

---

## Local testing checklist

Run locally: API `http://localhost:3000`, Web `http://localhost:3100`.

### DB (local)

If finance tables are missing locally:

```bash
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_manufacture_finance_extensions.sql
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_scheme_free_variant.sql
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_scheme_reward_gst.sql
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_free_item_schemes.sql
psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_tank_lot_fg_link.sql
pnpm --filter @gumasta/database db:generate
pnpm --filter @gumasta/database build
```

### Features to verify

| # | Area | URL / action | Pass? |
|---|------|----------------|-------|
| 1 | Finance settings | `/manufacturing/settings/finance` — **Free qty schemes** tab + **Reward schemes (₹)** tab (VALUE_TARGET, QTY_TARGET) | |
| 2 | Partner finance | `/manufacturing/partners` — dealer/distributor, interest slab on B2B customer | |
| 3 | New sale — due banner | `/manufacturing/sales/new` — select customer → due balance, overdue, credit notes | |
| 4 | Free qty scheme | Finance → Free qty schemes: buy product (all variants), free same/other SKU, buy/free qty. New sale → free lines at ₹0 on save | |
| 4b | GST reports | `/manufacturing/gst` — GSTR-1 / GSTR-2 / GSTR-3B + CSV export | |
| 5 | Credit note auto-apply | Bill save with open CN → checkbox applies CN to bill | |
| 6 | Due receivables report | `/manufacturing/reports/receivables` — date, customer, state, district, area filters + CSV | |
| 7 | Interest (optional) | Finance settings → run interest / ledger shows `INTEREST_CHARGE` | |
| 8 | Waste + tank FG link | Waste page shows production wastage; processing/packing FG filter | |
| 9 | Print | Supply bill / GST invoice — logo, stamp, signature load | |

### Local commands

```bash
# From repo root
pnpm --filter @gumasta/api dev    # or npm run dev in apps/api
pnpm --filter @gumasta/web dev    # port 3100
```

---

## Production deploy (after local pass)

**Server:** `root@168.144.69.31` · app path `/opt/gumasta` · site `https://cofoods.amoghnya.in`

### 1. Push / rsync code

Use your usual flow (rsync to `/opt/gumasta` or git pull on server).

### 2. Safe migration check (manufacturing only)

```bash
cd /opt/gumasta
# Read-only — lists ✓ applied / ○ pending (exit 2 if pending)
bash scripts/mfg-prod-migrate.sh --check

# Apply only pending SQL (idempotent — IF NOT EXISTS)
bash scripts/mfg-prod-migrate.sh --apply
```

Migrations tracked (in order):

| File | Feature |
|------|---------|
| `manual_manufacture_finance_extensions.sql` | Interest slabs, schemes, credit notes |
| `manual_scheme_free_variant.sql` | Free item variants |
| `manual_scheme_reward_gst.sql` | Scheme reward GST |
| `manual_free_item_schemes.sql` | Buy-X-get-Y |
| `manual_tank_lot_fg_link.sql` | Tank → FG link |
| `manual_collect_approve_permission.sql` | Collect approval RBAC |
| `manual_gate_pass_exit.sql` | Gate pass exit photo |
| `manual_cash_discount_slabs.sql` | Early payment discount |
| `manual_interest_tiers_settlement.sql` | Tiered interest + settlement |
| `manual_purchase_gst_architecture.sql` | Purchase GST register |
| `manual_scheme_reward_auto_apply.sql` | **DATA** ledger recalc |
| `manual_po_grn_purchase_ledger.sql` | **DATA** remove PO estimate rows |

Applied migrations are logged in `manufacture._sql_migrations`.

### 3. Build and restart (manufacturing-only, no re-seed)

```bash
cd /opt/gumasta
bash scripts/mfg-prod-deploy.sh
# Or skip migrations if already applied:
# bash scripts/mfg-prod-deploy.sh --skip-migrate
```

**Do not** use `infrastructure/coolify/server-deploy.sh` for routine mfg updates — it re-runs full DB seed.

Manual alternative:

```bash
docker compose -f docker-compose.prod.yml build api web --no-cache
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml --profile init run --rm db-push
```

### 4. Smoke test on production

| URL | Expect |
|-----|--------|
| `/manufacturing/settings/finance` | Interest tiers + cash discount slabs |
| `/manufacturing/gst` | GSTR reports + GST portal OTP card |
| `/manufacturing/ledger` | Interest settlement banner |
| `/manufacturing/reports/receivables` | Report + filters |
| `/manufacturing/sales/new` | Customer → due balance banner |

Hard refresh: `Ctrl+Shift+R` (or clear CDN cache if used).

### 5. Rollback note

Finance migration adds columns/tables only (no destructive drops). If UI breaks, revert web/api images; DB changes can stay.

---

## Quick reference — what was added

- **Free qty:** `BUY_X_GET_Y` schemes (not a product field)
- **Due report:** receivables with state / district / area filters
- **Interest:** slabs + per-partner assignment → ledger
- **Dealer schemes:** VALUE_TARGET / QTY_TARGET → commercial credit notes on next bill
- **Nav:** “Due receivables” under manufacturing sidebar
