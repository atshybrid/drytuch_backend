import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeCafeOrderLine,
  round2,
  sumCafeDraftTotals,
} from './cafe-order-pricing.util';
import {
  menuTextsEquivalent,
  normalizeVoiceMenuCompact,
  normalizeVoiceMenuText,
} from './cafe-voice-normalize.util';
import { searchCafeMenuCandidates } from './cafe-voice-menu-match.util';
import { CafeVoiceBillingService, CAFE_VOICE_MAX_QUANTITY } from './cafe-voice-billing.service';
import type { CafeVoiceMenuSearchService } from './cafe-voice-menu-search.service';
import { CafeVoiceCommandAction } from './dto/cafe-voice.dto';
import { BadRequestException } from '@nestjs/common';

const TENANT = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';
const OTHER_TENANT = '33333333-3333-3333-3333-333333333333';

function makeMenuSearchStub(): CafeVoiceMenuSearchService {
  return { bumpAliasUsage: () => undefined } as unknown as CafeVoiceMenuSearchService;
}

function makeBilling(client: unknown) {
  return new CafeVoiceBillingService(
    client as any,
    makeMenuSearchStub(),
    {} as any,
    { getTenantVoiceContext: async () => null } as any,
  );
}

type MenuRow = {
  id: string;
  name: string;
  slug: string;
  price: number;
  gstPercent: number;
  isActive: boolean;
  deletedAt: Date | null;
  tenantId: string;
};

