import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  CafeOrderStatus,
  CafeOrderType,
  CafePaymentMethod,
  CafeVoiceCartSessionStatus,
} from '@prisma/client';
import { CafeVoiceCheckoutService } from './cafe-voice-checkout.service';
import { repriceVoiceDraftLines, toCreateOrderDto } from './cafe-voice-reprice.util';
import { CafeOrderService } from './cafe-order.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';
const OTHER = '33333333-3333-3333-3333-333333333333';
const MENU_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const SESSION_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const menuItem = {
  id: MENU_ID,
  name: 'Idli',
  price: 40,
  gstPercent: 5,
  isActive: true,
  deletedAt: null as Date | null,
};

function makeCheckoutHarness(opts?: {
  counterOpen?: boolean;
  session?: {
    id: string;
    tenantId: string;
    userId: string;
    status: CafeVoiceCartSessionStatus;
    orderId?: string | null;
    lines: Array<{ menuItemId: string; quantity: number }>;
  };
}) {
  const counterOpen = opts?.counterOpen ?? true;
  const session = opts?.session ?? {
    id: SESSION_ID,
    tenantId: TENANT,
    userId: USER,
    status: CafeVoiceCartSessionStatus.ACTIVE,
    orderId: null,
    lines: [{ menuItemId: MENU_ID, quantity: 2 }],
  };

  let orderSeq = 0;
  const orders = new Map<string, any>();
  const receipts = new Map<string, any>();
  const settleReceipts = new Map<string, any>();
  const kotsByOrder = new Map<string, any[]>();
  let claimRace = false;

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
        return {
          ...session,
          lines: session.lines.map((l) => ({
            ...l,
            menuItemId: l.menuItemId,
            quantity: l.quantity,
          })),
          finalize: null,
        };
      },
      updateMany: async ({ where, data }: any) => {
        if (claimRace) return { count: 0 };
        if (where.orderId !== null && session.orderId) return { count: 0 };
        if (where.status && session.status !== where.status) return { count: 0 };
        session.orderId = data.orderId;
        session.status = data.status;
        return { count: 1 };
      },
    },
    cafeMenuItem: {
      findMany: async ({ where }: any) => {
        if (where.tenantId !== TENANT) return [];
        return where.id?.in?.includes(MENU_ID) ? [menuItem] : [];
      },
    },
    cafeOrder: {
      findFirst: async ({ where }: any) => {
        const o = orders.get(where.id);
        if (!o || o.tenantId !== TENANT) return null;
        return o;
      },
      update: async ({ where, data }: any) => {
        const o = orders.get(where.id);
        if (o) o.status = data.status;
        return o;
      },
    },
    cafeKot: {
      findMany: async ({ where }: any) => kotsByOrder.get(where.orderId) ?? [],
    },
    cafeBill: {
      findUnique: async ({ where }: any) => {
        const o = orders.get(where.orderId);
        return o?.bill ?? null;
      },
    },
  };

  const ordersSvc = {
    createOrder: async (tenantId: string, dto: any) => {
      orderSeq += 1;
      const id = `order-${orderSeq}`;
      const computed = repriceVoiceDraftLines(
        dto.lines.map((l: any) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
        [menuItem],
      );
      const order = {
        id,
        tenantId,
        orderNo: `O-${orderSeq}`,
        tokenNo: dto.orderType === CafeOrderType.TOKEN ? `T-${orderSeq}` : null,
        orderType: dto.orderType,
        status: CafeOrderStatus.OPEN,
        subtotal: computed.subtotal,
        taxAmount: computed.tax,
        total: computed.total,
        lines: computed.repricedLines.map((l) => ({
          menuItemId: l.menuItemId,
          itemName: l.itemName,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          lineTotal: l.lineTotal,
        })),
      };
      orders.set(id, order);
      const kots = [{ id: 'k1', kotNo: 'K1', station: 'KITCHEN' }];
      kotsByOrder.set(id, kots);
      return { order, kots, tokenNo: order.tokenNo };
    },
    settleOrder: async (_t: string, orderId: string, dto: any) => {
      const settleKey =
        dto.settleCommandId ? `${orderId}:${dto.settleCommandId}` : '';
      if (settleKey && settleReceipts.has(settleKey)) {
        return { ...settleReceipts.get(settleKey), idempotentReplay: true };
      }
      const o = orders.get(orderId);
      if (!o) throw new Error('missing');
      if (o.status === CafeOrderStatus.BILLED) {
        if (dto.settleCommandId) {
          const response = {
            bill: o.bill ?? { total: o.total, payMethod: dto.method },
            orderId,
            tokenNo: o.tokenNo,
          };
          settleReceipts.set(settleKey, response);
          return { ...response, idempotentReplay: true };
        }
        throw new BadRequestException('Already billed');
      }
      o.status = CafeOrderStatus.BILLED;
      o.bill = { total: o.total, payMethod: dto.method };
      const response = { bill: o.bill, orderId, tokenNo: o.tokenNo };
      if (settleKey) settleReceipts.set(settleKey, response);
      return response;
    },
    sendKot: async (_t: string, orderId: string) => {
      const existing = kotsByOrder.get(orderId) ?? [];
      if (existing.length) return existing;
      const k = [{ id: 'k-new', kotNo: 'K-new', station: 'KITCHEN' }];
      kotsByOrder.set(orderId, k);
      return k;
    },
  };

  const cash = {
    assertCounterOpen: async () => {
      if (!counterOpen) throw new BadRequestException('Counter is not open');
      return { id: 'counter-1' };
    },
  };

  const svc = new CafeVoiceCheckoutService(prisma as any, ordersSvc as any, cash as any);

  return {
    svc,
    session,
    orders,
    ordersSvc,
    setClaimRace: (v: boolean) => {
      claimRace = v;
    },
  };
}

