import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureGatePassStatus,
  ManufacturePoCategory,
  ManufactureProductKind,
  ManufactureStockTransferStatus,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  computeTransferTax,
  isDispatchEwayEnforced,
  isEwayBillRequired,
  type WarehouseGstProfile,
} from './manufacturing-stock-transfer.util';
import { parsePrintLayout, type PrintLayout } from './manufacturing-invoice-config.util';
import { resolveBillPrintBranding } from './manufacturing-print-branding.util';
import { renderStockTransferPrintHtml } from './manufacturing-stock-transfer-print.util';
import { csvRow, stateCodeFromGstin } from './manufacturing-gst-report.util';
import {
  expandFifoLookupVariantIds,
  capOutletLotsToOnHand,
  listOutletFifoLots,
  mergeOutletLotsByBatchId,
  previewFifoLot,
} from './manufacturing-sales-fifo.util';
import { buildGateScanUrl } from './manufacturing-gate.util';
import { EwayBillService } from '../eway-bill/eway-bill.service';
import {
  assertIntraLegalEntityStockTransfer,
  icPoPlantDeliveryNotes,
  isIcPoPlantDeliveryTransfer,
} from './manufacturing-warehouse-org.util';
import { ManufacturingInterCompanyService } from './manufacturing-inter-company.service';
import { round2 } from './manufacturing-branch-incentive.util';

type WarehouseRow = {
  id: string;
  name: string;
  code: string;
  gstin: string | null;
  stateCode: string | null;
  state: string | null;
  city: string | null;
  pincode: string | null;
  warehouseKind: WarehouseKind;
  isTransitHub: boolean;
  legalEntityId: string | null;
  businessUnit?: { id: string; name: string; code: string } | null;
  branch: {
    id: string;
    name: string;
    code: string;
    state: string | null;
    stateCode: string | null;
    legalEntityId?: string | null;
  };
};

