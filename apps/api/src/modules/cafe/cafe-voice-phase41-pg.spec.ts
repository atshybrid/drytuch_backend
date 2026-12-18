/**
 * Optional PostgreSQL integration tests for Cafe voice Phase 4 / 4.1.
 *
 * Run against staging/local Postgres after manual migrations:
 *   CAFE_VOICE_PG_TEST=1 \
 *   CAFE_VOICE_PG_TENANT_ID=<uuid> \
 *   CAFE_VOICE_PG_USER_ID=<uuid> \
 *   DATABASE_URL=postgresql://... \
 *   pnpm test:voice:pg
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PrismaClient, CafeOrderType } from '@prisma/client';
import { CafeVoiceCheckoutService } from './cafe-voice-checkout.service';
import { CafeOrderService } from './cafe-order.service';
import { CafeVoiceBillingService } from './cafe-voice-billing.service';
import { CafeCashService } from './cafe-cash.service';
import { CafeVoiceMenuSearchService } from './cafe-voice-menu-search.service';
import { CafeVoiceCommandAction } from './dto/cafe-voice.dto';

const enabled =
  process.env.CAFE_VOICE_PG_TEST === '1' &&
  Boolean(process.env.DATABASE_URL?.trim()) &&
  Boolean(process.env.CAFE_VOICE_PG_TENANT_ID?.trim()) &&
  Boolean(process.env.CAFE_VOICE_PG_USER_ID?.trim());

const tenantId = process.env.CAFE_VOICE_PG_TENANT_ID ?? '';
const userId = process.env.CAFE_VOICE_PG_USER_ID ?? '';

/** Fails fast when DB is behind repo Prisma (not a voice migration bug). */
async function assertBaseSchemaParity(prisma: PrismaClient): Promise<void> {
  const rows = await prisma.$queryRaw<Array<{ n: number }>>`
    SELECT COUNT(*)::int AS n FROM information_schema.columns
    WHERE table_schema = 'cafe'
      AND table_name = 'cafe_settings'
      AND column_name IN ('venue_type', 'auto_kot_on_order', 'print_style')`;
  const found = rows[0]?.n ?? 0;
  assert.equal(
    found,
    3,
    'Staging DB is not in sync with Prisma schema (cafe.cafe_settings missing columns). ' +
      'Apply full base migrations / db sync for this environment BEFORE manual_cafe_voice_phase4*.sql, ' +
      'then prisma generate + validate.',
  );
}

async function migrationTablesExist(prisma: PrismaClient): Promise<boolean> {
  const [fin, settle, col] = await Promise.all([
    prisma.$queryRaw<Array<{ reg: string | null }>>`
      SELECT to_regclass('cafe.cafe_voice_finalize_receipts')::text AS reg`,
    prisma.$queryRaw<Array<{ reg: string | null }>>`
      SELECT to_regclass('cafe.cafe_order_settle_receipts')::text AS reg`,
    prisma.$queryRaw<Array<{ n: number }>>`
      SELECT COUNT(*)::int AS n FROM information_schema.columns
      WHERE table_schema = 'cafe'
        AND table_name = 'cafe_voice_cart_sessions'
        AND column_name = 'order_id'`,
  ]);
  return Boolean(fin[0]?.reg && settle[0]?.reg && (col[0]?.n ?? 0) === 1);
}

function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

async function ensureCounterOpen(cash: CafeCashService, tenant: string, user: string) {
  try {
    await cash.openCounter(tenant, user, { openingCash: 0, businessDate: todayIstDate() });
  } catch {
    // already open or pending — finalize will surface a clear error if not
  }
}

function skipSuite(name: string) {
  describe(name, () => {
    it('skipped — set CAFE_VOICE_PG_TEST=1, DATABASE_URL, CAFE_VOICE_PG_TENANT_ID, CAFE_VOICE_PG_USER_ID', () => {
      assert.ok(true);
    });
  });
}