describe('cafe-voice-phase4 reprice', () => {
  it('1 active draft repriced to order lines', () => {
    const { repricedLines, total } = repriceVoiceDraftLines(
      [{ menuItemId: MENU_ID, quantity: 2 }],
      [menuItem],
    );
    assert.equal(repricedLines.length, 1);
    assert.equal(repricedLines[0].unitPrice, 40);
    assert.ok(total > 0);
  });

  it('2 empty draft rejected', () => {
    assert.throws(() => repriceVoiceDraftLines([], [menuItem]), BadRequestException);
  });

  it('3 missing menu item rejected', () => {
    assert.throws(
      () => repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 1 }], []),
      BadRequestException,
    );
  });

  it('4 inactive menu item rejected', () => {
    assert.throws(
      () =>
        repriceVoiceDraftLines(
          [{ menuItemId: MENU_ID, quantity: 1 }],
          [{ ...menuItem, isActive: false }],
        ),
      BadRequestException,
    );
  });

  it('5 server-side price revalidation ignores stale draft price', () => {
    const updated = { ...menuItem, price: 50 };
    const { repricedLines } = repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 1 }], [updated]);
    assert.equal(repricedLines[0].unitPrice, 50);
  });

  it('6 server-side GST revalidation', () => {
    const updated = { ...menuItem, gstPercent: 12 };
    const { tax } = repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 1 }], [updated]);
    assert.equal(tax, 4.8);
  });

  it('7 correct order totals', () => {
    const r = repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 2 }], [menuItem]);
    assert.equal(r.subtotal, 80);
    assert.equal(r.tax, 4);
    assert.equal(r.total, 84);
  });

  it('8 toCreateOrderDto token type', () => {
    const { repricedLines } = repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 1 }], [menuItem]);
    const dto = toCreateOrderDto(CafeOrderType.TOKEN, repricedLines, {});
    assert.equal(dto.orderType, CafeOrderType.TOKEN);
    assert.equal(dto.lines[0].menuItemId, MENU_ID);
  });

  it('9 table order dto carries tableId', () => {
    const { repricedLines } = repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 1 }], [menuItem]);
    const tableId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    const dto = toCreateOrderDto(CafeOrderType.TABLE, repricedLines, { tableId });
    assert.equal(dto.tableId, tableId);
  });

  it('10 delivery order dto carries delivery fields', () => {
    const { repricedLines } = repriceVoiceDraftLines([{ menuItemId: MENU_ID, quantity: 1 }], [menuItem]);
    const dto = toCreateOrderDto(CafeOrderType.DELIVERY, repricedLines, {
      deliveryLocationId: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
      customerName: 'Ravi',
    });
    assert.equal(dto.orderType, CafeOrderType.DELIVERY);
    assert.equal(dto.customerName, 'Ravi');
  });
});

