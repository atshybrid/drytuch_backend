import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  containsTelugu,
  normalizeAliasForSearch,
  normalizeVoiceMenuCompact,
  normalizeVoiceMenuText,
} from './cafe-voice-normalize.util';
import {
  CAFE_VOICE_CATALOG_MAX,
  searchCafeMenuCandidates,
} from './cafe-voice-menu-match.util';
import { parseVoiceProductPhrase } from './cafe-voice-phrase.util';
import { CafeVoiceBillingService } from './cafe-voice-billing.service';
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

type AliasRow = {
  id: string;
  menuItemId: string;
  normalizedAlias: string;
  status: string;
  tenantId: string;
};

function makeMemoryPrisma(menu: MenuRow[], aliases: AliasRow[] = []) {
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
        const key = lineKey(
          where.sessionId_menuItemId.sessionId,
          where.sessionId_menuItemId.menuItemId,
        );
        return lines.get(key) ?? null;
      },
      create: async ({ data }: any) => {
        const key = lineKey(data.sessionId, data.menuItemId);
        const row = { id: crypto.randomUUID(), ...data };
        lines.set(key, row);
        return row;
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
            (where.deletedAt === null ? m.deletedAt === null : true) &&
            (where.isActive === undefined || m.isActive === where.isActive),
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
      findMany: async ({ where }: any) =>
        aliases.filter(
          (a) =>
            a.tenantId === where.tenantId &&
            (!where.menuItemId?.in || where.menuItemId.in.includes(a.menuItemId)),
        ),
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
          id: crypto.randomUUID(),
          createdAt: new Date(Date.now() + receiptSeq++),
          undoneAt: null,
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

const baseMenu: MenuRow[] = [
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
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
    name: 'Tea',
    slug: 'tea',
    price: 20,
    gstPercent: 5,
    isActive: true,
    deletedAt: null,
    tenantId: TENANT,
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    name: 'Dosa',
    slug: 'dosa',
    price: 60,
    gstPercent: 5,
    isActive: true,
    deletedAt: null,
    tenantId: TENANT,
  },
  {
    id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
    name: 'Paneer Dosa',
    slug: 'paneer-dosa',
    price: 120,
    gstPercent: 5,
    isActive: true,
    deletedAt: null,
    tenantId: TENANT,
  },
  {
    id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    name: 'Paneer Masala Dosa',
    slug: 'paneer-masala-dosa',
    price: 140,
    gstPercent: 5,
    isActive: true,
    deletedAt: null,
    tenantId: TENANT,
  },
  {
    id: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
    name: 'Inactive Dosa',
    slug: 'inactive',
    price: 10,
    gstPercent: 5,
    isActive: false,
    deletedAt: null,
    tenantId: TENANT,
  },
];

describe('phase2 normalization', () => {
  it('1–4 paneer dosa separator variants', () => {
    const variants = ['Paneer Dosa', 'PaneerDosa', 'paneer-dosa', 'paneer_dosa'];
    const compact = variants.map((v) => normalizeVoiceMenuCompact(v));
    assert.deepEqual(compact, ['paneerdosa', 'paneerdosa', 'paneerdosa', 'paneerdosa']);
  });

  it('5 telugu product name preserved', () => {
    const t = '\u0C2A\u0C28\u0C40\u0C30\u0C4D \u0C26\u0C4B\u0C38';
    assert.ok(containsTelugu(t));
    assert.ok(normalizeVoiceMenuText(t).length > 0);
  });

  it('6–7 telugu alias search form', () => {
    const te = normalizeAliasForSearch('ఇడ్లీ');
    assert.ok(te.includes('ఇ'));
    const mix = normalizeAliasForSearch('idli plate');
    assert.equal(mix, 'idliplate');
  });
});

