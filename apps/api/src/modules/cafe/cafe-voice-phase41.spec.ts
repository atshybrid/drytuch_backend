import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import {
  CafeOrderStatus,
  CafeOrderType,
  CafeVoiceCartSessionStatus,
} from '@prisma/client';
import { CafeVoiceCheckoutService } from './cafe-voice-checkout.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';
const MENU_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const SESSION_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

/** Extends phase4 harness with settle receipt + idempotent settleOrder mock. */
function makeSettleHarness() {
  const settleReceipts = new Map<string, any>();
  const base = makeCheckoutHarnessInner();

  const settleKey = (orderId: string, cmd: string) => `${orderId}:${cmd}`;

  (base.ordersSvc as { settleOrder: (...args: unknown[]) => Promise<unknown> }).settleOrder = async (
    _t: string,
    orderId: string,
    dto: { method: string; reference?: string; settleCommandId?: string },
  ) => {
    if (dto.settleCommandId) {
      const hit = settleReceipts.get(settleKey(orderId, dto.settleCommandId));
      if (hit) return { ...hit, idempotentReplay: true };
    }
    const order = base.orders.get(orderId);
    if (!order) throw new Error('missing order');
    if (order.status === CafeOrderStatus.BILLED) {
      if (dto.settleCommandId) {
        const bill = order.bill ?? { total: order.total, payMethod: dto.method };
        const response = { bill, orderId, tokenNo: order.tokenNo };
        settleReceipts.set(settleKey(orderId, dto.settleCommandId), response);
        return { ...response, idempotentReplay: true };
      }
      throw new BadRequestException('Already billed');
    }
    order.status = CafeOrderStatus.BILLED;
    const bill = { total: order.total, payMethod: dto.method };
    order.bill = bill;
    const response = { bill, orderId, tokenNo: order.tokenNo };
    if (dto.settleCommandId) {
      settleReceipts.set(settleKey(orderId, dto.settleCommandId), response);
    }
    return response;
  };

  return { ...base, settleReceipts };
}

function makeCheckoutHarnessInner() {
  const menuItem = {
    id: MENU_ID,
    name: 'Idli',
    price: 40,
    gstPercent: 5,
    isActive: true,
    deletedAt: null as Date | null,
  };
  const session = {
    id: SESSION_ID,
    tenantId: TENANT,
    userId: USER,
    status: CafeVoiceCartSessionStatus.ACTIVE,
    orderId: null as string | null,
    lines: [{ menuItemId: MENU_ID, quantity: 2 }],
  };
  let orderSeq = 0;
  const orders = new Map<string, any>();
  const receipts = new Map<string, any>();

  const prisma = {
    cafeVoiceFinalizeReceipt: {
      findFirst: async ({ where }: any) => {
        for (const r of receipts.values()) {
          if (where.sessionId && r.sessionId !== where.sessionId) continue;
          if (where.tenantId && r.tenantId !== where.tenantId) continue;
          if (where.finalizeCommandId && r.finalizeCommandId !== where.finalizeCommandId) continue;
          return r;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data };
        receipts.set(`${data.sessionId}:${data.finalizeCommandId}`, row);
        return row;
      },
    },
    cafeVoiceCartSession: {
      findFirst: async ({ where }: any) => {
        if (where.id !== session.id || where.tenantId !== TENANT) return null;
        return { ...session, lines: session.lines, finalize: null };
      },
      updateMany: async ({ where, data }: any) => {
        if (where.orderId !== null && session.orderId) return { count: 0 };
        session.orderId = data.orderId;
        session.status = data.status;
        return { count: 1 };
      },
    },
    cafeMenuItem: {
      findMany: async () => [menuItem],
    },
    cafeOrder: {
      findFirst: async ({ where }: any) => orders.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const o = orders.get(where.id);
        if (o) o.status = data.status;
        return o;
      },
    },
    cafeKot: { findMany: async () => [] },
    cafeBill: { findUnique: async ({ where }: any) => orders.get(where.orderId)?.bill ?? null },
  };

  const ordersSvc = {
    createOrder: async (_t: string, dto: any) => {
      orderSeq += 1;
      const id = `order-${orderSeq}`;
      const order = {
        id,
        tenantId: TENANT,
        orderNo: `O-${orderSeq}`,
        tokenNo: `T-${orderSeq}`,
        orderType: dto.orderType,
        status: CafeOrderStatus.OPEN,
        subtotal: 80,
        taxAmount: 4,
        total: 84,
        lines: [],
      };
      orders.set(id, order);
      return { order, kots: [], tokenNo: order.tokenNo };
    },
    settleOrder: async () => {
      throw new Error('override in makeSettleHarness');
    },
  };

  const cash = {
    assertCounterOpen: async () => ({ id: 'counter-1' }),
  };

  const svc = new CafeVoiceCheckoutService(prisma as any, ordersSvc as any, cash as any);
  return { svc, session, orders, ordersSvc };
}

describe('cafe-voice-phase41 settlement idempotency', () => {
  it('1 same settleCommandId returns one bill', async () => {
    const h = makeSettleHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-41000001',
      orderType: CafeOrderType.TOKEN,
    });
    const body = { method: 'CASH', settleCommandId: 'settle-cmd-41000001' };
    const a = await h.svc.settleSession(TENANT, USER, SESSION_ID, body);
    const b = await h.svc.settleSession(TENANT, USER, SESSION_ID, body);
    assert.ok(a.bill);
    assert.equal((b as { idempotentReplay?: boolean }).idempotentReplay, true);
    assert.equal(h.settleReceipts.size, 1);
  });

  it('2 timeout retry after billed uses new settleCommandId still returns bill', async () => {
    const h = makeSettleHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-41000002',
      orderType: CafeOrderType.TOKEN,
    });
    const first = { method: 'UPI', settleCommandId: 'settle-cmd-41000002' };
    await h.svc.settleSession(TENANT, USER, SESSION_ID, first);
    const retry = await h.svc.settleSession(TENANT, USER, SESSION_ID, {
      method: 'UPI',
      settleCommandId: 'settle-cmd-41000003',
    });
    assert.ok(retry.bill);
    assert.equal((retry as { idempotentReplay?: boolean }).idempotentReplay, true);
  });

  it('3 settle without prior finalize rejected', async () => {
    const h = makeSettleHarness();
    await assert.rejects(() =>
      h.svc.settleSession(TENANT, USER, SESSION_ID, {
        method: 'CASH',
        settleCommandId: 'settle-cmd-41000004',
      }),
    );
  });
});
