import { BadRequestException, Injectable } from '@nestjs/common';
import {
  EntityStatus,
  ManufactureCashBookDirection,
  ManufactureLedgerEntryType,
  ManufactureStockTransferStatus,
  ManufactureSupplyBillStatus,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class ManufacturingOrgFinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async listUnitFinanceSummary(tenantId: string, legalEntityId?: string) {
    const entities = await this.prisma.legalEntity.findMany({
      where: {
        tenantId,
        status: EntityStatus.ACTIVE,
        ...(legalEntityId ? { id: legalEntityId } : {}),
      },
      orderBy: [{ isPrimary: 'desc' }, { legalName: 'asc' }],
    });

    const summaries = [];
    for (const entity of entities) {
      summaries.push(await this.summarizeLegalEntity(tenantId, entity));
    }

    return { units: summaries };
  }

  private async summarizeLegalEntity(
    tenantId: string,
    entity: {
      id: string;
      legalName: string;
      gstin: string | null;
      state: string | null;
      isPrimary: boolean;
    },
  ) {
    const warehouses = await this.prisma.warehouse.findMany({
      where: {
        tenantId,
        deletedAt: null,
        OR: [{ legalEntityId: entity.id }, { branch: { legalEntityId: entity.id } }],
      },
      select: {
        id: true,
        name: true,
        code: true,
        warehouseKind: true,
        businessUnitId: true,
        businessUnit: { select: { id: true, name: true, code: true } },
      },
    });
    const warehouseIds = warehouses.map((w) => w.id);

    const branches = await this.prisma.branch.findMany({
      where: { tenantId, deletedAt: null, legalEntityId: entity.id },
      select: {
        id: true,
        name: true,
        code: true,
        businessUnit: { select: { id: true, name: true, code: true } },
      },
    });

    const retailBranches = warehouseIds.length
      ? await this.prisma.manufactureRetailBranch.findMany({
          where: { tenantId, warehouseId: { in: warehouseIds } },
          select: { id: true, code: true, name: true, warehouseId: true, status: true },
        })
      : [];

    const [salesAgg, receiptAgg, expenseAgg, cashInAgg, cashOutAgg, stockAgg, transfersIn, transfersOut] =
      await Promise.all([
        this.prisma.manufactureSupplyBill.aggregate({
          where: {
            tenantId,
            legalEntityId: entity.id,
            status: { not: ManufactureSupplyBillStatus.CANCELLED },
          },
          _sum: { grandTotal: true, amountPaid: true, balanceDue: true },
          _count: { _all: true },
        }),
        this.prisma.manufacturePartnerLedgerEntry.aggregate({
          where: {
            tenantId,
            legalEntityId: entity.id,
            entryType: ManufactureLedgerEntryType.RECEIPT,
          },
          _sum: { credit: true },
          _count: { _all: true },
        }),
        this.prisma.manufactureExpense.aggregate({
          where: { tenantId, legalEntityId: entity.id },
          _sum: { amount: true, gstAmount: true },
          _count: { _all: true },
        }),
        this.prisma.manufactureCashBookEntry.aggregate({
          where: {
            tenantId,
            legalEntityId: entity.id,
            direction: ManufactureCashBookDirection.IN,
          },
          _sum: { amount: true },
        }),
        this.prisma.manufactureCashBookEntry.aggregate({
          where: {
            tenantId,
            legalEntityId: entity.id,
            direction: ManufactureCashBookDirection.OUT,
          },
          _sum: { amount: true },
        }),
        warehouseIds.length
          ? this.prisma.stockBalance.groupBy({
              by: ['warehouseId'],
              where: { tenantId, warehouseId: { in: warehouseIds }, quantityOnHand: { gt: 0 } },
              _sum: { quantityOnHand: true },
              _count: { _all: true },
            })
          : Promise.resolve([]),
        this.prisma.manufactureStockTransfer.aggregate({
          where: {
            tenantId,
            destLegalEntityId: entity.id,
            status: ManufactureStockTransferStatus.RECEIVED,
          },
          _sum: { grandTotal: true, taxableTotal: true },
          _count: { _all: true },
        }),
        this.prisma.manufactureStockTransfer.aggregate({
          where: {
            tenantId,
            sourceLegalEntityId: entity.id,
            status: { in: [ManufactureStockTransferStatus.DISPATCHED, ManufactureStockTransferStatus.RECEIVED] },
          },
          _sum: { grandTotal: true, taxableTotal: true },
          _count: { _all: true },
        }),
      ]);

    const stockUnits = stockAgg.reduce((s, r) => s + Number(r._sum.quantityOnHand ?? 0), 0);
    const stockSkus = stockAgg.reduce((s, r) => s + r._count._all, 0);

    const businessUnits = [
      ...new Map(
        warehouses
          .filter((w) => w.businessUnit)
          .map((w) => [w.businessUnit!.id, w.businessUnit!]),
      ).values(),
    ];

    return {
      legalEntityId: entity.id,
      legalName: entity.legalName,
      gstin: entity.gstin,
      state: entity.state,
      isPrimary: entity.isPrimary,
      businessUnits,
      identityBranches: branches,
      warehouses: warehouses.map((w) => ({
        id: w.id,
        name: w.name,
        code: w.code,
        kind: w.warehouseKind,
      })),
      retailBranches,
      finance: {
        salesBills: salesAgg._count._all,
        salesTotal: round2(Number(salesAgg._sum.grandTotal ?? 0)),
        collected: round2(Number(salesAgg._sum.amountPaid ?? 0)),
        receivable: round2(Number(salesAgg._sum.balanceDue ?? 0)),
        ledgerReceipts: round2(Number(receiptAgg._sum.credit ?? 0)),
        receiptEntries: receiptAgg._count._all,
        expenses: round2(Number(expenseAgg._sum.amount ?? 0)),
        expenseGst: round2(Number(expenseAgg._sum.gstAmount ?? 0)),
        expenseCount: expenseAgg._count._all,
        cashIn: round2(Number(cashInAgg._sum.amount ?? 0)),
        cashOut: round2(Number(cashOutAgg._sum.amount ?? 0)),
        stockSkus,
        stockUnits: round2(stockUnits),
        stockTransfersIn: transfersIn._count._all,
        stockTransfersInValue: round2(Number(transfersIn._sum.grandTotal ?? 0)),
        stockTransfersOut: transfersOut._count._all,
        stockTransfersOutValue: round2(Number(transfersOut._sum.grandTotal ?? 0)),
      },
    };
  }

  /** Idempotent demo: 3 legal entities + units + branches + warehouses for testing. */
  async seedDemoGroup(tenantId: string, userId?: string) {
    const marker = 'DEMO-GROUP';
    const existing = await this.prisma.legalEntity.findFirst({
      where: { tenantId, legalName: { contains: marker } },
    });
    if (existing) {
      return {
        message: 'Demo group already seeded — see Setup → Org → Unit finance',
        alreadyExists: true,
        legalEntityId: existing.id,
      };
    }

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new BadRequestException('Manufacturing settings not found for tenant');

    const units = [
      {
        code: 'VH-HQ',
        name: 'Vedic Hivery HQ (Manufacturing)',
        entity: {
          legalName: `${marker} Vedic Hivery AP Pvt Ltd`,
          gstin: '37AAAAA0000A1Z5',
          state: 'Andhra Pradesh',
          stateCode: '37',
          city: 'Tirupati',
          isPrimary: true,
        },
        branches: [
          { code: 'VH-MAIN', name: 'HQ Main Plant', city: 'Tirupati' },
          { code: 'VH-HYD', name: 'Hyderabad Outlet', city: 'Hyderabad' },
        ],
        warehouses: [
          { code: 'VH-FACTORY', name: 'VH Factory Godown', kind: WarehouseKind.FACTORY, branchCode: 'VH-MAIN' },
          { code: 'VH-HYD-STORE', name: 'VH Hyderabad Store', kind: WarehouseKind.BRANCH_STORE, branchCode: 'VH-HYD' },
        ],
        retail: [{ code: '190201', name: 'hiverika', branchCode: 'VH-HYD', whCode: 'VH-HYD-STORE' }],
      },
      {
        code: 'COF-TS',
        name: 'CoFoods Telangana Trading',
        entity: {
          legalName: `${marker} CoFoods TS Trading LLP`,
          gstin: '36BBBBB0000B1Z5',
          state: 'Telangana',
          stateCode: '36',
          city: 'Hyderabad',
          isPrimary: false,
        },
        branches: [
          { code: 'TS-MAIN', name: 'TS Head Office', city: 'Hyderabad' },
          { code: 'TS-GNT', name: 'Guntur Branch', city: 'Guntur' },
        ],
        warehouses: [
          { code: 'TS-DEPOT', name: 'TS Central Depot', kind: WarehouseKind.DEPOT, branchCode: 'TS-MAIN' },
          { code: 'TS-GNT-STORE', name: 'Guntur Branch Store', kind: WarehouseKind.BRANCH_STORE, branchCode: 'TS-GNT' },
        ],
        retail: [{ code: '190202', name: 'pride', branchCode: 'TS-GNT', whCode: 'TS-GNT-STORE' }],
      },
      {
        code: 'COF-KA',
        name: 'CoFoods Karnataka Trading',
        entity: {
          legalName: `${marker} CoFoods KA Trading LLP`,
          gstin: '29CCCCC0000C1Z5',
          state: 'Karnataka',
          stateCode: '29',
          city: 'Bengaluru',
          isPrimary: false,
        },
        branches: [
          { code: 'KA-MAIN', name: 'KA Head Office', city: 'Bengaluru' },
          { code: 'KA-MYS', name: 'Mysuru Branch', city: 'Mysuru' },
        ],
        warehouses: [
          { code: 'KA-DEPOT', name: 'KA Central Depot', kind: WarehouseKind.DEPOT, branchCode: 'KA-MAIN' },
          { code: 'KA-MYS-STORE', name: 'Mysuru Branch Store', kind: WarehouseKind.BRANCH_STORE, branchCode: 'KA-MYS' },
        ],
        retail: [{ code: '190203', name: 'mysuru-mart', branchCode: 'KA-MYS', whCode: 'KA-MYS-STORE' }],
      },
    ];

    const created: Array<Record<string, unknown>> = [];

    for (const spec of units) {
      const entity = await this.prisma.legalEntity.create({
        data: {
          tenantId,
          legalName: spec.entity.legalName,
          gstin: spec.entity.gstin,
          state: spec.entity.state,
          stateCode: spec.entity.stateCode,
          city: spec.entity.city,
          isPrimary: spec.entity.isPrimary,
          status: EntityStatus.ACTIVE,
        },
      });

      const bu = await this.prisma.businessUnit.create({
        data: {
          tenantId,
          name: spec.name,
          code: spec.code,
          status: EntityStatus.ACTIVE,
          createdBy: userId,
        },
      });

      const branchMap = new Map<string, string>();
      for (const b of spec.branches) {
        const branch = await this.prisma.branch.create({
          data: {
            tenantId,
            businessUnitId: bu.id,
            legalEntityId: entity.id,
            name: b.name,
            code: b.code,
            city: b.city,
            state: spec.entity.state,
            stateCode: spec.entity.stateCode,
            status: EntityStatus.ACTIVE,
            createdBy: userId,
          },
        });
        branchMap.set(b.code, branch.id);
      }

      const whMap = new Map<string, string>();
      for (const w of spec.warehouses) {
        const branchId = branchMap.get(w.branchCode);
        if (!branchId) continue;
        const wh = await this.prisma.warehouse.create({
          data: {
            tenantId,
            businessUnitId: bu.id,
            branchId,
            legalEntityId: entity.id,
            name: w.name,
            code: w.code,
            warehouseKind: w.kind,
            gstin: spec.entity.gstin,
            state: spec.entity.state,
            stateCode: spec.entity.stateCode,
            city: spec.entity.city,
            status: EntityStatus.ACTIVE,
            createdBy: userId,
          },
        });
        whMap.set(w.code, wh.id);
      }

      const retailCreated = [];
      for (const r of spec.retail) {
        const branchId = branchMap.get(r.branchCode);
        const warehouseId = whMap.get(r.whCode);
        if (!branchId || !warehouseId) continue;
        const rb = await this.prisma.manufactureRetailBranch.create({
          data: {
            tenantId,
            branchId,
            warehouseId,
            code: r.code,
            name: r.name,
            branchType: 'DIRECT',
            status: 'ACTIVE',
            city: spec.branches.find((b) => b.code === r.branchCode)?.city,
            state: spec.entity.state,
            createdBy: userId,
          },
        });
        retailCreated.push({ id: rb.id, code: rb.code, name: rb.name });
      }

      created.push({
        legalEntity: { id: entity.id, name: entity.legalName, gstin: entity.gstin },
        businessUnit: { id: bu.id, code: bu.code, name: bu.name },
        branches: spec.branches.map((b) => ({ code: b.code, id: branchMap.get(b.code) })),
        warehouses: spec.warehouses.map((w) => ({ code: w.code, id: whMap.get(w.code) })),
        retailBranches: retailCreated,
      });
    }

    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: {
        branchConfig: {
          ...(typeof settings.branchConfig === 'object' && settings.branchConfig !== null
            ? settings.branchConfig
            : {}),
          enabled: true,
        },
      },
    });

    return {
      message: 'Demo group seeded: 3 legal entities, branches, warehouses, retail outlets',
      units: created,
      testingGuide: this.testingGuide(),
    };
  }

  testingGuide() {
    return {
      title: '3-unit group company — full test flow',
      faqTitle: 'Multi-company stock & sales — FAQ',
      faq: [
        {
          id: 'main-vs-child',
          question: 'Main (manufacturing) company vs child (trading) company?',
          answerEn:
            'Primary legal entity owns plant godowns (FACTORY) where packing posts FG. Each child legal entity (different GSTIN/state) gets its own DEPOT godown and retail outlets. Stock and GST books are per company — you cannot move FG across GSTINs with a normal stock transfer.',
          answerTe:
            'Primary company lo factory godown lo FG stock untundi. Child company ki separate GSTIN + "{Name} Depot" warehouse create avuthundi. GST company madhya normal transfer kadu — inter-company purchase (IC-PO) avasaram.',
        },
        {
          id: 'branch-request-source',
          question: 'Branch stock request — stock ekkada nundi vastundi?',
          answerEn:
            'Same GSTIN as plant: HQ approves on Stock requests → picks factory lots → auto transfer to the branch outlet warehouse. Different GSTIN (child outlet): approve creates an inter-company PO to the child company; manufacturing plant must fulfill PO (API today) — stock lands in the delivery warehouse (usually the branch store linked to the request).',
          answerTe:
            'Branch manager request submit chestadu. Same company ayithe HQ Stock requests lo factory lots select chesi branch ki dispatch. Child company branch ayithe approve chesinappudu IC-PO create avuthundi — parent factory fulfill cheyali; stock child branch/depot warehouse lo kanipistundi.',
        },
        {
          id: 'depot-first',
          question: 'Requirement: child DEPOT stock first, then branch?',
          answerEn:
            'Target ops: (1) fulfill branch request from child DEPOT if qty exists, (2) else IC-PO from parent factory into child DEPOT, (3) DEPOT → branch outlet transfer, (4) counter sale from branch stock. Today HQ dispatch reads parent FACTORY godowns only; use Stock transfers manually from child DEPOT → branch when depot already has stock.',
          answerTe:
            'Ideal: mundu child Depot stock, lekapothe factory nundi IC-PO → Depot → branch transfer → sale. Ippudu HQ approve mostly parent factory nundi chustundi; Depot lo stock unte manual Stock transfer use cheyandi (Depot → branch outlet).',
        },
        {
          id: 'where-sales',
          question: 'Web lo sales ela cheyali?',
          answerEn:
            'Retail counter (branch): Manufacturing → Retail branches → open outlet → Counter sale (open counter → bill → lot FIFO). Wholesale/dealer from depot: Manufacturing → Sales → New sale, warehouse = child DEPOT. Mobile branch desk uses the same counter APIs.',
          answerTe:
            'Branch counter sale: Branches → outlet pick → Counter sale. Depot nundi dealer sale: Sales → New sale (warehouse = child Depot). Mobile lo kuda branch Counter sale screen.',
        },
      ],
      webFlows: [
        {
          id: 'factory-child-branch-sale',
          title: 'Factory → child company stock → branch counter sale (web)',
          titleTe: 'Factory → child stock → branch lo sale (web steps)',
          steps: [
            {
              order: 1,
              label: 'Org setup',
              href: '/manufacturing/setup/org',
              detailEn: 'Map retail outlet to child legal entity. Confirm "{Company} Depot" exists under Warehouses / Unit finance.',
              detailTe: 'Outlet ni child GST company ki map cheyandi. Depot warehouse unda chudandi.',
            },
            {
              order: 2,
              label: 'FG at plant',
              href: '/manufacturing/inventory?kind=FINISHED_GOOD',
              detailEn: 'Packing posts FG to primary FACTORY godown(s). Check qty before dispatch.',
              detailTe: 'Packing ayyaka FG primary factory godown lo kanipistundi.',
            },
            {
              order: 3,
              label: 'Into child company',
              href: '/manufacturing/setup/org',
              detailEn:
                'Cross-GST: approve branch stock request (creates IC-PO) or POST /manufacturing/org/inter-company/purchase-orders then fulfill from plant. Same-GST child: Stock transfer FACTORY → child DEPOT.',
              detailTe:
                'Different GST: branch request approve → IC-PO; factory fulfill. Same GST: Stock transfer factory → child Depot.',
            },
            {
              order: 4,
              label: 'Depot → branch (if needed)',
              href: '/manufacturing/stock-transfers',
              detailEn: 'New transfer: from child DEPOT → to branch outlet warehouse. Approve & dispatch.',
              detailTe: 'Depot nundi branch outlet ki Stock transfer create chesi dispatch.',
            },
            {
              order: 5,
              label: 'Branch receive',
              href: '/manufacturing/branches',
              detailEn: 'Open outlet → Stock → confirm inbound / receive transfer into branch stock.',
              detailTe: 'Branch page lo stock receive chesi outlet stock update cheyandi.',
            },
            {
              order: 6,
              label: 'Counter sale',
              href: '/manufacturing/branches',
              detailEn: 'Outlet → Counter sale → Open counter → add SKUs (multi-lot if needed) → payment → print receipt.',
              detailTe: 'Counter sale open → bill → lots select → payment. Stock branch outlet nundi tagguthundi.',
            },
          ],
        },
      ],
      units: [
        { code: 'VH-HQ', role: 'Main manufacturing (AP)', gstin: '37AAAAA0000A1Z5', retail: 'hiverika' },
        { code: 'COF-TS', role: 'Telangana trading', gstin: '36BBBBB0000B1Z5', retail: 'pride' },
        { code: 'COF-KA', role: 'Karnataka trading', gstin: '29CCCCC0000C1Z5', retail: 'mysuru-mart' },
      ],
      steps: [
        {
          step: 1,
          title: 'Seed demo structure',
          path: '/manufacturing/setup/org',
          actions: [
            'Click "Seed 3-unit demo" (once only)',
            'Verify 3 Unit finance cards — VH HQ, CoFoods TS, CoFoods KA',
            'Check Warehouses: VH-FACTORY, TS-DEPOT, KA-DEPOT + branch stores',
          ],
        },
        {
          step: 2,
          title: 'Inter-company purchase (child ← manufacturing)',
          path: '/manufacturing/setup/org',
          actions: [
            'Child unit raises IC-PO (or approve branch stock request — auto IC-PO)',
            'Manufacturing: POST inter-company/purchase-orders/:id/fulfill when FG stock exists',
            'If plant shortfall: produce FG, then fulfill PO again for remaining qty',
            'Stock appears in child depot/branch warehouse — not via cross-GST stock transfer',
          ],
        },
        {
          step: 3,
          title: 'Sale from child unit',
          path: '/manufacturing/sales',
          actions: [
            'Create supply bill from TS-DEPOT or pride retail warehouse',
            'Select dealer/customer → add lines → save',
            'Collect payment → bill converts to GST invoice',
            'Ledger → filter Company = CoFoods TS — receipt shows under TS only',
          ],
        },
        {
          step: 4,
          title: 'Branch expense & salary',
          path: '/manufacturing/expenses',
          actions: [
            'Add expense with retail branch = pride (TS)',
            'Approve expense → cash book OUT tagged to TS legal entity',
            'Setup → Org → Unit finance — COF-TS expenses increase',
          ],
        },
        {
          step: 5,
          title: 'GSTR per company',
          path: '/manufacturing/gst',
          actions: [
            'Select legal entity: CoFoods TS Trading LLP',
            'GSTR-1 — outward sales + STI from TS only',
            'GSTR-2 — inward purchases for TS warehouses',
            'GSTR-3B — net liability for that GSTIN only',
            'Download CSV per entity for CA / GST portal',
          ],
        },
        {
          step: 6,
          title: 'Child company admin login',
          path: '/manufacturing/team',
          actions: [
            'Create HRM user mapped to TS-MAIN or TS-GNT branch',
            'Branch must have legal entity = CoFoods TS (Setup → Org → Branches)',
            'User without manufacture.manage sees only their GST unit',
            'GST, ledger, unit finance auto-filtered to their company',
          ],
        },
      ],
    };
  }
}