describe('phase2 matching', () => {
  const menu = baseMenu.filter((m) => m.isActive).map((m) => ({
    id: m.id,
    name: m.name,
    slug: m.slug,
    isActive: m.isActive,
    deletedAt: m.deletedAt,
  }));

  it('8 exact name', () => {
    const res = searchCafeMenuCandidates('Paneer Dosa', menu, []);
    assert.equal(res.best?.menuItemId, 'dddddddd-dddd-dddd-dddd-dddddddddddd');
    assert.equal(res.needsDisambiguation, false);
  });

  it('9 exact alias', () => {
    const aliases = [
      {
        id: 'al-1',
        menuItemId: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
        normalizedAlias: 'panirdosa',
        status: 'APPROVED',
      },
    ];
    const res = searchCafeMenuCandidates('panir dosa', menu, aliases);
    assert.equal(res.best?.menuItemId, 'dddddddd-dddd-dddd-dddd-dddddddddddd');
    assert.equal(res.best?.matchType, 'exact_alias');
  });

  it('10 token match prefers longer name', () => {
    const res = searchCafeMenuCandidates('paneer dosa', menu, []);
    assert.equal(res.best?.menuItemId, 'dddddddd-dddd-dddd-dddd-dddddddddddd');
  });

  it('11 fuzzy match idly → idli', () => {
    const res = searchCafeMenuCandidates('idly', menu, []);
    assert.equal(res.best?.menuItemId, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  });

  it('12 ambiguous paneer', () => {
    const res = searchCafeMenuCandidates('paneer', menu, []);
    assert.equal(res.needsDisambiguation, true);
    assert.ok(res.candidates.length >= 2);
  });

  it('13 inactive ignored', () => {
    const withInactive = [
      ...menu,
      {
        id: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
        name: 'Inactive Dosa',
        slug: 'inactive',
        isActive: false,
        deletedAt: null,
      },
    ];
    const res = searchCafeMenuCandidates('Inactive', withInactive, []);
    assert.equal(res.best, null);
  });

  it('14 tenant isolation via billing cross-tenant item', async () => {
    const otherItem = {
      id: '99999999-9999-9999-9999-999999999999',
      name: 'Other Tea',
      slug: 'other-tea',
      price: 5,
      gstPercent: 5,
      isActive: true,
      deletedAt: null,
      tenantId: OTHER_TENANT,
    };
    const { client } = makeMemoryPrisma([...baseMenu, otherItem]);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'x-tenant',
          action: CafeVoiceCommandAction.ADD_ITEM,
          menuItemId: otherItem.id,
          quantity: 1,
        }),
      BadRequestException,
    );
  });

  it('15 max candidate count', () => {
    const bigMenu = Array.from({ length: 30 }, (_, i) => ({
      id: `item-${i}`,
      name: `Paneer Special ${i}`,
      slug: `paneer-special-${i}`,
      isActive: true,
      deletedAt: null,
    }));
    const res = searchCafeMenuCandidates('paneer', bigMenu, []);
    assert.ok(res.candidates.length <= CAFE_VOICE_CATALOG_MAX);
  });

  it('paneer dosa does not resolve to plain dosa', () => {
    const res = searchCafeMenuCandidates('Paneer Dosa', menu, []);
    assert.notEqual(res.best?.menuItemId, 'cccccccc-cccc-cccc-cccc-cccccccccccc');
  });
});

describe('phase2 voice phrase parsing', () => {
  it('16 2 Idli', () => {
    const p = parseVoiceProductPhrase('2 Idli');
    assert.equal(p.productText, 'idli');
    assert.equal(p.quantity, 2);
  });

  it('17 Idli two', () => {
    const p = parseVoiceProductPhrase('Idli two');
    assert.equal(p.productText, 'idli');
    assert.equal(p.quantity, 2);
  });

  it('18 ఇంకో 2 Idli', () => {
    const p = parseVoiceProductPhrase('\u0C07\u0C02\u0C15\u0C4B 2 Idli');
    assert.equal(p.impliedAdd, true);
    assert.equal(p.quantity, 2);
    assert.equal(p.productText, 'idli');
  });

  it('19 మూడు Dosa', () => {
    const p = parseVoiceProductPhrase('\u0C2E\u0C42\u0C21\u0C41 Dosa');
    assert.equal(p.quantity, 3);
    assert.equal(p.productText, 'dosa');
  });

  it('20 ఒక Tea', () => {
    const p = parseVoiceProductPhrase('ఒక Tea');
    assert.equal(p.quantity, 1);
    assert.equal(p.productText, 'tea');
  });
});