@Injectable()
export class ManufacturingWarehouseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly ewayBill: EwayBillService,
    private readonly interCompany: ManufacturingInterCompanyService,
  ) {}

  async listWarehouses(tenantId: string) {
    const [warehouses, settings, balances] = await Promise.all([
      this.prisma.warehouse.findMany({
        where: { tenantId, deletedAt: null },
        include: {
          branch: {
            select: {
              id: true,
              name: true,
              code: true,
              state: true,
              stateCode: true,
              legalEntityId: true,
            },
          },
          businessUnit: { select: { id: true, name: true, code: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
      this.prisma.stockBalance.groupBy({
        by: ['warehouseId'],
        where: { tenantId },
        _sum: { quantityOnHand: true },
        _count: { _all: true },
      }),
    ]);

    const stockMap = new Map(
      balances.map((b) => [
        b.warehouseId,
        {
          stockLines: b._count._all,
          totalQuantity: Number(b._sum.quantityOnHand ?? 0),
        },
      ]),
    );

    const defaultGstin = settings?.gstin ?? null;
    const defaultStateCode = settings?.stateCode ?? stateCodeFromGstin(defaultGstin);

    return {
      warehouses: warehouses.map((w) => ({
        ...this.mapWarehouse(w, defaultGstin, defaultStateCode),
        status: w.status,
        address: w.address,
        branchId: w.branchId,
        businessUnitId: w.businessUnitId,
        stockLines: stockMap.get(w.id)?.stockLines ?? 0,
        totalQuantity: stockMap.get(w.id)?.totalQuantity ?? 0,
      })),
    };
  }

  async listTransitHubs(tenantId: string) {
    const hubs = await this.prisma.warehouse.findMany({
      where: {
        tenantId,
        deletedAt: null,
        status: EntityStatus.ACTIVE,
        OR: [{ isTransitHub: true }, { warehouseKind: WarehouseKind.TRANSIT }],
      },
      select: {
        id: true,
        name: true,
        code: true,
        gstin: true,
        state: true,
        stateCode: true,
        isTransitHub: true,
        warehouseKind: true,
      },
      orderBy: { name: 'asc' },
    });
    return { transitHubs: hubs };
  }

  async listBranches(tenantId: string) {
    const branches = await this.prisma.branch.findMany({
      where: { tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      select: {
        id: true,
        name: true,
        code: true,
        state: true,
        stateCode: true,
        city: true,
        businessUnitId: true,
        legalEntityId: true,
      },
      orderBy: { name: 'asc' },
    });
    return { branches };
  }

  async listBusinessUnits(tenantId: string) {
    const units = await this.prisma.businessUnit.findMany({
      where: { tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      select: { id: true, name: true, code: true },
      orderBy: { name: 'asc' },
    });
    return { businessUnits: units };
  }

  async getWarehouse(tenantId: string, warehouseId: string) {
    const wh = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId, deletedAt: null },
      include: {
        branch: { select: { id: true, name: true, code: true, state: true, stateCode: true } },
      },
    });
    if (!wh) throw new NotFoundException('Warehouse not found');

    const [settings, balances] = await Promise.all([
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
      this.prisma.stockBalance.aggregate({
        where: { tenantId, warehouseId },
        _sum: { quantityOnHand: true },
        _count: { _all: true },
      }),
    ]);

    const defaultGstin = settings?.gstin ?? null;
    const defaultStateCode = settings?.stateCode ?? stateCodeFromGstin(defaultGstin);

    return {
      warehouse: {
        ...this.mapWarehouse(wh, defaultGstin, defaultStateCode),
        status: wh.status,
        address: wh.address,
        branchId: wh.branchId,
        businessUnitId: wh.businessUnitId,
        stockLines: balances._count._all,
        totalQuantity: Number(balances._sum.quantityOnHand ?? 0),
      },
    };
  }

  async getWarehouseStock(tenantId: string, warehouseId: string, kind?: ManufactureProductKind) {
    const wh = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId, deletedAt: null },
      select: { id: true, name: true, code: true },
    });
    if (!wh) throw new NotFoundException('Warehouse not found');

    const balances = await this.prisma.stockBalance.findMany({
      where: { tenantId, warehouseId, quantityOnHand: { gt: 0 } },
      include: {
        tenantProductVariant: {
          include: {
            tenantProduct: {
              select: {
                id: true,
                name: true,
                code: true,
                imageUrl: true,
                brand: { select: { name: true } },
                tenantBrand: { select: { name: true } },
              },
            },
            baseUom: { select: { code: true, name: true } },
          },
        },
      },
      orderBy: { quantityOnHand: 'desc' },
    });

    if (!balances.length) {
      return {
        warehouse: wh,
        summary: { skuCount: 0, totalQuantity: 0, totalValue: 0 },
        items: [],
      };
    }

    const variantIds = balances.map((b) => b.tenantProductVariantId);
    const productIds = [...new Set(balances.map((b) => b.tenantProductVariant.tenantProduct.id))];

    const [ledgerCosts, profiles] = await Promise.all([
      this.prisma.$queryRaw<Array<{ variant_id: string; unit_cost: string | null }>>`
        SELECT DISTINCT ON (tenant_product_variant_id) tenant_product_variant_id AS variant_id, unit_cost::text
        FROM inventory.stock_ledger_entries
        WHERE tenant_id = ${tenantId}::uuid
          AND warehouse_id = ${warehouseId}::uuid
          AND tenant_product_variant_id = ANY(${variantIds}::uuid[])
          AND unit_cost IS NOT NULL
        ORDER BY tenant_product_variant_id, entry_date DESC, created_at DESC
      `,
      this.prisma.manufactureProductProfile.findMany({
        where: {
          tenantId,
          tenantProductId: { in: productIds },
          ...(kind ? { productKind: kind } : {}),
        },
        select: {
          tenantProductId: true,
          productKind: true,
          mrp: true,
          hsnCode: true,
          gstPercent: true,
          isGstApplicable: true,
        },
      }),
    ]);

    const allowedProductIds = kind
      ? new Set(profiles.map((p) => p.tenantProductId))
      : null;

    const fifoLots = await Promise.all(
      variantIds.map(async (variantId) => ({
        variantId,
        fifo: await previewFifoLot(this.prisma, tenantId, variantId, warehouseId),
      })),
    );
    const fifoMap = new Map(fifoLots.map((f) => [f.variantId, f.fifo]));
    const fifoExpanded = await expandFifoLookupVariantIds(this.prisma, tenantId, variantIds);
    const outletLotsByQueryId = await listOutletFifoLots(
      this.prisma,
      tenantId,
      warehouseId,
      fifoExpanded.queryIds,
    );

    const costMap = new Map(ledgerCosts.map((r) => [r.variant_id, Number(r.unit_cost ?? 0)]));
    const profileMap = new Map(profiles.map((p) => [p.tenantProductId, p]));

    let totalQuantity = 0;
    let totalValue = 0;

    const items = balances.flatMap((b) => {
      const v = b.tenantProductVariant;
      const productId = v.tenantProduct.id;
      if (allowedProductIds && !allowedProductIds.has(productId)) return [];

      const qty = Number(b.quantityOnHand);
      const profile = profileMap.get(productId);
      const ledgerCost = costMap.get(v.id) ?? 0;
      const fallbackCost = Number(v.sellingPrice ?? v.mrp ?? profile?.mrp ?? 0);
      const unitCost = ledgerCost > 0 ? ledgerCost : fallbackCost;
      const lineValue = Math.round(qty * unitCost * 100) / 100;

      totalQuantity += qty;
      totalValue += lineValue;

      const fifo = fifoMap.get(v.id);
      const outletLots = capOutletLotsToOnHand(
        mergeOutletLotsByBatchId(
          fifoExpanded.idsForRequested(v.id).flatMap((id) => outletLotsByQueryId.get(id) ?? []),
        ),
        qty,
      );
      const gstPercent = profile?.isGstApplicable ? Number(profile?.gstPercent ?? 18) : 0;

      const variantImageUrl = v.imageUrl ?? null;
      const productImageUrl = v.tenantProduct.imageUrl ?? null;
      const mrpRaw = v.mrp ?? profile?.mrp ?? null;
      const mrp = mrpRaw != null ? Number(mrpRaw) : null;
      const sellingPriceRaw = v.sellingPrice ?? null;
      const sellingPrice = sellingPriceRaw != null ? Number(sellingPriceRaw) : null;
      const discountPercent =
        mrp != null && sellingPrice != null && mrp > 0 && sellingPrice < mrp
          ? Math.round(((mrp - sellingPrice) / mrp) * 1000) / 10
          : null;
      const brandName =
        v.tenantProduct.tenantBrand?.name ?? v.tenantProduct.brand?.name ?? null;

      return [{
        variantId: v.id,
        productId,
        productCode: v.tenantProduct.code,
        productName: v.tenantProduct.name,
        variantName: v.variantName,
        sku: v.sku,
        brandName,
        productKind: profile?.productKind ?? null,
        hsnCode: profile?.hsnCode ?? null,
        gstPercent,
        uom: v.baseUom.code,
        quantity: qty,
        mrp,
        sellingPrice,
        discountPercent,
        unitCost,
        lineValue,
        productImageUrl,
        variantImageUrl,
        imageUrl: variantImageUrl ?? productImageUrl,
        costSource: ledgerCost > 0 ? 'LEDGER' : fallbackCost > 0 ? 'PRICE_LIST' : 'UNKNOWN',
        lotNo: fifo?.lotNo ?? outletLots[0]?.lotNo ?? null,
        batchNo: fifo?.batchNo ?? outletLots[0]?.batchNo ?? null,
        expiryDate: fifo?.expiryDate ?? outletLots[0]?.expiryDate ?? null,
        outletLots,
        fifoLot: fifo
          ? {
              lotNo: fifo.lotNo,
              expiryDate: fifo.expiryDate,
              batchNo: fifo.batchNo,
              productionBatchId: fifo.productionBatchId ?? null,
            }
          : null,
      }];
    });

    return {
      warehouse: wh,
      summary: {
        skuCount: items.length,
        totalQuantity: Math.round(totalQuantity * 10000) / 10000,
        totalValue: Math.round(totalValue * 100) / 100,
      },
      items,
    };
  }

  /** Branch + warehouse stock valuation for books / CA closing schedule */
  async branchStockValuation(tenantId: string) {
    const [branches, warehouses, balances, settings] = await Promise.all([
      this.prisma.branch.findMany({
        where: { tenantId, deletedAt: null },
        select: { id: true, name: true, code: true, state: true, stateCode: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.warehouse.findMany({
        where: { tenantId, deletedAt: null },
        select: {
          id: true,
          name: true,
          code: true,
          branchId: true,
          gstin: true,
          warehouseKind: true,
          isTransitHub: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.stockBalance.findMany({
        where: { tenantId, quantityOnHand: { gt: 0 } },
        select: {
          warehouseId: true,
          tenantProductVariantId: true,
          quantityOnHand: true,
          tenantProductVariant: {
            select: {
              id: true,
              sellingPrice: true,
              mrp: true,
              tenantProductId: true,
            },
          },
        },
      }),
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
    ]);

    const variantIds = [...new Set(balances.map((b) => b.tenantProductVariantId))];
    const productIds = [...new Set(balances.map((b) => b.tenantProductVariant.tenantProductId))];

    const [ledgerCosts, profiles] = await Promise.all([
      variantIds.length
        ? this.prisma.$queryRaw<Array<{ warehouse_id: string; variant_id: string; unit_cost: string | null }>>`
            SELECT DISTINCT ON (warehouse_id, tenant_product_variant_id)
              warehouse_id, tenant_product_variant_id AS variant_id, unit_cost::text
            FROM inventory.stock_ledger_entries
            WHERE tenant_id = ${tenantId}::uuid
              AND tenant_product_variant_id = ANY(${variantIds}::uuid[])
              AND unit_cost IS NOT NULL
            ORDER BY warehouse_id, tenant_product_variant_id, entry_date DESC, created_at DESC
          `
        : [],
      productIds.length
        ? this.prisma.manufactureProductProfile.findMany({
            where: { tenantId, tenantProductId: { in: productIds } },
            select: { tenantProductId: true, mrp: true },
          })
        : [],
    ]);

    const costKey = (whId: string, varId: string) => `${whId}:${varId}`;
    const costMap = new Map(
      ledgerCosts.map((r) => [costKey(r.warehouse_id, r.variant_id), Number(r.unit_cost ?? 0)]),
    );
    const profileMap = new Map(profiles.map((p) => [p.tenantProductId, p]));

    const whAgg = new Map<
      string,
      { skuCount: Set<string>; totalQuantity: number; totalValue: number }
    >();

    for (const b of balances) {
      const qty = Number(b.quantityOnHand);
      const v = b.tenantProductVariant;
      const ledgerCost = costMap.get(costKey(b.warehouseId, v.id)) ?? 0;
      const fallbackCost = Number(v.sellingPrice ?? v.mrp ?? profileMap.get(v.tenantProductId)?.mrp ?? 0);
      const unitCost = ledgerCost > 0 ? ledgerCost : fallbackCost;
      const lineValue = Math.round(qty * unitCost * 100) / 100;

      const prev = whAgg.get(b.warehouseId) ?? { skuCount: new Set<string>(), totalQuantity: 0, totalValue: 0 };
      prev.skuCount.add(b.tenantProductVariantId);
      prev.totalQuantity += qty;
      prev.totalValue += lineValue;
      whAgg.set(b.warehouseId, prev);
    }

    const defaultGstin = settings?.gstin ?? null;
    const warehouseRows = warehouses.map((w) => {
      const agg = whAgg.get(w.id);
      return {
        ...w,
        skuCount: agg?.skuCount.size ?? 0,
        totalQuantity: Math.round((agg?.totalQuantity ?? 0) * 10000) / 10000,
        totalValue: Math.round((agg?.totalValue ?? 0) * 100) / 100,
        effectiveGstin: w.gstin ?? defaultGstin,
      };
    });

    const branchRows = branches.map((br) => {
      const whs = warehouseRows.filter((w) => w.branchId === br.id);
      const totalValue = whs.reduce((s, w) => s + w.totalValue, 0);
      const totalQuantity = whs.reduce((s, w) => s + w.totalQuantity, 0);
      const skuCount = whs.reduce((s, w) => s + w.skuCount, 0);
      return {
        ...br,
        warehouseCount: whs.length,
        skuCount,
        totalQuantity: Math.round(totalQuantity * 10000) / 10000,
        totalValue: Math.round(totalValue * 100) / 100,
        warehouses: whs,
      };
    });

    const unassigned = warehouseRows.filter((w) => !branches.some((b) => b.id === w.branchId));
    const grandTotal = warehouseRows.reduce((s, w) => s + w.totalValue, 0);

    return {
      asOf: new Date().toISOString(),
      companyGstin: defaultGstin,
      summary: {
        branchCount: branchRows.length,
        warehouseCount: warehouseRows.length,
        totalStockValue: Math.round(grandTotal * 100) / 100,
        valuationBasis:
          'Weighted from stock ledger unit cost; fallback to variant MRP/selling price where ledger cost is missing.',
        gstNote:
          'Stock value is for books & inventory schedule — not outward supply. Inter-branch transfers with separate GSTIN appear in GSTR-1 when dispatched.',
      },
      branches: branchRows,
      unassignedWarehouses: unassigned,
    };
  }

  /** HQ view: every retail outlet + depot stock grouped by child GST company. */
  async retailOutletStockOverview(tenantId: string) {
    const [entities, retailBranches, depots, balances] = await Promise.all([
      this.prisma.legalEntity.findMany({
        where: { tenantId, status: EntityStatus.ACTIVE },
        select: { id: true, legalName: true, isPrimary: true },
        orderBy: [{ isPrimary: 'desc' }, { legalName: 'asc' }],
      }),
      this.prisma.manufactureRetailBranch.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: { id: true, code: true, name: true, warehouseId: true, branchId: true },
      }),
      this.prisma.warehouse.findMany({
        where: {
          tenantId,
          deletedAt: null,
          warehouseKind: { in: [WarehouseKind.DEPOT, WarehouseKind.FACTORY] },
        },
        select: { id: true, code: true, name: true, legalEntityId: true, warehouseKind: true },
      }),
      this.prisma.stockBalance.findMany({
        where: { tenantId, quantityOnHand: { gt: 0 } },
        select: { warehouseId: true, quantityOnHand: true },
      }),
    ]);

    const identityBranches = await this.prisma.branch.findMany({
      where: { tenantId, id: { in: retailBranches.map((b) => b.branchId) }, deletedAt: null },
      select: { id: true, legalEntityId: true },
    });
    const legalByIdentity = new Map(identityBranches.map((b) => [b.id, b.legalEntityId]));

    const qtyByWh = new Map<string, { skuLines: number; totalQty: number }>();
    for (const b of balances) {
      const prev = qtyByWh.get(b.warehouseId) ?? { skuLines: 0, totalQty: 0 };
      prev.skuLines += 1;
      prev.totalQty += Number(b.quantityOnHand);
      qtyByWh.set(b.warehouseId, prev);
    }

    const outlets = retailBranches.map((rb) => {
      const legalEntityId = legalByIdentity.get(rb.branchId) ?? null;
      const stock = rb.warehouseId ? qtyByWh.get(rb.warehouseId) : undefined;
      return {
        retailBranchId: rb.id,
        code: rb.code,
        name: rb.name,
        legalEntityId,
        warehouseId: rb.warehouseId,
        skuCount: stock?.skuLines ?? 0,
        totalQty: stock?.totalQty ?? 0,
        hasGodown: Boolean(rb.warehouseId),
      };
    });

    const byLegalEntity = entities.map((ent) => {
      const entityOutlets = outlets.filter((o) => o.legalEntityId === ent.id);
      const entityDepots = depots.filter((d) => d.legalEntityId === ent.id);
      const depotStock = entityDepots.reduce((s, d) => {
        const q = qtyByWh.get(d.id);
        return s + (q?.totalQty ?? 0);
      }, 0);
      const outletStock = entityOutlets.reduce((s, o) => s + o.totalQty, 0);
      return {
        legalEntityId: ent.id,
        legalName: ent.legalName,
        isPrimary: ent.isPrimary,
        depotCount: entityDepots.length,
        depotQty: depotStock,
        outletCount: entityOutlets.length,
        outletsWithStock: entityOutlets.filter((o) => o.totalQty > 0).length,
        outletQty: outletStock,
        combinedQty: depotStock + outletStock,
        outlets: entityOutlets,
        depots: entityDepots.map((d) => ({
          ...d,
          skuCount: qtyByWh.get(d.id)?.skuLines ?? 0,
          totalQty: qtyByWh.get(d.id)?.totalQty ?? 0,
        })),
      };
    });

    const unassignedOutlets = outlets.filter((o) => !o.legalEntityId);

    return {
      asOf: new Date().toISOString(),
      byLegalEntity,
      unassignedOutlets,
      totals: {
        outlets: outlets.length,
        outletsWithStock: outlets.filter((o) => o.totalQty > 0).length,
        combinedQty: outlets.reduce((s, o) => s + o.totalQty, 0),
      },
    };
  }

  async branchStockValuationCsv(tenantId: string) {
    const data = await this.branchStockValuation(tenantId);
    const header = [
      'Branch Code',
      'Branch Name',
      'State',
      'Warehouse Code',
      'Warehouse Name',
      'GSTIN',
      'Kind',
      'Transit Hub',
      'SKU Count',
      'Total Quantity',
      'Stock Value (INR)',
    ];
    const lines: string[] = [];
    for (const br of data.branches) {
      for (const w of br.warehouses) {
        lines.push(
          csvRow([
            br.code,
            br.name,
            br.state ?? '',
            w.code,
            w.name,
            w.effectiveGstin ?? '',
            w.warehouseKind,
            w.isTransitHub ? 'Y' : 'N',
            w.skuCount,
            w.totalQuantity,
            w.totalValue,
          ]),
        );
      }
    }
    for (const w of data.unassignedWarehouses) {
      lines.push(
        csvRow([
          '',
          'Unassigned',
          '',
          w.code,
          w.name,
          w.effectiveGstin ?? '',
          w.warehouseKind,
          w.isTransitHub ? 'Y' : 'N',
          w.skuCount,
          w.totalQuantity,
          w.totalValue,
        ]),
      );
    }
    lines.push(
      csvRow(['', '', '', '', 'GRAND TOTAL', data.companyGstin ?? '', '', '', '', '', data.summary.totalStockValue]),
    );
    const asOf = data.asOf.slice(0, 10);
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `mfg-branch-stock-valuation-${asOf}.csv`,
      body: [header.join(','), ...lines].join('\n'),
    };
  }

  async createWarehouse(
    tenantId: string,
    dto: {
      name: string;
      code: string;
      branchId?: string;
      businessUnitId?: string;
      address?: string;
      city?: string;
      state?: string;
      stateCode?: string;
      pincode?: string;
      gstin?: string;
      warehouseKind?: string;
      isTransitHub?: boolean;
      legalEntityId?: string | null;
    },
    createdBy?: string,
  ) {
    const branch = await this.resolveWarehouseBranch(tenantId, dto, createdBy);

    if (dto.legalEntityId) {
      const entity = await this.prisma.legalEntity.findFirst({
        where: { id: dto.legalEntityId, tenantId, status: EntityStatus.ACTIVE },
      });
      if (!entity) throw new NotFoundException('Legal entity not found');
    }

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.warehouse.findFirst({
      where: { tenantId, code, deletedAt: null },
    });
    if (existing) throw new ConflictException(`Warehouse code ${code} already exists`);

    const gstin = dto.gstin?.trim().toUpperCase() || null;
    const stateCode = dto.stateCode?.trim() || (gstin ? stateCodeFromGstin(gstin) : null);

    const wh = await this.prisma.warehouse.create({
      data: {
        tenantId,
        businessUnitId: branch.businessUnitId,
        branchId: branch.id,
        name: dto.name.trim(),
        code,
        address: dto.address?.trim(),
        city: dto.city?.trim(),
        state: dto.state?.trim() ?? branch.state,
        stateCode: stateCode ?? branch.stateCode,
        pincode: dto.pincode?.trim(),
        gstin,
        warehouseKind: (dto.warehouseKind as WarehouseKind) ?? WarehouseKind.FACTORY,
        isTransitHub:
          dto.isTransitHub ??
          (dto.warehouseKind as WarehouseKind) === WarehouseKind.TRANSIT,
        legalEntityId: dto.legalEntityId ?? branch.legalEntityId,
        status: EntityStatus.ACTIVE,
        createdBy,
      },
      include: {
        branch: { select: { id: true, name: true, code: true, state: true, stateCode: true } },
        businessUnit: { select: { id: true, name: true, code: true } },
      },
    });

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    return {
      warehouse: this.mapWarehouse(
        wh,
        settings?.gstin ?? null,
        settings?.stateCode ?? stateCodeFromGstin(settings?.gstin),
      ),
    };
  }

  async updateWarehouse(
    tenantId: string,
    warehouseId: string,
    dto: {
      name?: string;
      code?: string;
      branchId?: string;
      businessUnitId?: string;
      address?: string;
      city?: string;
      state?: string;
      stateCode?: string;
      pincode?: string;
      gstin?: string | null;
      warehouseKind?: string;
      isTransitHub?: boolean;
      legalEntityId?: string | null;
    },
    updatedBy?: string,
  ) {
    const wh = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId, deletedAt: null },
    });
    if (!wh) throw new NotFoundException('Warehouse not found');

    if (dto.legalEntityId) {
      const entity = await this.prisma.legalEntity.findFirst({
        where: { id: dto.legalEntityId, tenantId, status: EntityStatus.ACTIVE },
      });
      if (!entity) throw new NotFoundException('Legal entity not found');
    }

    let businessUnitId = wh.businessUnitId;
    let branchId = wh.branchId;
    if (dto.branchId || dto.businessUnitId) {
      const branch = await this.resolveWarehouseBranch(
        tenantId,
        {
          branchId: dto.branchId,
          businessUnitId: dto.businessUnitId,
          state: dto.state,
          stateCode: dto.stateCode,
          legalEntityId: dto.legalEntityId,
        },
        updatedBy,
        wh.branchId,
        wh.businessUnitId,
      );
      branchId = branch.id;
      businessUnitId = branch.businessUnitId;
    }

    if (dto.code && dto.code.trim().toUpperCase() !== wh.code) {
      const dup = await this.prisma.warehouse.findFirst({
        where: {
          tenantId,
          code: dto.code.trim().toUpperCase(),
          deletedAt: null,
          NOT: { id: warehouseId },
        },
      });
      if (dup) throw new ConflictException(`Warehouse code ${dto.code} already exists`);
    }

    const gstin =
      dto.gstin === null
        ? null
        : dto.gstin !== undefined
          ? dto.gstin.trim().toUpperCase() || null
          : wh.gstin;
    const stateCode =
      dto.stateCode !== undefined
        ? dto.stateCode?.trim() || (gstin ? stateCodeFromGstin(gstin) : null)
        : wh.stateCode;

    const updated = await this.prisma.warehouse.update({
      where: { id: warehouseId },
      data: {
        name: dto.name?.trim() ?? wh.name,
        code: dto.code?.trim().toUpperCase() ?? wh.code,
        branchId,
        businessUnitId,
        address: dto.address !== undefined ? dto.address?.trim() || null : wh.address,
        city: dto.city !== undefined ? dto.city?.trim() || null : wh.city,
        state: dto.state !== undefined ? dto.state?.trim() || null : wh.state,
        stateCode,
        pincode: dto.pincode !== undefined ? dto.pincode?.trim() || null : wh.pincode,
        gstin,
        warehouseKind:
          (dto.warehouseKind as WarehouseKind | undefined) ?? wh.warehouseKind,
        isTransitHub:
          dto.isTransitHub ??
          ((dto.warehouseKind as WarehouseKind | undefined) ?? wh.warehouseKind) ===
            WarehouseKind.TRANSIT,
        ...(dto.legalEntityId !== undefined && {
          legalEntityId: dto.legalEntityId === null ? null : dto.legalEntityId,
        }),
        updatedBy,
      },
      include: {
        branch: { select: { id: true, name: true, code: true, state: true, stateCode: true } },
        businessUnit: { select: { id: true, name: true, code: true } },
      },
    });

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    return {
      warehouse: this.mapWarehouse(
        updated,
        settings?.gstin ?? null,
        settings?.stateCode ?? stateCodeFromGstin(settings?.gstin),
      ),
    };
  }

  async deleteWarehouse(tenantId: string, warehouseId: string, updatedBy?: string) {
    const wh = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId, deletedAt: null },
    });
    if (!wh) throw new NotFoundException('Warehouse not found');

    const stock = await this.prisma.stockBalance.aggregate({
      where: { tenantId, warehouseId, quantityOnHand: { gt: 0 } },
      _sum: { quantityOnHand: true },
    });
    if (Number(stock._sum.quantityOnHand ?? 0) > 0) {
      throw new BadRequestException('Cannot delete warehouse with stock on hand. Transfer stock first.');
    }

    const pendingTransfer = await this.prisma.manufactureStockTransfer.count({
      where: {
        tenantId,
        status: { in: ['DRAFT', 'APPROVED', 'DISPATCHED', 'IN_TRANSIT'] },
        OR: [{ fromWarehouseId: warehouseId }, { toWarehouseId: warehouseId }],
      },
    });
    if (pendingTransfer > 0) {
      throw new BadRequestException('Cannot delete warehouse with open stock transfers');
    }

    await this.prisma.warehouse.update({
      where: { id: warehouseId },
      data: { deletedAt: new Date(), status: EntityStatus.INACTIVE, updatedBy },
    });

    return { deleted: true };
  }

  async updateWarehouseProfile(
    tenantId: string,
    warehouseId: string,
    dto: {
      gstin?: string | null;
      stateCode?: string | null;
      state?: string | null;
      city?: string | null;
      pincode?: string | null;
      legalEntityId?: string | null;
      warehouseKind?: WarehouseKind | string;
      isTransitHub?: boolean;
    },
    updatedBy?: string,
  ) {
    const wh = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId, deletedAt: null },
    });
    if (!wh) throw new NotFoundException('Warehouse not found');

    const gstin = dto.gstin?.trim().toUpperCase() ?? wh.gstin;
    const stateCode = dto.stateCode?.trim() ?? (gstin ? stateCodeFromGstin(gstin) : wh.stateCode);

    const updated = await this.prisma.warehouse.update({
      where: { id: warehouseId },
      data: {
        gstin: dto.gstin === null ? null : gstin,
        stateCode: dto.stateCode === null ? null : stateCode,
        state: dto.state?.trim() ?? wh.state,
        city: dto.city?.trim() ?? wh.city,
        pincode: dto.pincode?.trim() ?? wh.pincode,
        legalEntityId: dto.legalEntityId === null ? null : dto.legalEntityId ?? wh.legalEntityId,
        warehouseKind: (dto.warehouseKind as WarehouseKind | undefined) ?? wh.warehouseKind,
        isTransitHub: dto.isTransitHub ?? wh.isTransitHub,
        updatedBy,
      },
      include: { branch: { select: { id: true, name: true, code: true, state: true, stateCode: true } } },
    });

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    return {
      warehouse: this.mapWarehouse(
        updated,
        settings?.gstin ?? null,
        settings?.stateCode ?? stateCodeFromGstin(settings?.gstin),
      ),
    };
  }

  async previewTransfer(
    tenantId: string,
    fromWarehouseId: string,
    toWarehouseId: string,
    lines: Array<{
      variantId: string;
      quantity: number;
      unitCost?: number;
      lotNo?: string;
      expiryDate?: string;
      productionBatchId?: string;
    }>,
  ) {
    const { source, dest } = await this.resolveWarehousePair(tenantId, fromWarehouseId, toWarehouseId);
    const enriched = await this.enrichTransferLines(tenantId, fromWarehouseId, lines);
    const tax = computeTransferTax(source, dest, enriched);
    return { preview: tax };
  }

  async listTransfers(tenantId: string, status?: string, warehouseId?: string) {
    const transfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        ...(status && status !== 'all'
          ? { status: status as ManufactureStockTransferStatus }
          : {}),
        ...(warehouseId
          ? { OR: [{ fromWarehouseId: warehouseId }, { toWarehouseId: warehouseId }] }
          : {}),
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const whIds = [
      ...new Set(
        transfers.flatMap((t) => [
          t.fromWarehouseId,
          t.toWarehouseId,
          t.transitWarehouseId,
        ]).filter(Boolean) as string[],
      ),
    ];
    const variantIds = [...new Set(transfers.flatMap((t) => t.lines.map((l) => l.tenantProductVariantId)))];

    const [warehouses, variants] = await Promise.all([
      this.prisma.warehouse.findMany({
        where: { id: { in: whIds } },
        select: {
          id: true,
          name: true,
          code: true,
          gstin: true,
          state: true,
          stateCode: true,
          city: true,
        },
      }),
      variantIds.length
        ? this.prisma.tenantProductVariant.findMany({
            where: { id: { in: variantIds } },
            include: {
              tenantProduct: { select: { id: true, name: true, code: true } },
              baseUom: { select: { code: true } },
            },
          })
        : [],
    ]);
    const whMap = new Map(warehouses.map((w) => [w.id, w]));
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    return {
      transfers: transfers.map((t) =>
        this.mapTransferRow(t, whMap, variantMap),
      ),
    };
  }

  async getTransfer(tenantId: string, id: string) {
    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id, tenantId },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!transfer) throw new NotFoundException('Stock transfer not found');

    const variantIds = transfer.lines.map((l) => l.tenantProductVariantId);
    const [fromWh, toWh, transitWh, variants] = await Promise.all([
      this.prisma.warehouse.findFirst({ where: { id: transfer.fromWarehouseId } }),
      this.prisma.warehouse.findFirst({ where: { id: transfer.toWarehouseId } }),
      transfer.transitWarehouseId
        ? this.prisma.warehouse.findFirst({ where: { id: transfer.transitWarehouseId } })
        : null,
      variantIds.length
        ? this.prisma.tenantProductVariant.findMany({
            where: { id: { in: variantIds } },
            include: {
              tenantProduct: { select: { id: true, name: true, code: true } },
              baseUom: { select: { code: true } },
            },
          })
        : [],
    ]);
    const whMap = new Map(
      [fromWh, toWh, transitWh].filter(Boolean).map((w) => [w!.id, w!]),
    );
    const variantMap = new Map(variants.map((v) => [v.id, v]));
    const mapped = this.mapTransferRow(transfer, whMap, variantMap);
    const enriched = await this.enrichTransferDetail(tenantId, transfer, mapped, whMap);
    return { transfer: enriched };
  }

  async createTransfer(
    tenantId: string,
    dto: {
      fromWarehouseId: string;
      toWarehouseId: string;
      transferDate: string;
      lines: Array<{
        variantId: string;
        quantity: number;
        unitCost?: number;
        lotNo?: string;
        expiryDate?: string;
        productionBatchId?: string;
      }>;
      vehicleNo?: string;
      fleetVehicleId?: string;
      transporterName?: string;
      lrNo?: string;
      transitWarehouseId?: string;
      ewayBillNo?: string;
      notes?: string;
      interCompanyPurchaseOrderId?: string;
      /** Child depot inward when plant billed but no ST yet — relax billed-qty check on IC-PO. */
      depotReceiveBootstrap?: boolean;
    },
    createdBy?: string,
  ) {
    if (dto.fromWarehouseId === dto.toWarehouseId) {
      throw new BadRequestException('Source and destination warehouse must differ');
    }

    let icPoPlantNotes: string | undefined;
    if (dto.interCompanyPurchaseOrderId) {
      const ctx = await this.interCompany.validateIcPoPlantStockTransfer(
        tenantId,
        dto.interCompanyPurchaseOrderId,
        dto.fromWarehouseId,
        dto.toWarehouseId,
        dto.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
        dto.depotReceiveBootstrap ? { depotReceiveBootstrap: true } : undefined,
      );
      icPoPlantNotes = ctx.notes;
    }

    const transitWarehouseId = dto.transitWarehouseId
      ? await this.assertTransitWarehouse(tenantId, dto.transitWarehouseId, dto.fromWarehouseId, dto.toWarehouseId)
      : null;

    const { source, dest } = await this.resolveWarehousePair(
      tenantId,
      dto.fromWarehouseId,
      dto.toWarehouseId,
    );
    const [fromWhRow, toWhRow] = await Promise.all([
      this.prisma.warehouse.findFirst({
        where: { id: dto.fromWarehouseId, tenantId, deletedAt: null },
        select: {
          name: true,
          legalEntityId: true,
          businessUnitId: true,
          branch: { select: { legalEntityId: true } },
        },
      }),
      this.prisma.warehouse.findFirst({
        where: { id: dto.toWarehouseId, tenantId, deletedAt: null },
        select: {
          name: true,
          legalEntityId: true,
          businessUnitId: true,
          branch: { select: { legalEntityId: true } },
        },
      }),
    ]);
    if (fromWhRow && toWhRow && !dto.interCompanyPurchaseOrderId) {
      assertIntraLegalEntityStockTransfer(fromWhRow, toWhRow, {
        fromLabel: fromWhRow.name,
        toLabel: toWhRow.name,
      });
    }
    const enriched = await this.enrichTransferLines(
      tenantId,
      dto.fromWarehouseId,
      dto.lines,
      { skipSourceStockCheck: Boolean(dto.interCompanyPurchaseOrderId) },
    );
    const tax = computeTransferTax(source, dest, enriched);

    const transferNo = await this.nextTransferNo(tenantId);
    const transferDate = new Date(dto.transferDate);

    let fleetVehicleId: string | undefined = dto.fleetVehicleId;
    let vehicleNo = dto.vehicleNo?.trim();
    if (fleetVehicleId) {
      const fv = await this.prisma.manufactureFleetVehicle.findFirst({
        where: { id: fleetVehicleId, tenantId },
      });
      if (fv) vehicleNo = fv.registrationNo;
    }

    const transfer = await this.prisma.manufactureStockTransfer.create({
      data: {
        tenantId,
        transferNo,
        fromWarehouseId: dto.fromWarehouseId,
        toWarehouseId: dto.toWarehouseId,
        transitWarehouseId,
        status: ManufactureStockTransferStatus.DRAFT,
        documentType: tax.documentType,
        transferDate,
        sourceGstin: tax.sourceGstin,
        destGstin: tax.destGstin,
        sourceStateCode: tax.sourceStateCode,
        destStateCode: tax.destStateCode,
        placeOfSupply: tax.placeOfSupply,
        isInterState: tax.isInterState,
        fleetVehicleId,
        vehicleNo,
        transporterName: dto.transporterName?.trim(),
        lrNo: dto.lrNo?.trim(),
        ewayBillNo: dto.ewayBillNo?.trim(),
        taxableTotal: tax.taxableTotal,
        cgstTotal: tax.cgstTotal,
        sgstTotal: tax.sgstTotal,
        igstTotal: tax.igstTotal,
        grandTotal: tax.grandTotal,
        sourceLegalEntityId:
          fromWhRow?.legalEntityId ?? fromWhRow?.branch?.legalEntityId ?? null,
        destLegalEntityId: toWhRow?.legalEntityId ?? toWhRow?.branch?.legalEntityId ?? null,
        sourceBusinessUnitId: fromWhRow?.businessUnitId ?? null,
        destBusinessUnitId: toWhRow?.businessUnitId ?? null,
        notes: [icPoPlantNotes, dto.notes?.trim()].filter(Boolean).join('\n') || null,
        createdBy,
        lines: {
          create: tax.lines.map((line, i) => ({
            tenantId,
            tenantProductVariantId: line.variantId,
            hsnCode: line.hsnCode,
            gstPercent: line.gstPercent,
            quantity: line.quantity,
            unitCost: line.unitCost,
            taxableValue: line.taxableValue,
            cgstAmount: line.cgstAmount,
            sgstAmount: line.sgstAmount,
            igstAmount: line.igstAmount,
            lineTotal: line.lineTotal,
            lotNo: line.lotNo?.trim() || null,
            expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
            productionBatchId: line.productionBatchId || null,
            sortOrder: i,
          })),
        },
      },
      include: { lines: true },
    });

    return this.getTransfer(tenantId, transfer.id);
  }

  async updateTransfer(
    tenantId: string,
    id: string,
    dto: {
      transferDate?: string;
      lines?: Array<{
        variantId: string;
        quantity: number;
        unitCost?: number;
        lotNo?: string;
        expiryDate?: string;
        productionBatchId?: string;
      }>;
      transitWarehouseId?: string | null;
      vehicleNo?: string;
      fleetVehicleId?: string | null;
      transporterName?: string;
      lrNo?: string;
      notes?: string;
    },
  ) {
    const transfer = await this.getTransferOrThrow(tenantId, id);
    if (transfer.status !== ManufactureStockTransferStatus.DRAFT) {
      throw new BadRequestException('Only draft transfers can be edited');
    }

    let transitWarehouseId = transfer.transitWarehouseId;
    if (dto.transitWarehouseId !== undefined) {
      transitWarehouseId = dto.transitWarehouseId
        ? await this.assertTransitWarehouse(
            tenantId,
            dto.transitWarehouseId,
            transfer.fromWarehouseId,
            transfer.toWarehouseId,
          )
        : null;
    }

    const lines = dto.lines ?? transfer.lines.map((l) => ({
      variantId: l.tenantProductVariantId,
      quantity: Number(l.quantity),
      unitCost: Number(l.unitCost),
      lotNo: (l as { lotNo?: string | null }).lotNo ?? undefined,
      expiryDate: (l as { expiryDate?: Date | string | null }).expiryDate
        ? String((l as { expiryDate?: Date | string | null }).expiryDate).slice(0, 10)
        : undefined,
      productionBatchId: (l as { productionBatchId?: string | null }).productionBatchId ?? undefined,
    }));

    const { source, dest } = await this.resolveWarehousePair(
      tenantId,
      transfer.fromWarehouseId,
      transfer.toWarehouseId,
    );
    const enriched = await this.enrichTransferLines(tenantId, transfer.fromWarehouseId, lines);
    const tax = computeTransferTax(source, dest, enriched);

    let fleetVehicleId =
      dto.fleetVehicleId !== undefined ? dto.fleetVehicleId : transfer.fleetVehicleId;
    let vehicleNo =
      dto.vehicleNo !== undefined ? dto.vehicleNo?.trim() || null : transfer.vehicleNo;
    if (dto.fleetVehicleId) {
      const fv = await this.prisma.manufactureFleetVehicle.findFirst({
        where: { id: dto.fleetVehicleId, tenantId },
      });
      if (fv) vehicleNo = fv.registrationNo;
    } else if (dto.fleetVehicleId === null) {
      fleetVehicleId = null;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.manufactureStockTransferLine.deleteMany({ where: { transferId: id } });
      await tx.manufactureStockTransfer.update({
        where: { id },
        data: {
          transferDate: dto.transferDate ? new Date(dto.transferDate) : transfer.transferDate,
          documentType: tax.documentType,
          sourceGstin: tax.sourceGstin,
          destGstin: tax.destGstin,
          sourceStateCode: tax.sourceStateCode,
          destStateCode: tax.destStateCode,
          placeOfSupply: tax.placeOfSupply,
          isInterState: tax.isInterState,
          transitWarehouseId,
          fleetVehicleId,
          vehicleNo,
          transporterName:
            dto.transporterName !== undefined
              ? dto.transporterName?.trim() || null
              : transfer.transporterName,
          lrNo: dto.lrNo !== undefined ? dto.lrNo?.trim() || null : transfer.lrNo,
          notes: dto.notes !== undefined ? dto.notes?.trim() || null : transfer.notes,
          taxableTotal: tax.taxableTotal,
          cgstTotal: tax.cgstTotal,
          sgstTotal: tax.sgstTotal,
          igstTotal: tax.igstTotal,
          grandTotal: tax.grandTotal,
          lines: {
            create: tax.lines.map((line, i) => ({
              tenantId,
              tenantProductVariantId: line.variantId,
              hsnCode: line.hsnCode,
              gstPercent: line.gstPercent,
              quantity: line.quantity,
              unitCost: line.unitCost,
              taxableValue: line.taxableValue,
              cgstAmount: line.cgstAmount,
              sgstAmount: line.sgstAmount,
              igstAmount: line.igstAmount,
              lineTotal: line.lineTotal,
              lotNo: line.lotNo?.trim() || null,
              expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
              productionBatchId: line.productionBatchId || null,
              sortOrder: i,
            })),
          },
        },
      });
    });

    return this.getTransfer(tenantId, id);
  }

  async approveTransfer(tenantId: string, id: string, userId?: string) {
    const transfer = await this.getTransferOrThrow(tenantId, id);
    if (transfer.status !== ManufactureStockTransferStatus.DRAFT) {
      throw new BadRequestException('Only draft transfers can be approved');
    }

    await this.prisma.manufactureStockTransfer.update({
      where: { id },
      data: {
        status: ManufactureStockTransferStatus.APPROVED,
        approvedAt: new Date(),
        approvedBy: userId,
      },
    });

    return this.getTransfer(tenantId, id);
  }

  async bulkApproveDraftTransfers(
    tenantId: string,
    opts: { ids?: string[]; reorderDraftsOnly?: boolean; autoDispatch?: boolean },
    userId?: string,
  ) {
    const where: {
      tenantId: string;
      status: typeof ManufactureStockTransferStatus.DRAFT;
      id?: { in: string[] };
      notes?: { contains: string };
    } = {
      tenantId,
      status: ManufactureStockTransferStatus.DRAFT,
    };
    if (opts.ids?.length) {
      where.id = { in: opts.ids };
    }
    if (opts.reorderDraftsOnly) {
      where.notes = { contains: 'Reorder draft' };
    }

    const drafts = await this.prisma.manufactureStockTransfer.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      take: opts.ids?.length ? opts.ids.length : 50,
      select: { id: true, transferNo: true },
    });

    const approved: Array<{ id: string; transferNo: string }> = [];
    const failed: Array<{ id: string; transferNo: string; message: string }> = [];
    const dispatched: Array<{ id: string; transferNo: string }> = [];
    const dispatchFailed: Array<{ id: string; transferNo: string; message: string }> = [];

    for (const row of drafts) {
      try {
        await this.approveTransfer(tenantId, row.id, userId);
        approved.push({ id: row.id, transferNo: row.transferNo });
        if (opts.autoDispatch) {
          try {
            await this.dispatchTransfer(tenantId, row.id, undefined, userId);
            dispatched.push({ id: row.id, transferNo: row.transferNo });
          } catch (e) {
            dispatchFailed.push({
              id: row.id,
              transferNo: row.transferNo,
              message: e instanceof Error ? e.message : String(e),
            });
          }
        }
      } catch (e) {
        failed.push({
          id: row.id,
          transferNo: row.transferNo,
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }

    const parts = [];
    if (approved.length) parts.push(`approved ${approved.length}`);
    if (dispatched.length) parts.push(`dispatched ${dispatched.length}`);

    return {
      message: parts.length ? parts.join(', ') : 'No draft transfers approved',
      approved,
      failed,
      dispatched,
      dispatchFailed,
    };
  }

  async dispatchTransfer(
    tenantId: string,
    id: string,
    dto?: {
      vehicleNo?: string;
      transporterName?: string;
      driverName?: string;
      driverMobile?: string;
      lrNo?: string;
      ewayBillNo?: string;
      generateEwayBill?: boolean;
    },
    userId?: string,
  ) {
    const transfer = await this.getTransferOrThrow(tenantId, id);
    if (
      transfer.status !== ManufactureStockTransferStatus.APPROVED &&
      transfer.status !== ManufactureStockTransferStatus.DRAFT
    ) {
      throw new BadRequestException('Transfer must be draft or approved before dispatch');
    }

    let generatedEwayBillNo: string | undefined;
    if (dto?.generateEwayBill) {
      generatedEwayBillNo = await this.ewayBill.tryGenerateForDispatch(tenantId, id, {
        vehicleNo: dto.vehicleNo,
        transporterName: dto.transporterName,
        lrNo: dto.lrNo,
      });
    }

    const grandTotal = Number(transfer.grandTotal);
    const ewayBillNo =
      dto?.ewayBillNo?.trim() ??
      generatedEwayBillNo ??
      transfer.ewayBillNo;
    if (
      isDispatchEwayEnforced() &&
      isEwayBillRequired(grandTotal, transfer.documentType) &&
      !ewayBillNo
    ) {
      throw new BadRequestException(
        'E-way bill number is required for this transfer (inter-GSTIN invoice, value ≥ ₹50,000)',
      );
    }

    const icPoPlantDelivery = isIcPoPlantDeliveryTransfer(transfer.notes);
    const transitWarehouseId = icPoPlantDelivery
      ? null
      : (transfer.transitWarehouseId ??
        (await this.resolveDefaultTransitWarehouse(
          tenantId,
          transfer.fromWarehouseId,
          transfer.toWarehouseId,
        )));

    const entryDate = new Date();
    await this.prisma.$transaction(async () => {
      for (const line of transfer.lines) {
        if (!icPoPlantDelivery) {
          await this.inventory.postTransferOut({
            tenantId,
            warehouseId: transfer.fromWarehouseId,
            variantId: line.tenantProductVariantId,
            quantityOut: Number(line.quantity),
            entryDate,
            unitCost: Number(line.unitCost),
            notes: `ST:${transfer.transferNo}:OUT`,
            createdBy: userId,
          });
        }
        if (transitWarehouseId && !icPoPlantDelivery) {
          await this.inventory.postTransferIn({
            tenantId,
            warehouseId: transitWarehouseId,
            variantId: line.tenantProductVariantId,
            quantityIn: Number(line.quantity),
            entryDate,
            unitCost: Number(line.unitCost),
            notes: `ST:${transfer.transferNo}:TRANSIT-IN`,
            createdBy: userId,
          });
        }
      }

      const driverTrackToken = transfer.driverTrackToken ?? randomBytes(24).toString('hex');
      const vehicleNo = dto?.vehicleNo?.trim() ?? transfer.vehicleNo;
      const driverName = dto?.driverName?.trim() ?? transfer.driverName;
      const driverMobile = dto?.driverMobile?.trim() ?? transfer.driverMobile;

      await this.prisma.manufactureStockTransfer.update({
        where: { id },
        data: {
          status: ManufactureStockTransferStatus.IN_TRANSIT,
          transitWarehouseId,
          dispatchDate: entryDate,
          dispatchedAt: new Date(),
          dispatchedBy: userId,
          vehicleNo,
          transporterName: dto?.transporterName?.trim() ?? transfer.transporterName,
          driverName,
          driverMobile,
          driverTrackToken,
          lrNo: dto?.lrNo?.trim() ?? transfer.lrNo,
          ewayBillNo,
          ...(transfer.status === ManufactureStockTransferStatus.DRAFT
            ? { approvedAt: new Date(), approvedBy: userId }
            : {}),
        },
      });

      const existingPass = await this.prisma.manufactureGatePass.findFirst({
        where: { stockTransferId: id },
      });
      if (!existingPass && !icPoPlantDelivery) {
        const passNo = await this.nextGatePassNo(tenantId, this.prisma);
        const qrToken = randomBytes(24).toString('hex');
        const itemsSummary = `Stock transfer ${transfer.transferNo} · ${transfer.lines.length} FG line(s) · ₹${grandTotal}`;
        await this.prisma.manufactureGatePass.create({
          data: {
            tenantId,
            passNo,
            qrToken,
            stockTransferId: id,
            vehicleNo,
            driverName,
            driverMobile,
            itemsSummary: `Stock transfer ${transfer.transferNo}: ${itemsSummary}`,
            status: ManufactureGatePassStatus.PENDING,
            createdBy: userId,
          },
        });
      }
      if (!existingPass && icPoPlantDelivery) {
        const passNo = await this.nextGatePassNo(tenantId, this.prisma);
        const qrToken = randomBytes(24).toString('hex');
        const itemsSummary = `Child depot delivery ${transfer.transferNo} · ${transfer.lines.length} FG line(s)`;
        await this.prisma.manufactureGatePass.create({
          data: {
            tenantId,
            passNo,
            qrToken,
            stockTransferId: id,
            vehicleNo,
            driverName,
            driverMobile,
            itemsSummary,
            notes: 'Child company gate — scan on arrival at depot or before outlet dispatch',
            status: ManufactureGatePassStatus.PENDING,
            createdBy: userId,
          },
        });
      }
    });

    const notes = transfer.notes ?? '';
    if (/Branch stock request BSR-/i.test(notes)) {
      try {
        await this.interCompany.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, {});
      } catch {
        /* BSR link is best-effort */
      }
    }

    return this.getTransfer(tenantId, id);
  }

  /**
   * One hidden delivery ST per IC-PO internal bill (pcs qty) — child depot inward uses this, not stock transfers UI.
   */
  async ensureIcPoPlantDeliveryTransferForPo(
    tenantId: string,
    poId: string,
    supplyBillId: string,
    userId?: string,
  ) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { id: poId, tenantId, poCategory: ManufacturePoCategory.INTER_COMPANY },
      include: { lines: true },
    });
    if (!po) return { created: false as const, reason: 'po_not_found' };

    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: supplyBillId, tenantId },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!bill?.lines.length) return { created: false as const, reason: 'no_bill_lines' };

    const existingForBill = await this.prisma.manufactureStockTransfer.findFirst({
      where: {
        tenantId,
        toWarehouseId: po.warehouseId,
        status: { not: ManufactureStockTransferStatus.CANCELLED },
        notes: { contains: bill.billNo, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existingForBill) {
      return {
        created: false as const,
        reason: 'transfer_exists' as const,
        transferId: existingForBill.id,
      };
    }

    const sellerId =
      po.sellerLegalEntityId ??
      (await this.interCompany.getPrimaryLegalEntity(tenantId)).id;
    const fromWh = await this.interCompany.resolvePrimaryFactoryWarehouse(tenantId, sellerId);

    const poVariantIds = po.lines.map((l) => l.tenantProductVariantId);
    const lines = await this.interCompany.mapBillLinesToIcPoPlantTransferLines(
      tenantId,
      poVariantIds,
      bill.lines,
    );
    if (!lines.length) return { created: false as const, reason: 'no_stock_qty' };

    const created = await this.createTransfer(
      tenantId,
      {
        fromWarehouseId: fromWh.id,
        toWarehouseId: po.warehouseId,
        transferDate: bill.billDate.toISOString().slice(0, 10),
        lines,
        interCompanyPurchaseOrderId: po.id,
        depotReceiveBootstrap: true,
        notes: icPoPlantDeliveryNotes(po.poNo, bill.billNo),
      },
      userId,
    );
    return {
      created: true as const,
      transferId: created.transfer.id,
      transferNo: created.transfer.transferNo,
    };
  }

  /** Backfill child-depot gate passes when transfer was dispatched before GP creation existed. */
  async ensureChildDepotGatePassesForWarehouse(
    tenantId: string,
    depotWarehouseId: string,
    userId?: string,
  ) {
    const transfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        OR: [{ toWarehouseId: depotWarehouseId }, { fromWarehouseId: depotWarehouseId }],
        status: {
          in: [
            ManufactureStockTransferStatus.DISPATCHED,
            ManufactureStockTransferStatus.IN_TRANSIT,
            ManufactureStockTransferStatus.RECEIVED,
          ],
        },
        gatePass: null,
      },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    if (!transfers.length) return { created: 0 };

    const whIds = [...new Set(transfers.flatMap((t) => [t.fromWarehouseId, t.toWarehouseId]))];
    const whRows = await this.prisma.warehouse.findMany({
      where: { tenantId, id: { in: whIds } },
      select: { id: true, warehouseKind: true },
    });
    const kindById = new Map(whRows.map((w) => [w.id, w.warehouseKind]));

    let created = 0;
    for (const transfer of transfers) {
      const icPo = isIcPoPlantDeliveryTransfer(transfer.notes);
      const fromDepot = kindById.get(transfer.fromWarehouseId) === WarehouseKind.DEPOT;
      const toDepot = kindById.get(transfer.toWarehouseId) === WarehouseKind.DEPOT;
      if (!icPo && !fromDepot && !toDepot) continue;

      const passNo = await this.nextGatePassNo(tenantId, this.prisma);
      const qrToken = randomBytes(24).toString('hex');
      const itemsSummary = icPo
        ? `Child depot delivery ${transfer.transferNo} · ${transfer.lines.length} FG line(s)`
        : `Depot dispatch ${transfer.transferNo} · ${transfer.lines.length} FG line(s)`;
      await this.prisma.manufactureGatePass.create({
        data: {
          tenantId,
          passNo,
          qrToken,
          stockTransferId: transfer.id,
          vehicleNo: transfer.vehicleNo,
          driverName: transfer.driverName,
          driverMobile: transfer.driverMobile,
          itemsSummary,
          notes: icPo
            ? 'Child company gate — scan on arrival at depot or before outlet dispatch'
            : 'Child company gate — depot ↔ outlet dispatch',
          status: ManufactureGatePassStatus.PENDING,
          createdBy: userId,
        },
      });
      created += 1;
    }
    return { created };
  }

  /** Bill to child: dispatch plant→depot ST (no factory gate) and sync outlet stock requests. */
  async dispatchIcPoPlantDeliveryForBill(
    tenantId: string,
    supplyBillId: string,
    userId?: string,
    interCompany?: ManufacturingInterCompanyService,
  ) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: supplyBillId, tenantId, saleChannel: 'INTERNAL' },
      select: { id: true, billNo: true, notes: true },
    });
    if (!bill) return { dispatched: false as const, reason: 'no_bill' };

    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: {
        tenantId,
        status: { not: ManufactureStockTransferStatus.CANCELLED },
        notes: { contains: bill.billNo, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (!transfer) return { dispatched: false as const, reason: 'no_transfer' };

    const ic = interCompany ?? this.interCompany;
    const poNo = ManufacturingInterCompanyService.parseIcPoNoFromText(bill.notes);
    const dispatch = await this.tryDispatchIcPoPlantDeliveryAfterGateExit(
      tenantId,
      { notes: bill.notes },
      userId,
      ic,
    );
    if (dispatch.dispatched && poNo && ic) {
      await ic.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, { poNos: [poNo] });
    }
    return { ...dispatch, transferId: transfer.id };
  }

  /**
   * Gate-approved internal bills can lack a plant→depot ST when an earlier bill on the same IC-PO
   * already created one. Creates one transfer per plant sale bill (deduped by bill no in notes).
   */
  async backfillMissingIcPlantDeliveryTransfers(
    tenantId: string,
    depotWarehouseId: string,
    userId?: string,
    limit = 40,
  ) {
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        saleChannel: 'INTERNAL',
        gatePass: { status: ManufactureGatePassStatus.EXIT_APPROVED },
      },
      select: { id: true, billNo: true, notes: true },
      orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    });
    let created = 0;
    for (const bill of bills) {
      const hasSt = await this.prisma.manufactureStockTransfer.findFirst({
        where: {
          tenantId,
          toWarehouseId: depotWarehouseId,
          status: { not: ManufactureStockTransferStatus.CANCELLED },
          notes: { contains: bill.billNo, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (hasSt) continue;

      const poNo = ManufacturingInterCompanyService.parseIcPoNoFromText(bill.notes);
      if (!poNo) continue;
      const po = await this.prisma.manufacturePurchaseOrder.findFirst({
        where: {
          tenantId,
          poNo,
          poCategory: ManufacturePoCategory.INTER_COMPANY,
          warehouseId: depotWarehouseId,
        },
        select: { id: true },
      });
      if (!po) continue;

      try {
        const result = await this.ensureIcPoPlantDeliveryTransferForPo(
          tenantId,
          po.id,
          bill.id,
          userId,
        );
        if (result.created) {
          created += 1;
          await this.tryDispatchIcPoPlantDeliveryAfterGateExit(
            tenantId,
            { notes: bill.notes },
            userId,
            this.interCompany,
          );
        }
      } catch {
        /* stock / validation — skip */
      }
    }
    return { created };
  }

  /** After internal-sale gate exit, move linked IC-PO plant delivery transfer to in transit. */
  async tryDispatchIcPoPlantDeliveryAfterGateExit(
    tenantId: string,
    bill: { notes: string | null },
    userId?: string,
    interCompany?: ManufacturingInterCompanyService,
  ) {
    const ic = interCompany ?? this.interCompany;
    const poNo = ManufacturingInterCompanyService.parseIcPoNoFromText(bill.notes);
    if (!poNo) return { dispatched: false as const, reason: 'no_po_on_bill' };

    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: {
        tenantId,
        poNo,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
      },
    });
    if (!po) return { dispatched: false as const, reason: 'po_not_found' };

    const meta = await ic.attachLinkedTransferMeta(tenantId, [
      {
        poNo: po.poNo,
        warehouseId: po.warehouseId,
        orderDate: po.orderDate.toISOString().slice(0, 10),
        lines: [],
      },
    ]);
    const link = meta.get(po.poNo);
    if (!link) return { dispatched: false as const, reason: 'no_stock_transfer' };

    const { transfer } = await this.getTransfer(tenantId, link.id);
    if (
      transfer.status === ManufactureStockTransferStatus.IN_TRANSIT ||
      transfer.status === ManufactureStockTransferStatus.DISPATCHED ||
      transfer.status === ManufactureStockTransferStatus.RECEIVED
    ) {
      return { dispatched: false as const, reason: 'already_in_transit' };
    }
    if (
      transfer.status !== ManufactureStockTransferStatus.DRAFT &&
      transfer.status !== ManufactureStockTransferStatus.APPROVED
    ) {
      return { dispatched: false as const, reason: `status_${transfer.status}` };
    }

    await this.dispatchTransfer(tenantId, link.id, {}, userId);
    await ic.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, { poNos: [po.poNo] });
    return { dispatched: true as const, transferNo: transfer.transferNo };
  }

  async getDriverTrackSession(token: string) {
    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { driverTrackToken: token.trim() },
      include: {
        lines: true,
      },
    });
    if (!transfer) throw new NotFoundException('Invalid driver track link');
    if (
      transfer.status !== ManufactureStockTransferStatus.IN_TRANSIT &&
      transfer.status !== ManufactureStockTransferStatus.DISPATCHED
    ) {
      throw new BadRequestException('This transfer is not in transit');
    }

    const [fromWh, toWh] = await Promise.all([
      this.prisma.warehouse.findFirst({ where: { id: transfer.fromWarehouseId } }),
      this.prisma.warehouse.findFirst({ where: { id: transfer.toWarehouseId } }),
    ]);

    return {
      transfer: {
        transferNo: transfer.transferNo,
        status: transfer.status,
        vehicleNo: transfer.vehicleNo,
        driverName: transfer.driverName,
        fromWarehouse: fromWh?.name ?? null,
        toWarehouse: toWh?.name ?? null,
        dispatchedAt: transfer.dispatchedAt?.toISOString() ?? null,
        lastLocationAt: transfer.lastLocationAt?.toISOString() ?? null,
        lastLat: transfer.lastLat != null ? Number(transfer.lastLat) : null,
        lastLng: transfer.lastLng != null ? Number(transfer.lastLng) : null,
      },
    };
  }

  async recordDriverLocation(dto: { token: string; latitude: number; longitude: number; accuracyM?: number }) {
    const token = dto.token.trim();
    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { driverTrackToken: token },
    });
    if (!transfer) throw new NotFoundException('Invalid driver track link');
    if (
      transfer.status !== ManufactureStockTransferStatus.IN_TRANSIT &&
      transfer.status !== ManufactureStockTransferStatus.DISPATCHED
    ) {
      throw new BadRequestException('Location tracking is only active while in transit');
    }

    const recordedAt = new Date();
    await this.prisma.$transaction([
      this.prisma.manufactureStockTransferLocationPing.create({
        data: {
          tenantId: transfer.tenantId,
          transferId: transfer.id,
          latitude: dto.latitude,
          longitude: dto.longitude,
          accuracyM: dto.accuracyM ?? null,
          source: 'DRIVER_WEB',
          recordedAt,
        },
      }),
      this.prisma.manufactureStockTransfer.update({
        where: { id: transfer.id },
        data: {
          lastLat: dto.latitude,
          lastLng: dto.longitude,
          lastLocationAt: recordedAt,
        },
      }),
    ]);

    return { ok: true, recordedAt: recordedAt.toISOString() };
  }

  async receiveTransfer(
    tenantId: string,
    id: string,
    userId?: string,
    receipt?: {
      lines?: Array<{
        variantId: string;
        receivedQty: number;
        damageQty?: number;
        damageNote?: string;
      }>;
      notes?: string;
      /** IC-PO plant delivery — received qty is in stock pcs (from bill CASE×N). */
      icPoPlantBillNo?: string;
    },
  ) {
    const transfer = await this.getTransferOrThrow(tenantId, id);
    if (
      transfer.status !== ManufactureStockTransferStatus.IN_TRANSIT &&
      transfer.status !== ManufactureStockTransferStatus.DISPATCHED
    ) {
      throw new BadRequestException('Transfer must be in transit to receive');
    }

    const receiptByVariant = new Map(
      (receipt?.lines ?? []).map((l) => [l.variantId, l]),
    );

    const icPoPlantDelivery = isIcPoPlantDeliveryTransfer(transfer.notes);
    const transitWarehouseId = icPoPlantDelivery ? null : transfer.transitWarehouseId;
    const entryDate = new Date();
    const receiveSummary: Array<{
      variantId: string;
      dispatchedQty: number;
      receivedQty: number;
      damageQty: number;
      goodQty: number;
      shortageQty: number;
      damageNote?: string;
    }> = [];

    try {
      await this.prisma.$transaction(async () => {
      if (icPoPlantDelivery) {
        const byVariant = new Map<string, typeof transfer.lines>();
        for (const line of transfer.lines) {
          const vid = line.tenantProductVariantId;
          const list = byVariant.get(vid) ?? [];
          list.push(line);
          byVariant.set(vid, list);
        }

        for (const [variantId, tLines] of byVariant) {
          const dispatchedTotal =
            Math.round(tLines.reduce((s, l) => s + Number(l.quantity), 0) * 100) / 100;
          const row = receiptByVariant.get(variantId);
          let remainingReceived = row ? Number(row.receivedQty) : dispatchedTotal;
          if (remainingReceived < 0 || remainingReceived > dispatchedTotal) {
            throw new BadRequestException(
              `Received qty must be between 0 and dispatched qty (${dispatchedTotal} pcs)`,
            );
          }
          const damageBudget = row
            ? Math.min(Math.max(Number(row.damageQty ?? 0), 0), remainingReceived)
            : 0;
          let damageLeft = damageBudget;
          const damageNote = row?.damageNote?.trim() || undefined;

          for (const line of tLines) {
            const dispatchedQty = Math.round(Number(line.quantity) * 100) / 100;
            const receivedQty = row ? Math.min(remainingReceived, dispatchedQty) : dispatchedQty;
            remainingReceived = Math.round((remainingReceived - receivedQty) * 100) / 100;
            const damageQty = row ? Math.min(damageLeft, receivedQty) : 0;
            damageLeft = Math.round((damageLeft - damageQty) * 100) / 100;
            const goodQty = receivedQty - damageQty;
            const shortageQty = dispatchedQty - receivedQty;

            if (receivedQty > 0) {
              await this.inventory.postTransferIn({
                tenantId,
                warehouseId: transfer.toWarehouseId,
                variantId,
                quantityIn: receivedQty,
                entryDate,
                unitCost: Number(line.unitCost),
                notes: `ST:${transfer.transferNo}:IN`,
                createdBy: userId,
              });
              if (damageQty > 0) {
                await this.inventory.postWasteOut({
                  tenantId,
                  warehouseId: transfer.toWarehouseId,
                  variantId,
                  quantityOut: damageQty,
                  entryDate,
                  unitCost: Number(line.unitCost),
                  notes: `ST:${transfer.transferNo}:DAMAGE${damageNote ? ` — ${damageNote}` : ''}`,
                  createdBy: userId,
                });
              }
            }

            receiveSummary.push({
              variantId,
              dispatchedQty,
              receivedQty,
              damageQty,
              goodQty,
              shortageQty,
              damageNote,
            });
          }
        }
      } else {
      for (const line of transfer.lines) {
        const variantId = line.tenantProductVariantId;
        const dispatchedQty = Number(line.quantity);
        const row = receiptByVariant.get(variantId);
        const receivedQty = row ? Number(row.receivedQty) : dispatchedQty;
        if (receivedQty < 0 || receivedQty > dispatchedQty) {
          throw new BadRequestException(
            `Received qty must be between 0 and dispatched qty (${dispatchedQty})`,
          );
        }
        const damageQty = Math.min(Math.max(Number(row?.damageQty ?? 0), 0), receivedQty);
        const goodQty = receivedQty - damageQty;
        const shortageQty = dispatchedQty - receivedQty;

        if (receivedQty > 0) {
          if (transitWarehouseId) {
            await this.inventory.postTransferOut({
              tenantId,
              warehouseId: transitWarehouseId,
              variantId,
              quantityOut: receivedQty,
              entryDate,
              unitCost: Number(line.unitCost),
              notes: `ST:${transfer.transferNo}:TRANSIT-OUT`,
              createdBy: userId,
            });
          }
          await this.inventory.postTransferIn({
            tenantId,
            warehouseId: transfer.toWarehouseId,
            variantId,
            quantityIn: receivedQty,
            entryDate,
            unitCost: Number(line.unitCost),
            notes: `ST:${transfer.transferNo}:IN`,
            createdBy: userId,
          });
          if (damageQty > 0) {
            const damageNote = row?.damageNote?.trim();
            await this.inventory.postWasteOut({
              tenantId,
              warehouseId: transfer.toWarehouseId,
              variantId,
              quantityOut: damageQty,
              entryDate,
              unitCost: Number(line.unitCost),
              notes: `ST:${transfer.transferNo}:DAMAGE${damageNote ? ` — ${damageNote}` : ''}`,
              createdBy: userId,
            });
          }
        }

        receiveSummary.push({
          variantId,
          dispatchedQty,
          receivedQty,
          damageQty,
          goodQty,
          shortageQty,
          damageNote: row?.damageNote?.trim() || undefined,
        });
      }
      }

      const noteParts = [transfer.notes?.trim(), receipt?.notes?.trim()].filter(Boolean);
      const shortageTotal = receiveSummary.reduce((s, r) => s + r.shortageQty, 0);
      if (shortageTotal > 0) {
        noteParts.push(`Receive shortage: ${shortageTotal} unit(s) not received`);
      }

      await this.prisma.manufactureStockTransfer.update({
        where: { id },
        data: {
          status: ManufactureStockTransferStatus.RECEIVED,
          receivedDate: entryDate,
          receivedAt: new Date(),
          receivedBy: userId,
          notes: noteParts.length ? noteParts.join('\n') : transfer.notes,
        },
      });
    });
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('Insufficient stock')) {
        throw new BadRequestException(msg);
      }
      throw e;
    }

    const linkedBranchRequest = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { tenantId, stockTransferId: id, status: 'DISPATCHED' },
    });
    if (linkedBranchRequest) {
      const reqLines =
        (linkedBranchRequest.lines as Array<{ variantId: string; productName?: string }>) ?? [];
      const dispatchLines =
        (linkedBranchRequest.dispatchLines as Array<{ variantId: string; productName?: string }> | null) ??
        [];
      await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: linkedBranchRequest.id },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedBy: userId,
          receiveReceipt: {
            lines: receiveSummary.map((row) => {
              const reqLine = reqLines.find((l) => l.variantId === row.variantId);
              const dispLine = dispatchLines.find((l) => l.variantId === row.variantId);
              return {
                variantId: row.variantId,
                productName: reqLine?.productName ?? dispLine?.productName ?? 'Product',
                dispatchedQty: row.dispatchedQty,
                receivedQty: row.receivedQty,
                damageQty: row.damageQty,
                goodQty: row.goodQty,
                shortageQty: row.shortageQty,
                damageNote: row.damageNote ?? null,
              };
            }),
            notes: receipt?.notes?.trim() || 'Received via stock transfer',
            receivedAt: new Date().toISOString(),
          },
        },
      });
    }

    const linkedStockReturn = await this.prisma.manufactureRetailBranchStockReturn.findFirst({
      where: { tenantId, stockTransferId: id, status: 'DISPATCHED' },
    });
    if (linkedStockReturn) {
      const retLines =
        (linkedStockReturn.lines as Array<{ variantId: string; productName?: string }>) ?? [];
      const taxableTotal = round2(
        receiveSummary.reduce((s, row) => {
          const line = transfer.lines.find((l) => l.tenantProductVariantId === row.variantId);
          const unitCost = Number(line?.unitCost ?? 0);
          return s + Number(row.goodQty ?? row.receivedQty) * unitCost;
        }, 0),
      );
      await this.prisma.manufactureRetailBranchStockReturn.update({
        where: { id: linkedStockReturn.id },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedBy: userId,
          valuationTotal: taxableTotal,
          receiveSnapshot: {
            lines: receiveSummary.map((row) => {
              const reqLine = retLines.find((l) => l.variantId === row.variantId);
              return {
                variantId: row.variantId,
                productName: reqLine?.productName ?? 'Product',
                dispatchedQty: row.dispatchedQty,
                receivedQty: row.receivedQty,
                damageQty: row.damageQty,
                goodQty: row.goodQty,
                shortageQty: row.shortageQty,
              };
            }),
            transferNo: transfer.transferNo,
            taxableTotal,
            receivedAt: new Date().toISOString(),
            notes: receipt?.notes?.trim() || null,
          },
        },
      });
    }

    await this.interCompany.syncPoFromStockTransferReceive(
      tenantId,
      {
        id: transfer.id,
        toWarehouseId: transfer.toWarehouseId,
        notes: transfer.notes,
        transferNo: transfer.transferNo,
      },
      receiveSummary.map((r) => ({ variantId: r.variantId, goodQty: r.goodQty })),
    );

    const result = await this.getTransfer(tenantId, id);
    return { ...result, receiveSummary };
  }

  async getStockTransferPrint(
    tenantId: string,
    id: string,
    format?: string,
    orientation?: string,
  ) {
    const { transfer } = await this.getTransfer(tenantId, id);
    const [fromWh, toWh] = await Promise.all([
      this.prisma.warehouse.findFirst({
        where: { id: transfer.fromWarehouseId, tenantId },
        include: { branch: { select: { state: true, stateCode: true } } },
      }),
      this.prisma.warehouse.findFirst({
        where: { id: transfer.toWarehouseId, tenantId },
        include: { branch: { select: { state: true, stateCode: true } } },
      }),
    ]);
    if (!fromWh || !toWh) throw new NotFoundException('Warehouse not found');

    const branding = await resolveBillPrintBranding(this.prisma, tenantId, {
      warehouseId: transfer.fromWarehouseId,
    });
    const layout: PrintLayout = parsePrintLayout(format, orientation, 'A4_PORTRAIT');

    const html = renderStockTransferPrintHtml({
      layout,
      branding,
      transfer: {
        transferNo: transfer.transferNo,
        transferDate: String(transfer.transferDate),
        dispatchDate: transfer.dispatchDate ? String(transfer.dispatchDate) : null,
        documentType: transfer.documentType ?? 'DELIVERY_CHALLAN',
        status: transfer.status,
        isInterState: transfer.isInterState,
        sourceGstin: transfer.sourceGstin,
        destGstin: transfer.destGstin,
        sourceStateCode: transfer.sourceStateCode,
        destStateCode: transfer.destStateCode,
        placeOfSupply: transfer.placeOfSupply,
        vehicleNo: transfer.vehicleNo,
        transporterName: transfer.transporterName,
        lrNo: transfer.lrNo,
        ewayBillNo: transfer.ewayBillNo,
        notes: transfer.notes,
        taxableTotal: transfer.taxableTotal,
        cgstTotal: transfer.cgstTotal,
        sgstTotal: transfer.sgstTotal,
        igstTotal: transfer.igstTotal,
        grandTotal: transfer.grandTotal,
        fromWarehouse: {
          name: fromWh.name,
          code: fromWh.code,
          gstin: transfer.sourceGstin ?? fromWh.gstin,
          address: fromWh.address,
          city: fromWh.city,
          state: fromWh.state ?? fromWh.branch?.state ?? null,
          stateCode: transfer.sourceStateCode ?? fromWh.stateCode,
          pincode: fromWh.pincode,
        },
        toWarehouse: {
          name: toWh.name,
          code: toWh.code,
          gstin: transfer.destGstin ?? toWh.gstin,
          address: toWh.address,
          city: toWh.city,
          state: toWh.state ?? toWh.branch?.state ?? null,
          stateCode: transfer.destStateCode ?? toWh.stateCode,
          pincode: toWh.pincode,
        },
        lines: transfer.lines.map((l) => ({
          productName: l.productName,
          variantName: l.variantName,
          sku: l.sku,
          hsnCode: l.hsnCode,
          lotNo: l.lotNo,
          expiryDate: l.expiryDate,
          gstPercent: l.gstPercent,
          quantity: l.quantity,
          uom: l.uom,
          unitCost: l.unitCost,
          taxableValue: l.taxableValue,
          cgstAmount: l.cgstAmount,
          sgstAmount: l.sgstAmount,
          igstAmount: l.igstAmount,
          lineTotal: l.lineTotal,
        })),
      },
    });

    const docLabel =
      transfer.documentType === 'STOCK_TRANSFER_INVOICE'
        ? 'Stock Transfer Invoice'
        : 'Delivery Challan';

    return {
      html,
      transferNo: transfer.transferNo,
      documentType: transfer.documentType,
      documentLabel: docLabel,
      layout,
    };
  }

  async cancelTransfer(tenantId: string, id: string, userId?: string) {
    const transfer = await this.getTransferOrThrow(tenantId, id);
    if (
      transfer.status === ManufactureStockTransferStatus.RECEIVED ||
      transfer.status === ManufactureStockTransferStatus.IN_TRANSIT ||
      transfer.status === ManufactureStockTransferStatus.DISPATCHED
    ) {
      throw new BadRequestException('Cannot cancel a dispatched or received transfer');
    }

    await this.prisma.manufactureStockTransfer.update({
      where: { id },
      data: {
        status: ManufactureStockTransferStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledBy: userId,
      },
    });

    return this.getTransfer(tenantId, id);
  }

  async setEmployeeWarehouses(
    tenantId: string,
    employeeId: string,
    assignments: Array<{ warehouseId: string; staffRole: string; isPrimary?: boolean }>,
    createdBy?: string,
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    for (const a of assignments) {
      const wh = await this.prisma.warehouse.findFirst({
        where: { id: a.warehouseId, tenantId, deletedAt: null },
      });
      if (!wh) throw new BadRequestException(`Warehouse not found: ${a.warehouseId}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.manufactureEmployeeWarehouse.deleteMany({ where: { tenantId, employeeId } });
      if (assignments.length) {
        await tx.manufactureEmployeeWarehouse.createMany({
          data: assignments.map((a) => ({
            tenantId,
            employeeId,
            warehouseId: a.warehouseId,
            staffRole: a.staffRole as 'KEEPER' | 'SUPERVISOR' | 'RECEIVER' | 'DISPATCHER',
            isPrimary: a.isPrimary ?? false,
            createdBy,
          })),
        });
      }
    });

    return this.getEmployeeWarehouses(tenantId, employeeId);
  }

  async getEmployeeWarehouses(tenantId: string, employeeId: string) {
    const rows = await this.prisma.manufactureEmployeeWarehouse.findMany({
      where: { tenantId, employeeId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });
    const whIds = rows.map((r) => r.warehouseId);
    const warehouses = whIds.length
      ? await this.prisma.warehouse.findMany({
          where: { id: { in: whIds } },
          select: { id: true, name: true, code: true, gstin: true, state: true },
        })
      : [];
    const whMap = new Map(warehouses.map((w) => [w.id, w]));

    return {
      assignments: rows.map((r) => ({
        ...r,
        warehouse: whMap.get(r.warehouseId) ?? null,
      })),
    };
  }

  async assertWarehouseAccess(tenantId: string, userId: string, warehouseId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      include: { warehouseAssignments: true },
    });
    if (!employee) return;
    if (!employee.warehouseAssignments.length) return;
    const allowed = employee.warehouseAssignments.some((a) => a.warehouseId === warehouseId);
    if (!allowed) {
      throw new ForbiddenException('You are not assigned to this warehouse');
    }
  }

  private async getTransferOrThrow(tenantId: string, id: string) {
    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id, tenantId },
      include: { lines: true },
    });
    if (!transfer) throw new NotFoundException('Stock transfer not found');
    return transfer;
  }

  private async nextTransferNo(tenantId: string) {
    const year = new Date().getFullYear();
    const prefix = `ST-${year}-`;
    const last = await this.prisma.manufactureStockTransfer.findFirst({
      where: { tenantId, transferNo: { startsWith: prefix } },
      orderBy: { transferNo: 'desc' },
      select: { transferNo: true },
    });
    const seq = last ? Number(last.transferNo.slice(prefix.length)) + 1 : 1;
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  private async resolveWarehousePair(tenantId: string, fromId: string, toId: string) {
    const [fromWh, toWh, settings] = await Promise.all([
      this.prisma.warehouse.findFirst({
        where: { id: fromId, tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
        include: { branch: true },
      }),
      this.prisma.warehouse.findFirst({
        where: { id: toId, tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
        include: { branch: true },
      }),
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
    ]);
    if (!fromWh) throw new NotFoundException('Source warehouse not found');
    if (!toWh) throw new NotFoundException('Destination warehouse not found');

    const defaultGstin = settings?.gstin ?? null;
    const defaultState = settings?.state ?? null;
    const defaultStateCode = settings?.stateCode ?? stateCodeFromGstin(defaultGstin);

    const entityIds = [
      fromWh.legalEntityId,
      toWh.legalEntityId,
      fromWh.branch?.legalEntityId,
      toWh.branch?.legalEntityId,
    ].filter((id): id is string => Boolean(id));
    const legalEntities = entityIds.length
      ? await this.prisma.legalEntity.findMany({
          where: { tenantId, id: { in: [...new Set(entityIds)] }, status: EntityStatus.ACTIVE },
        })
      : [];
    const entityMap = new Map(legalEntities.map((e) => [e.id, e]));

    return {
      source: this.toGstProfile(
        fromWh,
        defaultGstin,
        defaultState,
        defaultStateCode,
        entityMap.get(fromWh.legalEntityId ?? fromWh.branch?.legalEntityId ?? ''),
      ),
      dest: this.toGstProfile(
        toWh,
        defaultGstin,
        defaultState,
        defaultStateCode,
        entityMap.get(toWh.legalEntityId ?? toWh.branch?.legalEntityId ?? ''),
      ),
    };
  }

  private toGstProfile(
    wh: {
      id: string;
      gstin: string | null;
      stateCode: string | null;
      state: string | null;
      legalEntityId?: string | null;
      branch: { state: string | null; stateCode: string | null; legalEntityId?: string | null } | null;
    },
    defaultGstin: string | null,
    defaultState: string | null,
    defaultStateCode: string | null,
    legalEntity?: { gstin: string | null; state: string | null; stateCode: string | null } | null,
  ): WarehouseGstProfile {
    const gstin = wh.gstin ?? legalEntity?.gstin ?? defaultGstin;
    const state = wh.state ?? wh.branch?.state ?? legalEntity?.state ?? defaultState;
    const stateCode =
      wh.stateCode ??
      wh.branch?.stateCode ??
      legalEntity?.stateCode ??
      stateCodeFromGstin(gstin) ??
      defaultStateCode;
    return { warehouseId: wh.id, gstin, stateCode, state };
  }

  private async resolveWarehouseBranch(
    tenantId: string,
    dto: {
      branchId?: string;
      businessUnitId?: string;
      state?: string;
      stateCode?: string;
      legalEntityId?: string | null;
    },
    actorId?: string,
    currentBranchId?: string,
    currentBusinessUnitId?: string,
  ) {
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, tenantId, deletedAt: null },
      });
      if (!branch) throw new NotFoundException('Branch not found');
      if (dto.businessUnitId && branch.businessUnitId !== dto.businessUnitId) {
        throw new BadRequestException('Selected branch does not belong to the chosen main unit');
      }
      return branch;
    }

    const businessUnitId = dto.businessUnitId ?? currentBusinessUnitId;
    if (!businessUnitId) {
      return this.ensureTenantDefaultBranch(tenantId, {
        state: dto.state,
        stateCode: dto.stateCode,
        legalEntityId: dto.legalEntityId,
        createdBy: actorId,
      });
    }

    if (currentBranchId && dto.businessUnitId && dto.businessUnitId === currentBusinessUnitId) {
      const existing = await this.prisma.branch.findFirst({
        where: { id: currentBranchId, tenantId, deletedAt: null },
      });
      if (existing) return existing;
    }

    return this.ensureDefaultBranchForBusinessUnit(tenantId, businessUnitId, {
      state: dto.state,
      stateCode: dto.stateCode,
      legalEntityId: dto.legalEntityId,
      createdBy: actorId,
    });
  }

  private async ensureTenantDefaultBusinessUnit(tenantId: string, createdBy?: string) {
    const existing = await this.prisma.businessUnit.findFirst({
      where: { tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) return existing;

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessName: true },
    });

    let code = 'MAIN';
    let suffix = 1;
    while (
      await this.prisma.businessUnit.findFirst({
        where: { tenantId, code, deletedAt: null },
      })
    ) {
      suffix += 1;
      code = `MAIN-${suffix}`;
    }

    return this.prisma.businessUnit.create({
      data: {
        tenantId,
        name: tenant?.businessName ?? 'Main unit',
        code,
        status: EntityStatus.ACTIVE,
        createdBy,
      },
    });
  }

  private async ensureTenantDefaultBranch(
    tenantId: string,
    opts?: {
      state?: string;
      stateCode?: string;
      legalEntityId?: string | null;
      createdBy?: string;
    },
  ) {
    const bu = await this.ensureTenantDefaultBusinessUnit(tenantId, opts?.createdBy);
    return this.ensureDefaultBranchForBusinessUnit(tenantId, bu.id, opts);
  }

  private async ensureDefaultBranchForBusinessUnit(
    tenantId: string,
    businessUnitId: string,
    opts?: {
      state?: string;
      stateCode?: string;
      legalEntityId?: string | null;
      createdBy?: string;
    },
  ) {
    const bu = await this.prisma.businessUnit.findFirst({
      where: { id: businessUnitId, tenantId, deletedAt: null },
    });
    if (!bu) throw new NotFoundException('Business unit not found');

    const existing = await this.prisma.branch.findFirst({
      where: { tenantId, businessUnitId, deletedAt: null, status: EntityStatus.ACTIVE },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) return existing;

    const baseCode = `${bu.code}-MAIN`.slice(0, 50);
    let code = baseCode;
    let suffix = 1;
    while (
      await this.prisma.branch.findFirst({
        where: { tenantId, code, deletedAt: null },
      })
    ) {
      suffix += 1;
      code = `${baseCode.slice(0, 44)}-${suffix}`;
    }

    return this.prisma.branch.create({
      data: {
        tenantId,
        businessUnitId,
        name: bu.name,
        code,
        state: opts?.state?.trim() || null,
        stateCode: opts?.stateCode?.trim() || null,
        legalEntityId: opts?.legalEntityId ?? null,
        status: EntityStatus.ACTIVE,
        createdBy: opts?.createdBy,
      },
    });
  }

  private mapWarehouse(
    w: WarehouseRow,
    defaultGstin: string | null,
    defaultStateCode: string | null,
  ) {
    const effectiveGstin = w.gstin ?? defaultGstin;
    const effectiveStateCode =
      w.stateCode ?? w.branch.stateCode ?? stateCodeFromGstin(effectiveGstin) ?? defaultStateCode;
    const effectiveState = w.state ?? w.branch.state ?? null;
    const sameGstinAsDefault =
      effectiveGstin && defaultGstin
        ? effectiveGstin.toUpperCase() === defaultGstin.toUpperCase()
        : true;

    return {
      id: w.id,
      name: w.name,
      code: w.code,
      gstin: w.gstin,
      effectiveGstin,
      state: w.state,
      effectiveState,
      stateCode: w.stateCode,
      effectiveStateCode,
      city: w.city,
      pincode: w.pincode,
      warehouseKind: w.warehouseKind,
      isTransitHub: w.isTransitHub,
      legalEntityId: w.legalEntityId,
      branchLegalEntityId: w.branch.legalEntityId ?? null,
      effectiveLegalEntityId: w.legalEntityId ?? w.branch.legalEntityId ?? null,
      businessUnit: w.businessUnit ?? null,
      branch: w.branch,
      gstProfileComplete: Boolean(effectiveGstin && effectiveStateCode),
      usesTenantGstin: !w.gstin && Boolean(defaultGstin),
      registrationMode: sameGstinAsDefault ? 'SAME_REGISTRATION' : 'SEPARATE_REGISTRATION',
    };
  }

  private mapTransferRow(
    t: {
      id: string;
      transferNo: string;
      fromWarehouseId: string;
      toWarehouseId: string;
      transitWarehouseId?: string | null;
      status: ManufactureStockTransferStatus;
      documentType: string | null;
      transferDate: Date;
      dispatchDate: Date | null;
      receivedDate: Date | null;
      sourceGstin: string | null;
      destGstin: string | null;
      sourceStateCode: string | null;
      destStateCode: string | null;
      placeOfSupply: string | null;
      isInterState: boolean;
      vehicleNo: string | null;
      transporterName: string | null;
      lrNo: string | null;
      ewayBillNo: string | null;
      notes: string | null;
      taxableTotal: unknown;
      cgstTotal: unknown;
      sgstTotal: unknown;
      igstTotal: unknown;
      grandTotal: unknown;
      approvedAt: Date | null;
      dispatchedAt: Date | null;
      receivedAt: Date | null;
      createdAt: Date;
      lines: Array<{
        id: string;
        tenantProductVariantId: string;
        hsnCode: string | null;
        gstPercent: unknown;
        quantity: unknown;
        unitCost: unknown;
        taxableValue: unknown;
        cgstAmount: unknown;
        sgstAmount: unknown;
        igstAmount: unknown;
        lineTotal: unknown;
        lotNo?: string | null;
        expiryDate?: Date | null;
        productionBatchId?: string | null;
        sortOrder: number;
      }>;
    },
    whMap: Map<string, { id: string; name: string; code: string; gstin: string | null; state: string | null; stateCode?: string | null; city?: string | null }>,
    variantMap: Map<
      string,
      {
        id: string;
        variantName: string;
        sku: string | null;
        tenantProduct: { id: string; name: string; code: string };
        baseUom: { code: string };
      }
    >,
  ) {
    const grandTotal = Number(t.grandTotal);
    return {
      ...t,
      taxableTotal: Number(t.taxableTotal),
      cgstTotal: Number(t.cgstTotal),
      sgstTotal: Number(t.sgstTotal),
      igstTotal: Number(t.igstTotal),
      grandTotal,
      ewayBillRequired: isEwayBillRequired(grandTotal, t.documentType),
      transitWarehouseId: t.transitWarehouseId ?? null,
      fromWarehouse: whMap.get(t.fromWarehouseId) ?? null,
      toWarehouse: whMap.get(t.toWarehouseId) ?? null,
      transitWarehouse: t.transitWarehouseId ? whMap.get(t.transitWarehouseId) ?? null : null,
      lines: t.lines.map((l) => {
        const v = variantMap.get(l.tenantProductVariantId);
        return {
          ...l,
          quantity: Number(l.quantity),
          unitCost: Number(l.unitCost),
          gstPercent: Number(l.gstPercent),
          taxableValue: Number(l.taxableValue),
          cgstAmount: Number(l.cgstAmount),
          sgstAmount: Number(l.sgstAmount),
          igstAmount: Number(l.igstAmount),
          lineTotal: Number(l.lineTotal),
          lotNo: l.lotNo ?? null,
          expiryDate: l.expiryDate ? l.expiryDate.toISOString().slice(0, 10) : null,
          productionBatchId: l.productionBatchId ?? null,
          productName: v?.tenantProduct.name ?? null,
          productCode: v?.tenantProduct.code ?? null,
          variantName: v?.variantName ?? null,
          sku: v?.sku ?? null,
          uom: v?.baseUom.code ?? null,
        };
      }),
    };
  }

  private async assertTransitWarehouse(
    tenantId: string,
    transitId: string,
    fromId: string,
    toId: string,
  ): Promise<string> {
    if (transitId === fromId || transitId === toId) {
      throw new BadRequestException('Transit hub cannot be same as source or destination');
    }
    const hub = await this.prisma.warehouse.findFirst({
      where: {
        id: transitId,
        tenantId,
        deletedAt: null,
        status: EntityStatus.ACTIVE,
        OR: [{ isTransitHub: true }, { warehouseKind: WarehouseKind.TRANSIT }],
      },
    });
    if (!hub) {
      throw new BadRequestException('Selected warehouse is not a transit / in-transit hub');
    }
    return hub.id;
  }

  private async resolveDefaultTransitWarehouse(
    tenantId: string,
    fromId: string,
    toId: string,
  ): Promise<string | null> {
    const hub = await this.prisma.warehouse.findFirst({
      where: {
        tenantId,
        deletedAt: null,
        status: EntityStatus.ACTIVE,
        OR: [{ isTransitHub: true }, { warehouseKind: WarehouseKind.TRANSIT }],
        NOT: { id: { in: [fromId, toId] } },
      },
      orderBy: [{ isTransitHub: 'desc' }, { createdAt: 'asc' }],
    });
    return hub?.id ?? null;
  }

  private async enrichTransferLines(
    tenantId: string,
    fromWarehouseId: string,
    lines: Array<{
      variantId: string;
      quantity: number;
      unitCost?: number;
      lotNo?: string;
      expiryDate?: string;
      productionBatchId?: string;
    }>,
    opts?: { skipSourceStockCheck?: boolean },
  ) {
    if (!lines.length) throw new BadRequestException('At least one line is required');

    const result = [];
    for (const line of lines) {
      if (line.quantity <= 0) throw new BadRequestException('Quantity must be positive');

      const variant = await this.inventory.findVariant(tenantId, line.variantId);
      if (!variant) throw new NotFoundException(`Variant not found: ${line.variantId}`);

      if (!opts?.skipSourceStockCheck) {
        const balance = await this.inventory.findStockBalance(tenantId, fromWarehouseId, line.variantId);
        const onHand = Number(balance?.quantityOnHand ?? 0);
        if (onHand < line.quantity) {
          throw new BadRequestException(
            `Insufficient stock for ${variant.variantName ?? line.variantId}: need ${line.quantity}, have ${onHand}`,
          );
        }
      }

      const profile = await this.prisma.manufactureProductProfile.findFirst({
        where: { tenantId, tenantProductId: variant.tenantProductId },
        select: { hsnCode: true, gstPercent: true, isGstApplicable: true, productKind: true },
      });

      if (profile?.productKind !== ManufactureProductKind.FINISHED_GOOD) {
        throw new BadRequestException(
          `Only finished goods can be stock-transferred. "${variant.variantName ?? line.variantId}" is ${profile?.productKind ?? 'not classified'}.`,
        );
      }

      let unitCost = line.unitCost;
      if (unitCost == null) {
        const ledger = await this.prisma.stockLedgerEntry.findFirst({
          where: { tenantId, warehouseId: fromWarehouseId, tenantProductVariantId: line.variantId },
          orderBy: { entryDate: 'desc' },
          select: { unitCost: true },
        });
        unitCost = Number(ledger?.unitCost ?? 0);
      }

      let lotNo = line.lotNo?.trim() || null;
      let expiryDate = line.expiryDate?.trim() || null;
      let productionBatchId = line.productionBatchId || null;

      if (!lotNo) {
        const fifo = await previewFifoLot(this.prisma, tenantId, line.variantId, fromWarehouseId);
        if (fifo) {
          lotNo = fifo.lotNo;
          expiryDate = fifo.expiryDate;
          productionBatchId = fifo.productionBatchId ?? productionBatchId;
        }
      }

      result.push({
        variantId: line.variantId,
        quantity: line.quantity,
        unitCost,
        hsnCode: profile?.hsnCode ?? null,
        gstPercent: profile?.isGstApplicable ? Number(profile?.gstPercent ?? 18) : 0,
        lotNo,
        expiryDate,
        productionBatchId,
      });
    }
    return result;
  }

  private webBaseUrl() {
    return (
      process.env.WEB_URL?.trim() ||
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      'http://localhost:3100'
    );
  }

  private buildDriverTrackUrl(token: string) {
    const base = this.webBaseUrl().replace(/\/$/, '');
    return `${base}/manufacturing/transport/track?token=${encodeURIComponent(token)}`;
  }

  private async nextGatePassNo(
    tenantId: string,
    tx: { manufactureGatePass: { count: (args: { where: { tenantId: string } }) => Promise<number> } },
  ) {
    const count = await tx.manufactureGatePass.count({ where: { tenantId } });
    return `GP-${String(count + 1).padStart(5, '0')}`;
  }

  private async resolveUserNames(userIds: (string | null | undefined)[]) {
    const ids = [...new Set(userIds.filter(Boolean))] as string[];
    if (!ids.length) return new Map<string, string>();
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true },
    });
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));
  }

  private async enrichTransferDetail<T extends Record<string, unknown>>(
    tenantId: string,
    raw: {
      id: string;
      createdAt: Date;
      createdBy: string | null;
      approvedAt: Date | null;
      approvedBy: string | null;
      dispatchedAt: Date | null;
      dispatchedBy: string | null;
      receivedAt: Date | null;
      receivedBy: string | null;
      driverName: string | null;
      driverMobile: string | null;
      driverTrackToken: string | null;
      lastLat: unknown;
      lastLng: unknown;
      lastLocationAt: Date | null;
    },
    mapped: T,
    _whMap: Map<string, unknown>,
  ) {
    const gatePass = await this.prisma.manufactureGatePass.findFirst({
      where: { stockTransferId: raw.id },
    });
    const [pings, nameMap] = await Promise.all([
      this.prisma.manufactureStockTransferLocationPing.findMany({
        where: { tenantId, transferId: raw.id },
        orderBy: { recordedAt: 'desc' },
        take: 30,
      }),
      this.resolveUserNames([
        raw.createdBy,
        raw.approvedBy,
        raw.dispatchedBy,
        raw.receivedBy,
        gatePass?.exitApprovedBy,
      ]),
    ]);

    const workflowStep = (
      step: string,
      at: Date | null | undefined,
      by?: string | null,
    ) =>
      at
        ? {
            step,
            at: at.toISOString(),
            by: by ?? null,
            byName: by ? nameMap.get(by) ?? null : null,
          }
        : null;

    const workflow = [
      workflowStep('Created', raw.createdAt, raw.createdBy),
      workflowStep('Approved', raw.approvedAt, raw.approvedBy),
      workflowStep('Dispatched', raw.dispatchedAt, raw.dispatchedBy),
      workflowStep('Received', raw.receivedAt, raw.receivedBy),
      gatePass?.exitAt ? workflowStep('Gate exit', gatePass.exitAt, gatePass.exitApprovedBy) : null,
    ].filter(Boolean);

    return {
      ...mapped,
      driverName: raw.driverName,
      driverMobile: raw.driverMobile,
      driverTrackUrl: raw.driverTrackToken ? this.buildDriverTrackUrl(raw.driverTrackToken) : null,
      lastLat: raw.lastLat != null ? Number(raw.lastLat) : null,
      lastLng: raw.lastLng != null ? Number(raw.lastLng) : null,
      lastLocationAt: raw.lastLocationAt?.toISOString() ?? null,
      workflow,
      gatePass: gatePass
        ? {
            id: gatePass.id,
            passNo: gatePass.passNo,
            qrToken: gatePass.qrToken,
            status: gatePass.status,
            vehicleNo: gatePass.vehicleNo,
            driverName: gatePass.driverName,
            driverMobile: gatePass.driverMobile,
            itemsSummary: gatePass.itemsSummary,
            exitAt: gatePass.exitAt?.toISOString() ?? null,
            scanUrl: buildGateScanUrl(this.webBaseUrl(), gatePass.qrToken),
          }
        : null,
      locationPings: pings.map((p) => ({
        recordedAt: p.recordedAt.toISOString(),
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        accuracyM: p.accuracyM != null ? Number(p.accuracyM) : null,
      })),
    };
  }
}