if (!enabled) {
  skipSuite('cafe-voice-phase41-pg');
} else {
  describe('cafe-voice-phase41-pg', () => {
    const prisma = new PrismaClient();

    it('1 base Prisma schema parity (cafe core)', async () => {
      await assertBaseSchemaParity(prisma);
    });

    it('2 voice Phase 4 / 4.1 migration objects exist', async () => {
      const ok = await migrationTablesExist(prisma);
      assert.equal(ok, true, 'Apply manual_cafe_voice_phase4.sql and manual_cafe_voice_phase4_1.sql');
    });

    it('3 concurrent finalize — one order', async () => {
      const menuSearch = { bumpAliasUsage: () => undefined } as unknown as CafeVoiceMenuSearchService;
      const billing = new CafeVoiceBillingService(
        prisma as any,
        menuSearch,
        {} as any,
        { getTenantVoiceContext: async () => null } as any,
      );
      const cash = new CafeCashService(prisma as any, {} as any, {} as any);
      const orders = new CafeOrderService(prisma as any, {} as any, {} as any, cash);
      const checkout = new CafeVoiceCheckoutService(prisma as any, orders, cash);

      const session = await billing.createSession(tenantId, userId);
      const menu = await prisma.cafeMenuItem.findFirst({
        where: { tenantId, isActive: true, deletedAt: null },
      });
      assert.ok(menu, 'Need at least one active menu item for tenant');

      await ensureCounterOpen(cash, tenantId, userId);

      await billing.applyCommand(tenantId, userId, {
        sessionId: session.sessionId,
        commandId: `pg-cmd-${Date.now()}`,
        action: CafeVoiceCommandAction.ADD_ITEM,
        menuItemId: menu.id,
        quantity: 1,
      });

      const finalizeCommandId = `pg-fin-${Date.now()}`;
      const dto = { finalizeCommandId, orderType: CafeOrderType.TOKEN };
      const results = await Promise.all(
        Array.from({ length: 8 }, () =>
          checkout.finalize(tenantId, userId, session.sessionId, dto),
        ),
      );
      const orderIds = new Set(results.map((r) => r.orderId));
      assert.equal(orderIds.size, 1, 'expected exactly one CafeOrder from 8 concurrent finalize calls');
      const tokens = new Set(results.map((r) => r.tokenNo).filter(Boolean));
      assert.equal(tokens.size, 1, 'expected exactly one token from concurrent finalize');
      const onlyOrderId = [...orderIds][0]!;
      const kotCount = await prisma.cafeKot.count({ where: { tenantId, orderId: onlyOrderId } });
      const settings = await prisma.cafeSettings.findUnique({ where: { tenantId } });
      if (settings?.autoKotOnOrder) {
        assert.equal(kotCount, 1, 'autoKotOnOrder: expected one KOT set for the order');
      }
    });

    it('4 settle retry with same settleCommandId — one bill', async () => {
      const menuSearch = { bumpAliasUsage: () => undefined } as unknown as CafeVoiceMenuSearchService;
      const billing = new CafeVoiceBillingService(
        prisma as any,
        menuSearch,
        {} as any,
        { getTenantVoiceContext: async () => null } as any,
      );
      const cash = new CafeCashService(prisma as any, {} as any, {} as any);
      const orders = new CafeOrderService(prisma as any, {} as any, {} as any, cash);
      const checkout = new CafeVoiceCheckoutService(prisma as any, orders, cash);

      const session = await billing.createSession(tenantId, userId);
      const menu = await prisma.cafeMenuItem.findFirst({
        where: { tenantId, isActive: true, deletedAt: null },
      });
      assert.ok(menu);

      await ensureCounterOpen(cash, tenantId, userId);

      await billing.applyCommand(tenantId, userId, {
        sessionId: session.sessionId,
        commandId: `pg-cmd-settle-${Date.now()}`,
        action: CafeVoiceCommandAction.ADD_ITEM,
        menuItemId: menu.id,
        quantity: 1,
      });

      const fin = await checkout.finalize(tenantId, userId, session.sessionId, {
        finalizeCommandId: `pg-fin-settle-${Date.now()}`,
        orderType: CafeOrderType.TOKEN,
      });

      const settleCommandId = `pg-settle-${Date.now()}`;
      const body = { method: 'CASH', settleCommandId };
      const a = await checkout.settleSession(tenantId, userId, session.sessionId, body);
      const b = await checkout.settleSession(tenantId, userId, session.sessionId, body);
      assert.equal(a.bill?.id, b.bill?.id);
      assert.equal((b as { idempotentReplay?: boolean }).idempotentReplay, true);

      const billCount = await prisma.cafeBill.count({ where: { orderId: fin.orderId } });
      assert.equal(billCount, 1);
      const paymentCount = await prisma.cafePayment.count({
        where: { bill: { orderId: fin.orderId } },
      });
      assert.equal(paymentCount, 1);
    });

    it('5 cleanup hook disconnects', async () => {
      await prisma.$disconnect();
    });
  });
}