describe('phase2 UNDO', () => {
  const idliId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const teaId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  it('21 undo ADD', async () => {
    const { client } = makeMemoryPrisma(baseMenu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-idli',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-tea',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: teaId,
      quantity: 1,
    });
    const undone = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'undo-1',
      action: CafeVoiceCommandAction.UNDO,
    });
    const teaLine = undone.draft.lines.find((l) => l.menuItemId === teaId);
    assert.equal(teaLine, undefined);
    const idli = undone.draft.lines.find((l) => l.menuItemId === idliId);
    assert.equal(idli?.quantity, 2);
  });

  it('22 undo REMOVE restores line', async () => {
    const { client } = makeMemoryPrisma(baseMenu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-tea',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: teaId,
      quantity: 2,
    });
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'rm-tea',
      action: CafeVoiceCommandAction.REMOVE_ITEM,
      menuItemId: teaId,
    });
    const undone = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'undo-rm',
      action: CafeVoiceCommandAction.UNDO,
    });
    assert.equal(undone.draft.lines[0].menuItemId, teaId);
    assert.equal(undone.draft.lines[0].quantity, 2);
  });

  it('23 undo UPDATE restores previous qty', async () => {
    const { client } = makeMemoryPrisma(baseMenu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-idli',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 5,
    });
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'upd-idli',
      action: CafeVoiceCommandAction.UPDATE_QUANTITY,
      menuItemId: idliId,
      quantity: 3,
    });
    const undone = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'undo-upd',
      action: CafeVoiceCommandAction.UNDO,
    });
    assert.equal(undone.draft.lines[0].quantity, 5);
  });

  it('24 undo duplicate commandId is idempotent', async () => {
    const { client } = makeMemoryPrisma(baseMenu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-idli',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 2,
    });
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-tea',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: teaId,
      quantity: 1,
    });
    const first = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'undo-dup',
      action: CafeVoiceCommandAction.UNDO,
    });
    const second = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'undo-dup',
      action: CafeVoiceCommandAction.UNDO,
    });
    assert.equal(second.idempotentReplay, true);
    assert.deepEqual(
      second.draft.lines.map((l) => l.menuItemId),
      first.draft.lines.map((l) => l.menuItemId),
    );
  });

  it('25 undo cannot cross tenant receipts', async () => {
    const { client, receipts } = makeMemoryPrisma(baseMenu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'add-idli',
      action: CafeVoiceCommandAction.ADD_ITEM,
      menuItemId: idliId,
      quantity: 1,
    });
    for (const r of receipts.values()) {
      if (r.commandId === 'add-idli') r.tenantId = OTHER_TENANT;
    }
    await assert.rejects(
      () =>
        svc.applyCommand(TENANT, USER, {
          sessionId: session.sessionId,
          commandId: 'undo-bad',
          action: CafeVoiceCommandAction.UNDO,
        }),
      BadRequestException,
    );
  });
});

describe('phase2 search helpers', () => {
  it('26 catalog search caps candidates (unit)', () => {
    const bigMenu = Array.from({ length: 40 }, (_, i) => ({
      id: `m-${i}`,
      name: `Masala ${i}`,
      slug: `masala-${i}`,
      isActive: true,
      deletedAt: null,
    }));
    const res = searchCafeMenuCandidates('masala', bigMenu, [], CAFE_VOICE_CATALOG_MAX);
    assert.ok(res.candidates.length <= CAFE_VOICE_CATALOG_MAX);
  });

  it('27 never returns full large menu as candidates', () => {
    const bigMenu = Array.from({ length: 200 }, (_, i) => ({
      id: `x-${i}`,
      name: `Item ${i}`,
      slug: `item-${i}`,
      isActive: true,
      deletedAt: null,
    }));
    const res = searchCafeMenuCandidates('item', bigMenu, []);
    assert.ok(res.candidates.length < bigMenu.length);
  });

  it('28 exact idli resolves without ambiguity', () => {
    const menu = baseMenu.map((m) => ({
      id: m.id,
      name: m.name,
      slug: m.slug,
      isActive: m.isActive,
      deletedAt: m.deletedAt,
    }));
    const res = searchCafeMenuCandidates('2 idli', menu, []);
    assert.equal(res.needsDisambiguation, false);
    assert.equal(res.best?.menuItemId, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  });
});

describe('phase2 spoken add via name', () => {
  it('adds idli from spokenName', async () => {
    const { client } = makeMemoryPrisma(baseMenu);
    const svc = makeBilling(client);
    const session = await svc.createSession(TENANT, USER);
    const res = await svc.applyCommand(TENANT, USER, {
      sessionId: session.sessionId,
      commandId: 'spoken-idli',
      action: CafeVoiceCommandAction.ADD_ITEM,
      spokenName: '2 Idli',
    });
    assert.equal(res.draft.lines[0].quantity, 2);
    assert.equal(res.draft.lines[0].itemName, 'Idli');
  });
});