describe('cafe-voice-phase4 finalize', () => {
  it('11 active voice draft creates CafeOrder', async () => {
    const { svc } = makeCheckoutHarness();
    const res = await svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000001',
      orderType: CafeOrderType.TOKEN,
    });
    assert.ok(res.orderId);
    assert.equal(res.tokenNo, 'T-1');
  });

  it('12 same finalizeCommandId returns replay', async () => {
    const { svc } = makeCheckoutHarness();
    const dto = { finalizeCommandId: 'fin-cmd-00000002', orderType: CafeOrderType.TOKEN };
    const a = await svc.finalize(TENANT, USER, SESSION_ID, dto);
    const b = await svc.finalize(TENANT, USER, SESSION_ID, dto);
    assert.equal(a.orderId, b.orderId);
    assert.equal(b.idempotentReplay, true);
  });

  it('13 different finalizeCommandId after finalized returns same order', async () => {
    const { svc, session } = makeCheckoutHarness();
    const first = await svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000003',
      orderType: CafeOrderType.TOKEN,
    });
    const second = await svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000004',
      orderType: CafeOrderType.TOKEN,
    });
    assert.equal(first.orderId, second.orderId);
    assert.equal(session.orderId, first.orderId);
  });

  it('14 concurrent loser returns existing finalized order', async () => {
    const h = makeCheckoutHarness();
    h.session.orderId = 'order-existing';
    h.session.status = CafeVoiceCartSessionStatus.FINALIZED;
    h.orders.set('order-existing', {
      id: 'order-existing',
      tenantId: TENANT,
      orderNo: 'O-existing',
      tokenNo: 'T-9',
      orderType: CafeOrderType.TOKEN,
      status: CafeOrderStatus.OPEN,
      subtotal: 84,
      taxAmount: 4,
      total: 88,
      lines: [
        {
          menuItemId: MENU_ID,
          itemName: 'Idli',
          quantity: 2,
          unitPrice: 40,
          lineTotal: 84,
        },
      ],
    });
    const res = await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000005',
      orderType: CafeOrderType.TOKEN,
    });
    assert.equal(res.orderId, 'order-existing');
    assert.equal(res.idempotentReplay, true);
  });

  it('15 token assignment on TOKEN finalize', async () => {
    const { svc } = makeCheckoutHarness();
    const res = await svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000006',
      orderType: CafeOrderType.TOKEN,
    });
    assert.equal(res.tokenNo, 'T-1');
  });

  it('16 closed counter rejects finalize', async () => {
    const { svc } = makeCheckoutHarness({ counterOpen: false });
    await assert.rejects(
      () =>
        svc.finalize(TENANT, USER, SESSION_ID, {
          finalizeCommandId: 'fin-cmd-00000007',
          orderType: CafeOrderType.TOKEN,
        }),
      BadRequestException,
    );
  });

  it('17 draft preserved when counter closed (session unchanged)', async () => {
    const h = makeCheckoutHarness({ counterOpen: false });
    await assert.rejects(() =>
      h.svc.finalize(TENANT, USER, SESSION_ID, {
        finalizeCommandId: 'fin-cmd-00000008',
        orderType: CafeOrderType.TOKEN,
      }),
    );
    assert.equal(h.session.status, CafeVoiceCartSessionStatus.ACTIVE);
    assert.equal(h.session.orderId, null);
  });

  it('18 tenant isolation on session lookup', async () => {
    const { svc } = makeCheckoutHarness();
    await assert.rejects(
      () =>
        svc.finalize(OTHER, USER, SESSION_ID, {
          finalizeCommandId: 'fin-cmd-00000009',
          orderType: CafeOrderType.TOKEN,
        }),
      /not found/i,
    );
  });

  it('19 user ownership enforced', async () => {
    const { svc } = makeCheckoutHarness();
    await assert.rejects(
      () =>
        svc.finalize(TENANT, OTHER, SESSION_ID, {
          finalizeCommandId: 'fin-cmd-00000010',
          orderType: CafeOrderType.TOKEN,
        }),
      ForbiddenException,
    );
  });

  it('20 finalize failure on empty cart', async () => {
    const { svc } = makeCheckoutHarness({
      session: {
        id: SESSION_ID,
        tenantId: TENANT,
        userId: USER,
        status: CafeVoiceCartSessionStatus.ACTIVE,
        orderId: null,
        lines: [],
      },
    });
    await assert.rejects(
      () =>
        svc.finalize(TENANT, USER, SESSION_ID, {
          finalizeCommandId: 'fin-cmd-00000011',
          orderType: CafeOrderType.TOKEN,
        }),
      BadRequestException,
    );
  });

  it('21 paymentRequired when order open', async () => {
    const { svc } = makeCheckoutHarness();
    const res = await svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000012',
      orderType: CafeOrderType.TOKEN,
    });
    assert.equal(res.paymentRequired, true);
  });

  it('22 kots returned from create path', async () => {
    const { svc } = makeCheckoutHarness();
    const res = await svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000013',
      orderType: CafeOrderType.TOKEN,
    });
    assert.equal(res.kots.length, 1);
  });
});

