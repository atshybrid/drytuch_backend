# Cafe voice billing — Phase 4 / 4.1 (staging gate)

**Status:** Phase 4 / 4.1 are **code-complete**; production lock requires **staging evidence** only.

## Gate (do not skip)

```text
Base Prisma schema/migrations synchronized on staging DB
        ↓
manual_cafe_voice_phase4.sql
        ↓
manual_cafe_voice_phase4_1.sql
        ↓
prisma generate + prisma validate
        ↓
pnpm test:voice:pg  (staging DATABASE_URL + staging tenant/user only)
        ↓
Real-device smoke (checkout, timeout/retry, print)
        ↓
Phase 4 production lock
```

Do **not** treat `cafe_settings.venue_type` (or similar) errors during PG tests as voice bugs — they mean the **environment DB is behind the repo Prisma schema**. Do not bypass; sync the base schema first.

Use **staging-only** `CAFE_VOICE_PG_TENANT_ID` and `CAFE_VOICE_PG_USER_ID` (never copy IDs from another environment).

## Voice SQL apply order

After base schema is current:

1. `manual_cafe_voice_billing.sql`
2. `manual_cafe_voice_phase2.sql`
3. `manual_cafe_voice_phase4.sql`
4. `manual_cafe_voice_phase4_1.sql` (settlement idempotency: `cafe_order_settle_receipts`)

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/database/prisma/migrations/manual_cafe_voice_phase4.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/database/prisma/migrations/manual_cafe_voice_phase4_1.sql

cd packages/database && pnpm prisma generate && pnpm prisma validate
```

## PostgreSQL integration tests

```bash
cd apps/api
CAFE_VOICE_PG_TEST=1 \
DATABASE_URL='postgresql://...' \
CAFE_VOICE_PG_TENANT_ID='<staging-cafe-tenant-uuid>' \
CAFE_VOICE_PG_USER_ID='<staging-biller-user-uuid>' \
pnpm test:voice:pg
```

**Expected evidence:**

| Check | Expected |
|--------|----------|
| Schema parity preflight | pass |
| Voice migration objects | pass |
| 8× concurrent finalize | 1 `CafeOrder`, 1 token |
| Auto-KOT enabled | 1 KOT set |
| Settle retry (same `settleCommandId`) | 1 bill, 1 payment, `idempotentReplay: true` |

Unit harness (no DB): `cd apps/api && pnpm test:voice` (92 tests).

## Manual device smoke (staging)

```text
Voice → Checkout → Finalize → Payment
        → simulate timeout → retry same settleCommandId
        → ONE payment → print
```

Also verify: reopen after finalize, counter closed (no order), price change uses DB price, manual Cafe billing unchanged.

## Phase 5

Start only after this gate is green. Phase 5 = biller speaker verification / background speech rejection — separate layer above VAD, without changing billing/payment core.