function makeMemoryPrisma(menu: MenuRow[]) {
  const sessions = new Map<string, any>();
  const lines = new Map<string, any>();
  const receipts = new Map<string, any>();
  let receiptSeq = 0;

  const lineKey = (sessionId: string, menuItemId: string) => `${sessionId}:${menuItemId}`;

  const client = {
    cafeVoiceCartSession: {
      create: async ({ data }: any) => {
        const id = crypto.randomUUID();
        const row = {
          id,
          tenantId: data.tenantId,
          userId: data.userId,
          status: data.status ?? 'ACTIVE',
          version: 0,
          lastCommandId: null,
          pendingQuery: null,
          pendingCandidatesJson: null,
          lines: [],
        };
        sessions.set(id, row);
        return row;
      },
      findFirst: async ({ where }: any) => {
        for (const s of sessions.values()) {
          if (where.id && s.id !== where.id) continue;
          if (where.tenantId && s.tenantId !== where.tenantId) continue;
          const sessionLines = [...lines.values()].filter((l) => l.sessionId === s.id);
          return { ...s, lines: sessionLines };
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        const s = sessions.get(where.id);
        if (!s) throw new Error('missing session');
        if (data.version?.increment) s.version += data.version.increment;
        if (data.lastCommandId) s.lastCommandId = data.lastCommandId;
        if (data.status) s.status = data.status;
        if (data.pendingQuery !== undefined) s.pendingQuery = data.pendingQuery;
        if (data.pendingCandidatesJson !== undefined) {
          s.pendingCandidatesJson = data.pendingCandidatesJson;
        }
        return s;
      },
    },
    cafeVoiceCartLine: {
      findUnique: async ({ where }: any) => {
        const key = lineKey(where.sessionId_menuItemId.sessionId, where.sessionId_menuItemId.menuItemId);
        return lines.get(key) ?? null;
      },
      upsert: async ({ where, create, update }: any) => {
        const sid = where.sessionId_menuItemId.sessionId;
        const mid = where.sessionId_menuItemId.menuItemId;
        const key = lineKey(sid, mid);
        const existing = lines.get(key);
        if (existing) {
          Object.assign(existing, update, { quantity: Number(update.quantity) });
          return existing;
        }
        const row = {
          id: crypto.randomUUID(),
          sessionId: sid,
          menuItemId: mid,
          itemName: create.itemName,
          quantity: Number(create.quantity),
          unitPrice: Number(create.unitPrice),
          gstPercent: Number(create.gstPercent),
          lineSubtotal: Number(create.lineSubtotal),
          taxAmount: Number(create.taxAmount),
          lineTotal: Number(create.lineTotal),
        };
        lines.set(key, row);
        return row;
      },
      deleteMany: async ({ where }: any) => {
        for (const [k, l] of lines) {
          if (l.sessionId === where.sessionId) {
            if (!where.menuItemId || l.menuItemId === where.menuItemId) lines.delete(k);
          }
        }
        return { count: 1 };
      },
      findMany: async ({ where }: any) =>
        [...lines.values()].filter((l) => l.sessionId === where.sessionId),
    },
    cafeMenuItem: {
      findMany: async ({ where }: any) =>
        menu.filter(
          (m) =>
            m.tenantId === where.tenantId &&
            (where.deletedAt === null ? m.deletedAt === null : true),
        ),
      findFirst: async ({ where }: any) =>
        menu.find(
          (m) =>
            m.id === where.id &&
            m.tenantId === where.tenantId &&
            m.isActive === where.isActive &&
            m.deletedAt === where.deletedAt,
        ) ?? null,
    },
    cafeMenuItemAlias: {
      findMany: async () => [],
    },
    cafeVoiceCommandReceipt: {
      findUnique: async ({ where }: any) => {
        const key = `${where.sessionId_commandId.sessionId}:${where.sessionId_commandId.commandId}`;
        return receipts.get(key) ?? null;
      },
      create: async ({ data }: any) => {
        const key = `${data.sessionId}:${data.commandId}`;
        const row = {
          ...data,
          id: data.id ?? crypto.randomUUID(),
          createdAt: data.createdAt ?? new Date(Date.now() + receiptSeq++),
          undoneAt: data.undoneAt ?? null,
        };
        receipts.set(key, row);
        return row;
      },
      findFirst: async ({ where, orderBy }: any) => {
        const rows = [...receipts.values()].filter((r) => {
          if (where.sessionId && r.sessionId !== where.sessionId) return false;
          if (where.tenantId && r.tenantId !== where.tenantId) return false;
          if (where.undoneAt === null && r.undoneAt != null) return false;
          if (where.action?.not && r.action === where.action.not) return false;
          if (where.NOT?.undoSnapshot) return r.undoSnapshot != null;
          return true;
        });
        if (orderBy?.createdAt === 'desc') {
          rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return rows[0] ?? null;
      },
      update: async ({ where, data }: any) => {
        for (const r of receipts.values()) {
          if (r.id === where.id) {
            if (data.undoneAt) r.undoneAt = data.undoneAt;
            return r;
          }
        }
        throw new Error('receipt missing');
      },
    },
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(client),
  };

  return { client, sessions, lines, receipts };
}

describe('cafe-order-pricing.util', () => {
  it('computes line subtotal, tax, and total', () => {
    const line = computeCafeOrderLine({ price: 50, gstPercent: 5 }, 2);
    assert.equal(line.lineSubtotal, 100);
    assert.equal(line.taxAmount, 5);
    assert.equal(line.lineTotal, 105);
  });

  it('sums draft totals', () => {
    const t = sumCafeDraftTotals([
      { lineSubtotal: 100, taxAmount: 5, lineTotal: 105 },
      { lineSubtotal: 40, taxAmount: 2, lineTotal: 42 },
    ]);
    assert.equal(t.subtotal, 140);
    assert.equal(t.tax, 7);
    assert.equal(t.total, 147);
  });
});

describe('cafe-voice-normalize.util', () => {
  it('normalizes paneer dosa variants', () => {
    assert.ok(menuTextsEquivalent('Paneer Dosa', 'paneer-dosa'));
    assert.ok(menuTextsEquivalent('PaneerDosa', 'paneer_dosa'));
    assert.equal(normalizeVoiceMenuCompact('Paneer Dosa'), 'paneerdosa');
    assert.equal(normalizeVoiceMenuText('  Paneer   Dosa '), 'paneer dosa');
  });
});

describe('cafe-voice-menu-match.util', () => {
  const menu = [
    { id: 'a', name: 'Paneer Dosa', slug: 'paneer-dosa', isActive: true, deletedAt: null },
    { id: 'b', name: 'Paneer Butter Dosa', slug: 'paneer-butter-dosa', isActive: true, deletedAt: null },
    { id: 'c', name: 'Paneer Masala Dosa', slug: 'paneer-masala-dosa', isActive: true, deletedAt: null },
  ];

  it('returns disambiguation for close paneer matches', () => {
    const res = searchCafeMenuCandidates('paneer', menu, []);
    assert.equal(res.needsDisambiguation, true);
    assert.ok(res.candidates.length >= 2);
    assert.equal(res.best, null);
  });

  it('exact match on idli', () => {
    const items = [
      { id: 'idli', name: 'Idli', slug: 'idli', isActive: true, deletedAt: null },
    ];
    const res = searchCafeMenuCandidates('2 Idli', items, []);
    assert.equal(res.needsDisambiguation, false);
    assert.ok(res.best);
    assert.equal(res.best!.menuItemId, 'idli');
  });
});

describe('CafeVoiceBillingService (in-memory)', () => {
  const idliId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const menu: MenuRow[] = [
    {
      id: idliId,
      name: 'Idli',
      slug: 'idli',
      price: 30,
      gstPercent: 5,
      isActive: true,
      deletedAt: null,
      tenantId: TENANT,
    },
    {
      id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      name: 'Inactive Tea',
      slug: 'inactive-tea',
      price: 10,
      gstPercent: 5,
      isActive: false,
      deletedAt: null,
      tenantId: TENANT,
    },
    {
      id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      name: 'Other Tenant Dosa',
      slug: 'dosa',
      price: 50,
      gstPercent: 5,
      isActive: true,
      deletedAt: null,
      tenantId: OTHER_TENANT,
    },
  ];

  it('creates session and adds idli x2', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    const res = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-add-idli-1',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    assert.equal(res.draft.lines.length, 1);
    assert.equal(res.draft.lines[0].quantity, 2);
    assert.equal(res.draft.subtotal, 60);
    assert.equal(res.draft.tax, round2(60 * 0.05));
    assert.equal(res.draft.total, round2(60 + 60 * 0.05));
  });

  it('merges add idli x2 twice to qty 4', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-1',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    const res = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-2',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    assert.equal(res.draft.lines[0].quantity, 4);
  });

  it('updates quantity to 3', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-1',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    const res = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-2',
      action: CafeVoiceCommandAction.UPDATE_QUANTITY,
      menuItemId: idliId,
      quantity: 3,
    });
    assert.equal(res.draft.lines[0].quantity, 3);
  });

  it('removes idli', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-1',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 1,
    });
    const res = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-2',
      action: CafeVoiceCommandAction.REMOVE_ITEM,
      menuItemId: idliId,
    });
    assert.equal(res.draft.lines.length, 0);
    assert.equal(res.draft.total, 0);
  });

  it('clears cart', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-1',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    const res = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'cmd-clear',
      action: CafeVoiceCommandAction.CLEAR_CART,
    });
    assert.equal(res.draft.lines.length, 0);
  });

  it('duplicate commandId is idempotent', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    const dto = {
      sessionId: session.sessionId,
      commandId: 'same-cmd-id',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    };
    const first = await svc.applyCommand(TENANT, USER, dto);
    const second = await svc.applyCommand(TENANT, USER, dto);
    assert.equal(second.idempotentReplay, true);
    assert.equal(second.draft.lines[0].quantity, 2);
    assert.equal(first.draft.lines[0].quantity, 2);
  });

  it('rejects invalid menuItemId', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'bad-item',
          action: CafeVoiceCommandAction.ADD_ITEM,
          menuItemId: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
          quantity: 1,
        }),
      BadRequestException,
    );
  });

  it('rejects cross-tenant menu item', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'cross-tenant',
          action: CafeVoiceCommandAction.ADD_ITEM,
          menuItemId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
          quantity: 1,
        }),
      BadRequestException,
    );
  });

  it('rejects quantity 0', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'zero-qty',
          action: CafeVoiceCommandAction.ADD_ITEM,
          menuItemId: idliId,
          quantity: 0,
        }),
      BadRequestException,
    );
  });

  it('rejects negative quantity', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'neg-qty',
          action: CafeVoiceCommandAction.UPDATE_QUANTITY,
          menuItemId: idliId,
          quantity: -1,
        }),
      BadRequestException,
    );
  });

  it('rejects inactive menu item', async () => {
    const { client } = makeMemoryPrisma(menu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'inactive',
          action: CafeVoiceCommandAction.ADD_ITEM,
          menuItemId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          quantity: 1,
        }),
      BadRequestException,
    );
  });
});

describe('quantity bounds', () => {
  it('max quantity constant is sensible', () => {
    assert.ok(CAFE_VOICE_MAX_QUANTITY >= 10 && CAFE_VOICE_MAX_QUANTITY <= 999);
  });
});