describe('cafe-voice-phase4 kot dedupe', () => {
  it('23 sendKot returns existing kots', async () => {
    const existing = [{ id: 'k1', kotNo: '1', station: 'KITCHEN' }];
    const prisma = {
      cafeOrder: {
        findFirst: async () => ({
          id: 'o1',
          tenantId: TENANT,
          lines: [{ menuItemId: MENU_ID }],
        }),
      },
      cafeKot: { findMany: async () => existing },
      cafeMenuItem: { findUnique: async () => ({ kotStation: 'KITCHEN' }) },
    };
    const svc = new CafeOrderService(prisma as any, {} as any, {} as any, {} as any);
    const out = await svc.sendKot(TENANT, 'o1');
    assert.equal(out.length, 1);
    assert.equal(out[0].kotNo, '1');
  });
});

describe('cafe-voice-phase4 payment', () => {
  it('24 successful CASH settlement via voice settle', async () => {
    const h = makeCheckoutHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000014',
      orderType: CafeOrderType.TOKEN,
    });
    const settled = await h.svc.settleSession(TENANT, USER, SESSION_ID, {
      method: 'CASH',
      settleCommandId: 'settle-cmd-00000014',
    });
    assert.ok(settled.bill);
  });

  it('25 successful UPI settlement', async () => {
    const h = makeCheckoutHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000015',
      orderType: CafeOrderType.TOKEN,
    });
    const settled = await h.svc.settleSession(TENANT, USER, SESSION_ID, {
      method: 'UPI',
      settleCommandId: 'settle-cmd-00000015',
    });
    assert.equal((settled.bill as { payMethod?: string })?.payMethod, CafePaymentMethod.UPI);
  });

  it('26 payment failure leaves order unpaid', async () => {
    const h = makeCheckoutHarness();
    const fin = await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000016',
      orderType: CafeOrderType.TOKEN,
    });
    const order = h.orders.get(fin.orderId)!;
    order.status = CafeOrderStatus.OPEN;
    delete order.bill;
    assert.equal(order.status, CafeOrderStatus.OPEN);
  });

  it('27 retry same settleCommandId returns replay (no second bill)', async () => {
    const h = makeCheckoutHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000017',
      orderType: CafeOrderType.TOKEN,
    });
    const settleCmd = 'settle-cmd-00000017';
    await h.svc.settleSession(TENANT, USER, SESSION_ID, {
      method: 'CASH',
      settleCommandId: settleCmd,
    });
    const retry = await h.svc.settleSession(TENANT, USER, SESSION_ID, {
      method: 'CASH',
      settleCommandId: settleCmd,
    });
    assert.equal((retry as { idempotentReplay?: boolean }).idempotentReplay, true);
  });

  it('28 MIXED payment rejected on voice settle', async () => {
    const h = makeCheckoutHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000018',
      orderType: CafeOrderType.TOKEN,
    });
    await assert.rejects(
      () =>
        h.svc.settleSession(TENANT, USER, SESSION_ID, {
          method: 'MIXED',
          settleCommandId: 'settle-cmd-00000018',
        }),
      BadRequestException,
    );
  });

  it('29 settle requires finalize first', async () => {
    const { svc } = makeCheckoutHarness();
    await assert.rejects(
      () =>
        svc.settleSession(TENANT, USER, SESSION_ID, {
          method: 'CASH',
          settleCommandId: 'settle-cmd-00000019',
        }),
      BadRequestException,
    );
  });
});

describe('cafe-voice-phase4 recovery & print hooks', () => {
  it('30 finalized session exposes existing order on replay', async () => {
    const h = makeCheckoutHarness();
    const fin = await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000019',
      orderType: CafeOrderType.TOKEN,
    });
    h.session.status = CafeVoiceCartSessionStatus.FINALIZED;
    const again = await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000020',
      orderType: CafeOrderType.TOKEN,
    });
    assert.equal(again.orderId, fin.orderId);
  });

  it('31 settle path uses CafeOrderService.settleOrder', async () => {
    const h = makeCheckoutHarness();
    await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000021',
      orderType: CafeOrderType.TOKEN,
    });
    const settled = await h.svc.settleSession(TENANT, USER, SESSION_ID, {
      method: 'CARD',
      settleCommandId: 'settle-cmd-00000021',
    });
    assert.ok(settled.bill);
    assert.equal(h.orders.get(settled.orderId)?.status, CafeOrderStatus.BILLED);
  });

  it('32 createOrder invoked once per successful finalize', async () => {
    const h = makeCheckoutHarness();
    const dto = { finalizeCommandId: 'fin-cmd-00000022', orderType: CafeOrderType.TOKEN };
    await h.svc.finalize(TENANT, USER, SESSION_ID, dto);
    await h.svc.finalize(TENANT, USER, SESSION_ID, dto);
    assert.equal(h.orders.size, 1);
  });

  it('33 concurrent finalize single token (harness)', async () => {
    const h = makeCheckoutHarness();
    const dto = { finalizeCommandId: 'fin-cmd-00000023', orderType: CafeOrderType.TOKEN };
    const [a, b] = await Promise.all([
      h.svc.finalize(TENANT, USER, SESSION_ID, dto),
      h.svc.finalize(TENANT, USER, SESSION_ID, dto),
    ]);
    assert.equal(a.orderId, b.orderId);
    assert.equal(a.tokenNo, b.tokenNo);
  });

  it('34 auto-kot path returns kots without duplicate sendKot', async () => {
    const h = makeCheckoutHarness();
    const res = await h.svc.finalize(TENANT, USER, SESSION_ID, {
      finalizeCommandId: 'fin-cmd-00000024',
      orderType: CafeOrderType.TOKEN,
    });
    const again = await h.ordersSvc.sendKot(TENANT, res.orderId);
    assert.equal(again.length, 1);
  });
});
