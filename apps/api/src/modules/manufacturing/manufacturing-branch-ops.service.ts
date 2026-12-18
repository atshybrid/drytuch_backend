import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureDeductionType,
  ManufactureExpenseCategory,
  ManufacturePaymentApprovalStatus,
  ManufactureProductKind,
  ManufactureRetailDayCloseStatus,
  ManufactureRetailStockRequestStatus,
  ManufactureCashBookSource,
  ManufactureSalePaymentMode,
  ManufactureSupplyBillStatus,
  ManufacturePoCategory,
  ManufacturePoStatus,
  ManufactureBatchStatus,
  ManufactureStockTransferStatus,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { parseBranchConfig } from './manufacturing-branch-config.util';
import {
  addIstCalendarDays,
  dbDateFromIstCalendar,
  istCalendarDate,
  parseIstCalendarDate,
  retailSaleCalendarDay,
} from './manufacturing-date.util';
import { sumBillPaymentBreakdowns } from './mfg-retail-payment-breakdown.util';
import { round2 } from './manufacturing-branch-incentive.util';
import { canRequestBranchStock } from './manufacturing-branch-access.util';
import {
  resolveTransferDocumentType,
  type WarehouseGstProfile,
} from './manufacturing-stock-transfer.util';
import { stateCodeFromGstin } from './manufacturing-gst-report.util';
import { parseInvoiceConfig, type GstTreatment } from './manufacturing-invoice-config.util';
import { ManufacturingInterCompanyService } from './manufacturing-inter-company.service';
import {
  isIcPoPlantDeliveryTransfer,
  warehouseLegalEntityId,
} from './manufacturing-warehouse-org.util';
import { buildVariantCandidateMap } from './manufacturing-variant-candidate.util';
import {
  expandFifoLookupVariantIds,
  capOutletLotsToOnHand,
  counterFgBatchLabel,
  listOutletFifoLots,
  mergeOutletLotsByBatchId,
  splitQuantityAcrossTankLotNo,
} from './manufacturing-sales-fifo.util';
import type { ApproveMfgBranchStockRequestDto } from './dto/manufacturing.dto';

@Injectable()
export class ManufacturingBranchOpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branches: ManufacturingBranchService,
    private readonly warehouse: ManufacturingWarehouseService,
    private readonly whatsapp: WhatsAppService,
    private readonly interCompany: ManufacturingInterCompanyService,
  ) {}

  private async lowStockThreshold(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    return parseBranchConfig(settings?.branchConfig).lowStockThreshold;
  }

  /** Cash collected on bills not yet posted to branch cash_book (legacy bills or unsettled counters). */
  private async sumUnpostedCashSales(tenantId: string, retailBranchId: string) {
    const branchCashPayments = await this.prisma.manufactureSupplyBillPayment.findMany({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.APPROVED,
        paymentMode: { equals: 'CASH', mode: 'insensitive' },
        supplyBill: {
          retailBranchId,
          status: { not: ManufactureSupplyBillStatus.CANCELLED },
        },
      },
      select: { id: true, amount: true },
    });
    const paymentIds = branchCashPayments.map((p) => p.id);
    const postedRows = paymentIds.length
      ? await this.prisma.manufactureCashBookEntry.findMany({
          where: {
            tenantId,
            sourceType: ManufactureCashBookSource.SALE_RECEIPT,
            sourceId: { in: paymentIds },
          },
          select: { sourceId: true },
        })
      : [];
    const postedIds = new Set(postedRows.map((r) => r.sourceId));
    let unposted = 0;
    for (const p of branchCashPayments) {
      if (!postedIds.has(p.id)) unposted += Number(p.amount);
    }
    const legacyCashBills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId,
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
        paymentMode: ManufactureSalePaymentMode.CASH,
        amountPaid: { gt: 0 },
        payments: { none: {} },
      },
      select: { amountPaid: true },
    });
    for (const b of legacyCashBills) {
      unposted += Number(b.amountPaid);
    }
    return round2(unposted);
  }

  private async loadTransferPlannerContext(tenantId: string) {
    const [settings, legalEntities, factories] = await Promise.all([
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
      this.prisma.legalEntity.findMany({
        where: { tenantId, status: EntityStatus.ACTIVE },
        orderBy: [{ isPrimary: 'desc' }, { legalName: 'asc' }],
      }),
      this.prisma.warehouse.findMany({
        where: { tenantId, deletedAt: null, warehouseKind: WarehouseKind.FACTORY },
        include: { branch: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const defaultGstin = settings?.gstin ?? null;
    const defaultState = settings?.state ?? null;
    const defaultStateCode = settings?.stateCode ?? stateCodeFromGstin(defaultGstin);
    const entityMap = new Map(legalEntities.map((e) => [e.id, e]));
    const primaryEntity = legalEntities.find((e) => e.isPrimary) ?? legalEntities[0] ?? null;
    const centralFactory =
      (primaryEntity
        ? factories.find((f) => f.legalEntityId === primaryEntity.id)
        : null) ??
      factories.find((f) => !f.legalEntityId) ??
      factories[0] ??
      null;

    return {
      defaultGstin,
      defaultState,
      defaultStateCode,
      entityMap,
      legalEntities,
      factories,
      centralFactory,
    };
  }

  private warehouseGstProfile(
    wh: {
      id: string;
      gstin: string | null;
      stateCode: string | null;
      state: string | null;
      legalEntityId?: string | null;
      branch: { state: string | null; stateCode: string | null; legalEntityId?: string | null };
    },
    entityMap: Map<string, { gstin: string | null; state: string | null; stateCode: string | null }>,
    defaultGstin: string | null,
    defaultState: string | null,
    defaultStateCode: string | null,
  ): WarehouseGstProfile {
    const entityId = wh.legalEntityId ?? wh.branch.legalEntityId ?? null;
    const entity = entityId ? entityMap.get(entityId) : null;
    const gstin = wh.gstin ?? entity?.gstin ?? defaultGstin;
    const state = wh.state ?? wh.branch.state ?? entity?.state ?? defaultState;
    const stateCode =
      wh.stateCode ??
      wh.branch.stateCode ??
      entity?.stateCode ??
      stateCodeFromGstin(gstin) ??
      defaultStateCode;
    return { warehouseId: wh.id, gstin, stateCode, state };
  }

  private resolveSourceFactory<
    T extends { id: string; name: string; legalEntityId: string | null },
  >(destLegalEntityId: string | null, factories: T[], centralFactory: T | null): T | null {
    if (destLegalEntityId) {
      const matched = factories.find((f) => f.legalEntityId === destLegalEntityId);
      if (matched) return matched;
    }
    return centralFactory;
  }

  private async loadRetailBranchLegalMap(tenantId: string, retailBranchIds: string[]) {
    if (!retailBranchIds.length) {
      return new Map<
        string,
        {
          legalEntityId: string | null;
          destWh: {
            id: string;
            name: string;
            gstin: string | null;
            stateCode: string | null;
            state: string | null;
            legalEntityId: string | null;
            branch: { state: string | null; stateCode: string | null; legalEntityId: string | null };
          } | null;
        }
      >();
    }

    const retailBranches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, id: { in: retailBranchIds } },
      select: { id: true, branchId: true, warehouseId: true },
    });

    const identityBranchIds = [...new Set(retailBranches.map((b) => b.branchId))];
    const warehouseIds = [
      ...new Set(retailBranches.map((b) => b.warehouseId).filter(Boolean)),
    ] as string[];

    const [identityBranches, destWarehouses] = await Promise.all([
      this.prisma.branch.findMany({
        where: { tenantId, id: { in: identityBranchIds }, deletedAt: null },
        select: { id: true, legalEntityId: true },
      }),
      warehouseIds.length
        ? this.prisma.warehouse.findMany({
            where: { tenantId, id: { in: warehouseIds }, deletedAt: null },
            include: { branch: true },
          })
        : Promise.resolve([]),
    ]);

    const identityMap = new Map(identityBranches.map((b) => [b.id, b]));
    const warehouseMap = new Map(destWarehouses.map((w) => [w.id, w]));

    const result = new Map<
      string,
      { legalEntityId: string | null; destWh: (typeof destWarehouses)[number] | null }
    >();
    for (const rb of retailBranches) {
      const destWh = rb.warehouseId ? (warehouseMap.get(rb.warehouseId) ?? null) : null;
      const identity = identityMap.get(rb.branchId);
      const legalEntityId = destWh?.legalEntityId ?? identity?.legalEntityId ?? null;
      result.set(rb.id, { legalEntityId, destWh });
    }
    return result;
  }

  private async retailBranchIdsForLegalEntity(tenantId: string, legalEntityId: string) {
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!branches.length) return [];
    const legalMap = await this.loadRetailBranchLegalMap(tenantId, branches.map((b) => b.id));
    return branches
      .filter((b) => legalMap.get(b.id)?.legalEntityId === legalEntityId)
      .map((b) => b.id);
  }

  private async tenantBrandIdsForLegalEntity(tenantId: string, legalEntityId: string) {
    const rows = await this.prisma.tenantBrand.findMany({
      where: { tenantId, legalEntityId, status: EntityStatus.ACTIVE },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** FG variants for branch company brands — includes 0 on-hand SKUs for desk catalog. */
  private async mergeBrandCatalogIntoBranchStock(
    tenantId: string,
    retailBranchId: string,
    stockItems: Array<Record<string, unknown>>,
  ): Promise<Array<Record<string, unknown>>> {
    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [retailBranchId]);
    const legalEntityId = legalMap.get(retailBranchId)?.legalEntityId ?? null;
    if (!legalEntityId) return stockItems;

    const allowedBrands = await this.tenantBrandIdsForLegalEntity(tenantId, legalEntityId);
    if (!allowedBrands.length) return stockItems;

    const fgProfiles = await this.prisma.manufactureProductProfile.findMany({
      where: { tenantId, productKind: ManufactureProductKind.FINISHED_GOOD },
      select: {
        tenantProductId: true,
        gstPercent: true,
        isGstApplicable: true,
        mrp: true,
        productKind: true,
      },
    });
    const brandProducts = await this.prisma.tenantProduct.findMany({
      where: {
        tenantId,
        deletedAt: null,
        isActive: true,
        tenantBrandId: { in: allowedBrands },
        id: { in: fgProfiles.map((p) => p.tenantProductId) },
      },
      select: { id: true },
    });
    const productIds = brandProducts.map((p) => p.id);
    if (!productIds.length) return stockItems;

    const profileMap = new Map(
      fgProfiles.filter((p) => productIds.includes(p.tenantProductId)).map((p) => [p.tenantProductId, p]),
    );
    const variants = await this.prisma.tenantProductVariant.findMany({
      where: {
        tenantId,
        tenantProductId: { in: productIds },
        deletedAt: null,
        isActive: true,
      },
      include: {
        tenantProduct: {
          select: {
            name: true,
            imageUrl: true,
            tenantBrand: { select: { name: true } },
            brand: { select: { name: true } },
          },
        },
        baseUom: { select: { code: true } },
      },
    });

    const byVariant = new Map(stockItems.map((i) => [String(i.variantId), i]));
    const merged: Array<Record<string, unknown>> = [...stockItems];

    for (const v of variants) {
      if (byVariant.has(v.id)) continue;
      const profile = profileMap.get(v.tenantProductId);
      const mrpRaw = v.mrp ?? profile?.mrp ?? null;
      const mrp = mrpRaw != null ? Number(mrpRaw) : null;
      const sellingPrice = v.sellingPrice != null ? Number(v.sellingPrice) : null;
      const brandName =
        v.tenantProduct.tenantBrand?.name ?? v.tenantProduct.brand?.name ?? null;
      merged.push({
        variantId: v.id,
        productId: v.tenantProductId,
        productName: v.tenantProduct.name,
        variantName: v.variantName,
        sku: v.sku,
        brandName,
        productKind: profile?.productKind ?? ManufactureProductKind.FINISHED_GOOD,
        gstPercent: profile?.isGstApplicable ? Number(profile?.gstPercent ?? 18) : 0,
        uom: v.baseUom.code,
        quantity: 0,
        mrp,
        sellingPrice,
        discountPercent: null,
        unitCost: sellingPrice ?? mrp ?? 0,
        productImageUrl: v.tenantProduct.imageUrl,
        variantImageUrl: v.imageUrl,
        imageUrl: v.imageUrl ?? v.tenantProduct.imageUrl ?? null,
        lowStock: true,
        reorderSuggested: true,
      });
    }

    merged.sort((a, b) => {
      const qa = Number(a.quantity ?? 0);
      const qb = Number(b.quantity ?? 0);
      if ((qa > 0) !== (qb > 0)) return qa > 0 ? -1 : 1;
      const la = Boolean(a.lowStock);
      const lb = Boolean(b.lowStock);
      if (la !== lb) return la ? -1 : 1;
      return String(a.productName ?? '').localeCompare(String(b.productName ?? ''));
    });

    return merged;
  }

  private async assertStockRequestLinesMatchBranchBrands(
    tenantId: string,
    retailBranchId: string,
    lines: Array<{ variantId: string; productName?: string }>,
  ) {
    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [retailBranchId]);
    const legalEntityId = legalMap.get(retailBranchId)?.legalEntityId ?? null;
    if (!legalEntityId) {
      throw new BadRequestException(
        'This branch is not mapped to a GST company — map it under Setup → Org before requesting stock',
      );
    }
    const allowedBrands = await this.tenantBrandIdsForLegalEntity(tenantId, legalEntityId);
    if (!allowedBrands.length) {
      throw new BadRequestException('No active brands for this branch company — add brands under Setup → Org');
    }
    const variantIds = lines.map((l) => l.variantId).filter(Boolean);
    if (!variantIds.length) return;

    const variants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: variantIds }, deletedAt: null },
      include: { tenantProduct: { select: { name: true, tenantBrandId: true } } },
    });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    for (const line of lines) {
      const v = variantMap.get(line.variantId);
      if (!v) throw new BadRequestException('Product variant not found');
      const brandId = v.tenantProduct.tenantBrandId;
      if (!brandId || !allowedBrands.includes(brandId)) {
        const label = line.productName?.trim() || v.tenantProduct.name;
        throw new BadRequestException(
          `${label} is not in this branch company's brand catalog`,
        );
      }
    }
  }

  async dashboard(tenantId: string) {
    const threshold = await this.lowStockThreshold(tenantId);

    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      include: {
        staff: true,
      },
      orderBy: { name: 'asc' },
    });

    if (!branches.length) {
      return { branches: [], summary: { branchCount: 0, monthSales: 0, pendingAudits: 0, draftIncentives: 0 } };
    }

    const branchIds = branches.map((b) => b.id);
    const warehouseIds = branches.map((b) => b.warehouseId).filter(Boolean) as string[];
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [salesAgg, audits, incentiveRuns, stockBalances, pendingStockRequests] = await Promise.all([
      this.prisma.manufactureSupplyBill.groupBy({
        by: ['retailBranchId'],
        where: {
          tenantId,
          retailBranchId: { in: branchIds },
          billDate: { gte: monthStart },
        },
        _sum: { grandTotal: true },
        _count: { _all: true },
      }),
      this.prisma.manufactureRetailBranchStockAudit.findMany({
        where: {
          tenantId,
          retailBranchId: { in: branchIds },
          status: { in: ['DRAFT', 'SUBMITTED'] },
        },
        select: { id: true, retailBranchId: true, status: true },
      }),
      this.prisma.manufactureRetailBranchIncentiveRun.findMany({
        where: {
          tenantId,
          retailBranchId: { in: branchIds },
          status: 'DRAFT',
          periodMonth: monthStart,
        },
        select: { id: true, retailBranchId: true },
      }),
      warehouseIds.length
        ? this.prisma.stockBalance.findMany({
            where: { tenantId, warehouseId: { in: warehouseIds }, quantityOnHand: { gt: 0 } },
            select: { warehouseId: true, quantityOnHand: true },
          })
        : Promise.resolve([]),
      this.prisma.manufactureRetailBranchStockRequest.findMany({
        where: { tenantId, status: 'PENDING' },
        include: { retailBranch: { select: { code: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const salesMap = new Map(
      salesAgg
        .filter((s) => s.retailBranchId)
        .map((s) => [
          s.retailBranchId!,
          { monthSales: Number(s._sum.grandTotal ?? 0), billCount: s._count._all },
        ]),
    );

    const auditMap = new Map<string, number>();
    for (const a of audits) {
      auditMap.set(a.retailBranchId, (auditMap.get(a.retailBranchId) ?? 0) + 1);
    }

    const incentiveMap = new Map<string, number>();
    for (const r of incentiveRuns) {
      incentiveMap.set(r.retailBranchId, (incentiveMap.get(r.retailBranchId) ?? 0) + 1);
    }

    const stockByWh = new Map<string, { totalQty: number; lowSkuCount: number }>();
    for (const b of stockBalances) {
      const row = stockByWh.get(b.warehouseId) ?? { totalQty: 0, lowSkuCount: 0 };
      const qty = Number(b.quantityOnHand);
      row.totalQty += qty;
      if (qty < threshold) row.lowSkuCount += 1;
      stockByWh.set(b.warehouseId, row);
    }

    const rows = branches.map((b) => {
      const sales = salesMap.get(b.id) ?? { monthSales: 0, billCount: 0 };
      const stock = b.warehouseId
        ? (stockByWh.get(b.warehouseId) ?? { totalQty: 0, lowSkuCount: 0 })
        : { totalQty: 0, lowSkuCount: 0 };
      const stockQty = stock.totalQty;
      const isMoving = b.branchType === 'MOVING';
      const eventEnded =
        isMoving && b.eventEndDate ? b.eventEndDate < now : false;
      const eventActive =
        isMoving &&
        (!b.eventStartDate || b.eventStartDate <= now) &&
        (!b.eventEndDate || b.eventEndDate >= now);

      return {
        id: b.id,
        code: b.code,
        name: b.name,
        branchType: b.branchType,
        city: b.city,
        state: b.state,
        staffCount: b.staff.length,
        monthSales: sales.monthSales,
        monthBillCount: sales.billCount,
        stockQty,
        lowSkuCount: stock.lowSkuCount,
        lowStock: stock.lowSkuCount > 0 || stockQty === 0,
        pendingAudits: auditMap.get(b.id) ?? 0,
        draftIncentiveRuns: incentiveMap.get(b.id) ?? 0,
        eventStartDate: b.eventStartDate?.toISOString().slice(0, 10) ?? null,
        eventEndDate: b.eventEndDate?.toISOString().slice(0, 10) ?? null,
        eventActive,
        eventEnded,
        needsDayClose: isMoving && eventEnded,
      };
    });

    const healthAlerts = await this.buildHealthAlerts(tenantId, rows, pendingStockRequests);

    return {
      summary: {
        branchCount: branches.length,
        monthSales: round2(rows.reduce((s, r) => s + r.monthSales, 0)),
        pendingAudits: audits.length,
        draftIncentives: incentiveRuns.length,
        lowStockBranches: rows.filter((r) => r.lowStock).length,
        movingNeedsClose: rows.filter((r) => r.needsDayClose).length,
        pendingStockRequests: pendingStockRequests.length,
        healthAlertCount: healthAlerts.length,
        criticalAlertCount: healthAlerts.filter((a) => a.severity === 'critical').length,
      },
      healthAlerts,
      lowStockThreshold: threshold,
      branches: rows,
    };
  }

  private async buildHealthAlerts(
    tenantId: string,
    rows: Array<{
      id: string;
      code: string;
      name: string;
      branchType: string;
      lowStock: boolean;
      pendingAudits: number;
      draftIncentiveRuns: number;
      needsDayClose: boolean;
    }>,
    pendingStockRequests: Array<{
      id: string;
      requestNo: string;
      lines: unknown;
      retailBranchId: string;
      retailBranch: { code: string; name: string };
    }> = [],
  ) {
    const alerts: Array<{
      id: string;
      type: string;
      severity: 'critical' | 'warn' | 'info';
      title: string;
      message: string;
      branchId?: string;
      branchCode?: string;
    }> = [];

    for (const b of rows) {
      if (b.lowStock) {
        alerts.push({
          id: `low-stock-${b.id}`,
          type: 'LOW_STOCK',
          severity: 'warn',
          title: `${b.name} — low stock`,
          message: 'SKU(s) below threshold — consider factory transfer',
          branchId: b.id,
          branchCode: b.code,
        });
      }
      if (b.pendingAudits > 0) {
        alerts.push({
          id: `audit-${b.id}`,
          type: 'PENDING_AUDIT',
          severity: 'warn',
          title: `${b.name} — stock audit pending`,
          message: `${b.pendingAudits} open audit(s) need review`,
          branchId: b.id,
          branchCode: b.code,
        });
      }
      if (b.needsDayClose) {
        alerts.push({
          id: `day-close-${b.id}`,
          type: 'MOVING_DAY_CLOSE',
          severity: 'critical',
          title: `${b.name} — day close required`,
          message: 'Moving stall event ended — run day close and return stock',
          branchId: b.id,
          branchCode: b.code,
        });
      }
      if (b.draftIncentiveRuns > 0) {
        alerts.push({
          id: `incentive-${b.id}`,
          type: 'DRAFT_INCENTIVE',
          severity: 'info',
          title: `${b.name} — incentive draft`,
          message: 'Finalize staff incentive run for payroll',
          branchId: b.id,
          branchCode: b.code,
        });
      }
    }

    for (const req of pendingStockRequests) {
      const lines = Array.isArray(req.lines) ? req.lines : [];
      const unitTotal = lines.reduce(
        (sum, line) => sum + Math.max(Number((line as { quantity?: number }).quantity) || 0, 0),
        0,
      );
      alerts.push({
        id: `stock-req-${req.id}`,
        type: 'PENDING_STOCK_REQUEST',
        severity: 'warn',
        title: `${req.retailBranch.name} — stock request ${req.requestNo}`,
        message: `${lines.length} SKU(s) · ${unitTotal} unit(s) waiting for HQ approval`,
        branchId: req.retailBranchId,
        branchCode: req.retailBranch.code,
      });
    }

    const partnersMissingPan = await this.prisma.manufactureRetailBranch.count({
      where: {
        tenantId,
        status: 'ACTIVE',
        branchType: 'CHANNEL_PARTNER',
        OR: [{ partnerPan: null }, { partnerPan: '' }],
      },
    });
    if (partnersMissingPan > 0) {
      alerts.push({
        id: 'partner-pan',
        type: 'MISSING_PARTNER_PAN',
        severity: 'critical',
        title: 'Partner PAN missing',
        message: `${partnersMissingPan} channel partner branch(es) lack PAN — TDS compliance risk`,
      });
    }

    const calendar = await this.filingCalendar(tenantId);
    const overdueFilings = calendar.events.filter(
      (e) => e.status === 'overdue' && (e.type === 'GSTR1' || e.type === 'GSTR3B' || e.type === 'TDS_194H'),
    );
    for (const e of overdueFilings.slice(0, 5)) {
      alerts.push({
        id: e.id,
        type: 'FILING_OVERDUE',
        severity: 'critical',
        title: e.label,
        message: `Was due ${e.dueDate} — return month ${e.returnMonth}`,
      });
    }

    const severityRank = { critical: 0, warn: 1, info: 2 };
    return alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  }

  async getHealthAlerts(tenantId: string) {
    const data = await this.dashboard(tenantId);
    return {
      summary: {
        alertCount: data.summary.healthAlertCount ?? 0,
        criticalCount: data.summary.criticalAlertCount ?? 0,
        branchCount: data.summary.branchCount,
        monthSales: data.summary.monthSales,
        lowStockBranches: data.summary.lowStockBranches,
        pendingAudits: data.summary.pendingAudits,
        pendingStockRequests: data.summary.pendingStockRequests ?? 0,
      },
      alerts: data.healthAlerts ?? [],
    };
  }

  async transferPlanner(tenantId: string) {
    const { threshold, suggestions } = await this.reorderSuggestions(tenantId);
    const ctx = await this.loadTransferPlannerContext(tenantId);
    const legalMap = await this.loadRetailBranchLegalMap(
      tenantId,
      suggestions.map((s) => s.branchId),
    );

    const allVariantIds = [
      ...new Set(suggestions.flatMap((s) => s.lowSkus.map((sku) => sku.variantId))),
    ];

    const factoryIds = ctx.factories.map((f) => f.id);
    const factoryBalances =
      factoryIds.length && allVariantIds.length
        ? await this.prisma.stockBalance.findMany({
            where: {
              tenantId,
              warehouseId: { in: factoryIds },
              tenantProductVariantId: { in: allVariantIds },
            },
          })
        : [];

    const factoryStockPools = new Map<string, Map<string, number>>();
    for (const factory of ctx.factories) {
      factoryStockPools.set(factory.id, new Map());
    }
    for (const balance of factoryBalances) {
      const pool = factoryStockPools.get(balance.warehouseId);
      if (!pool) continue;
      pool.set(balance.tenantProductVariantId, Number(balance.quantityOnHand));
    }

    const plans = suggestions.map((target) => {
      const branchLegal = legalMap.get(target.branchId);
      const destLegalEntityId = branchLegal?.legalEntityId ?? null;
      const destEntity = destLegalEntityId ? ctx.entityMap.get(destLegalEntityId) : null;
      const sourceFactory = this.resolveSourceFactory(
        destLegalEntityId,
        ctx.factories,
        ctx.centralFactory,
      );

      const sourceWh = sourceFactory
        ? ctx.factories.find((f) => f.id === sourceFactory.id) ?? null
        : null;
      const destWh = branchLegal?.destWh ?? null;

      const sourceProfile =
        sourceWh
          ? this.warehouseGstProfile(
              sourceWh,
              ctx.entityMap,
              ctx.defaultGstin,
              ctx.defaultState,
              ctx.defaultStateCode,
            )
          : null;
      const destProfile =
        destWh
          ? this.warehouseGstProfile(
              destWh,
              ctx.entityMap,
              ctx.defaultGstin,
              ctx.defaultState,
              ctx.defaultStateCode,
            )
          : null;

      const docPreview =
        sourceProfile && destProfile
          ? resolveTransferDocumentType(sourceProfile, destProfile)
          : null;

      const factoryStock = sourceFactory
        ? factoryStockPools.get(sourceFactory.id) ?? new Map<string, number>()
        : new Map<string, number>();

      const lines = target.lowSkus.map((sku) => {
        const needQty = Math.max(threshold - sku.quantity, 1);
        const factoryAvailable = factoryStock.get(sku.variantId) ?? 0;
        const suggestedQty = Math.min(needQty, factoryAvailable);
        if (suggestedQty > 0) {
          factoryStock.set(sku.variantId, factoryAvailable - suggestedQty);
        }
        return {
          variantId: sku.variantId,
          productName: sku.productName,
          currentQty: sku.quantity,
          threshold,
          needQty,
          factoryAvailable,
          suggestedQty,
          shortfall: Math.max(needQty - suggestedQty, 0),
        };
      });
      const suggestedUnits = round2(lines.reduce((s, l) => s + l.suggestedQty, 0));
      const shortfallUnits = round2(lines.reduce((s, l) => s + l.shortfall, 0));

      return {
        branchId: target.branchId,
        branchCode: target.branchCode,
        branchName: target.branchName,
        warehouseId: target.warehouseId,
        legalEntityId: destLegalEntityId,
        legalEntityName: destEntity?.legalName ?? null,
        legalEntityGstin: destEntity?.gstin ?? null,
        sourceFactoryId: sourceFactory?.id ?? null,
        sourceFactoryName: sourceFactory?.name ?? null,
        documentType: docPreview?.documentType ?? null,
        isInterState: docPreview?.isInterState ?? null,
        sourceGstin: docPreview?.sourceGstin ?? null,
        destGstin: docPreview?.destGstin ?? null,
        needsLegalEntityMapping: Boolean(!destLegalEntityId && ctx.legalEntities.length > 0),
        lowSkuCount: lines.length,
        suggestedUnits,
        shortfallUnits,
        fullyFulfillable: shortfallUnits === 0 && lines.length > 0,
        lines,
      };
    });

    type PlannerPlan = (typeof plans)[number];
    const groupMap = new Map<
      string,
      {
        legalEntityId: string | null;
        legalEntityName: string;
        legalEntityGstin: string | null;
        factoryWarehouse: { id: string; name: string } | null;
        plans: PlannerPlan[];
      }
    >();

    for (const plan of plans) {
      const key = plan.legalEntityId ?? '__unmapped__';
      const entity = plan.legalEntityId ? ctx.entityMap.get(plan.legalEntityId) : null;
      const group = groupMap.get(key) ?? {
        legalEntityId: plan.legalEntityId,
        legalEntityName: entity?.legalName ?? plan.legalEntityName ?? 'Unmapped branches',
        legalEntityGstin: entity?.gstin ?? plan.legalEntityGstin ?? null,
        factoryWarehouse: plan.sourceFactoryId
          ? { id: plan.sourceFactoryId, name: plan.sourceFactoryName ?? '' }
          : null,
        plans: [],
      };
      group.plans.push(plan);
      groupMap.set(key, group);
    }

    const legalEntityGroups = [...groupMap.values()].sort((a, b) =>
      a.legalEntityName.localeCompare(b.legalEntityName),
    );

    const unmappedCount = plans.filter((p) => p.needsLegalEntityMapping).length;
    const stiCount = plans.filter((p) => p.documentType === 'STOCK_TRANSFER_INVOICE').length;
    const dcCount = plans.filter((p) => p.documentType === 'DELIVERY_CHALLAN').length;

    return {
      threshold,
      factoryWarehouse: ctx.centralFactory
        ? { id: ctx.centralFactory.id, name: ctx.centralFactory.name }
        : null,
      factoryWarehouses: ctx.factories.map((f) => ({
        id: f.id,
        name: f.name,
        code: f.code,
        legalEntityId: f.legalEntityId,
        legalEntityName: f.legalEntityId ? ctx.entityMap.get(f.legalEntityId)?.legalName ?? null : null,
      })),
      legalEntityGroups,
      summary: {
        branchCount: plans.length,
        totalLowSkus: plans.reduce((s, p) => s + p.lowSkuCount, 0),
        fulfillableBranches: plans.filter((p) => p.fullyFulfillable).length,
        totalSuggestedUnits: round2(plans.reduce((s, p) => s + p.suggestedUnits, 0)),
        legalEntityCount: legalEntityGroups.filter((g) => g.legalEntityId).length,
        unmappedBranches: unmappedCount,
        stockTransferInvoiceCount: stiCount,
        deliveryChallanCount: dcCount,
      },
      plans,
      note:
        unmappedCount > 0
          ? `${unmappedCount} branch(es) not mapped to a legal entity — map under Group structure. Stock pools per source factory; cross-GST transfers use Stock Transfer Invoice.`
          : 'Transfer planner — stock allocated per source factory (legal entity). Same GSTIN → Delivery Challan; different GSTIN → Stock Transfer Invoice.',
    };
  }

  private async retailSaleGstTreatment(tenantId: string): Promise<GstTreatment> {
    const row = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
      select: { invoiceConfig: true },
    });
    return parseInvoiceConfig(row?.invoiceConfig).defaultGstTreatment;
  }

  /** Catalog names + tenant brand for sales / item-wise reports (incl. 0-stock SKUs). */
  async getVariantCatalogDisplay(tenantId: string, variantIds: string[]) {
    const ids = [...new Set(variantIds.map((id) => id.trim()).filter(Boolean))].slice(0, 200);
    if (!ids.length) return { variants: [] };

    const rows = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: ids } },
      select: {
        id: true,
        variantName: true,
        imageUrl: true,
        tenantProduct: {
          select: {
            name: true,
            imageUrl: true,
            tenantBrand: { select: { name: true } },
            brand: { select: { name: true } },
          },
        },
      },
    });

    return {
      variants: rows.map((v) => ({
        id: v.id,
        productName: v.tenantProduct.name,
        variantName: v.variantName,
        brandName: v.tenantProduct.tenantBrand?.name ?? v.tenantProduct.brand?.name ?? null,
        imageUrl: v.imageUrl ?? v.tenantProduct.imageUrl ?? null,
      })),
    };
  }

  async getBranchStock(tenantId: string, branchId: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    const saleGstTreatment = await this.retailSaleGstTreatment(tenantId);
    const threshold = await this.lowStockThreshold(tenantId);
    const warehouseId = branch.warehouseId
      ? branch.warehouseId
      : await this.branches.ensureRetailBranchWarehouse(tenantId, branchId);

    const stock = await this.warehouse.getWarehouseStock(
      tenantId,
      warehouseId,
      ManufactureProductKind.FINISHED_GOOD,
    );

    let items: Array<Record<string, unknown>> = (stock.items as Array<Record<string, unknown>>).map(
      (item) => {
        const qty = Number(item.quantity ?? 0);
        return {
          ...item,
          lowStock: qty < threshold,
          reorderSuggested: qty < threshold,
        };
      },
    );

    items = await this.mergeBrandCatalogIntoBranchStock(tenantId, branchId, items);

    const variantIds = items.map((i) => String(i.variantId));
    const factoryPool = await this.resolveFactoryStockPool(tenantId, variantIds);
    const factoryGodowns = await this.listFactoryWarehouses(tenantId);

    let factoryTotalQuantity = 0;
    items = items.map((item) => {
      const outletQty = Number(item.quantity ?? 0);
      const factoryQty = factoryPool.get(String(item.variantId))?.available ?? 0;
      const lowStock = outletQty < threshold;
      return {
        ...item,
        outletQuantity: outletQty,
        factoryQuantity: factoryQty,
        quantity: outletQty,
        lowStock,
        reorderSuggested: lowStock,
      };
    });

    items = await this.collapseBranchStockSkuAliases(tenantId, branchId, items, threshold);
    factoryTotalQuantity = items.reduce(
      (s, i) => s + Number(i.factoryQuantity ?? 0),
      0,
    );

    const lowItems = items.filter((i) => i.lowStock);
    const outletTotalQuantity = items.reduce((s, i) => s + Number(i.outletQuantity ?? i.quantity ?? 0), 0);

    const outletWh = await this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId },
      select: { name: true, code: true },
    });
    const whLabel = outletWh ? `${outletWh.name} (${outletWh.code})` : 'outlet store';
    const factoryLabels = factoryGodowns.map((f) => f.name).join(', ');
    let transferHint: string | null = null;
    if (outletTotalQuantity <= 0 && factoryTotalQuantity > 0) {
      transferHint =
        `Counter godown "${whLabel}" is empty — factory (${factoryLabels || 'plant'}) has ~${Math.round(factoryTotalQuantity)} units. Transfer & receive here to bill on mobile.`;
    } else if (outletTotalQuantity <= 0 && items.length > 0) {
      transferHint =
        `Outlet sales godown "${whLabel}" is empty. Factory godowns are separate — transfer FG via Branches → Stock → Receive.`;
    } else if (lowItems.length) {
      transferHint = `Send FG from factory to ${branch.name} — ${lowItems.length} SKU(s) below ${threshold} units at counter`;
    }

    let catalogHint: string | null = null;
    if (items.length === 0) {
      const legalMap = await this.loadRetailBranchLegalMap(tenantId, [branchId]);
      const legalEntityId = legalMap.get(branchId)?.legalEntityId ?? null;
      if (!legalEntityId) {
        catalogHint =
          'This branch has no GST company mapping — set the company on the retail branch in web (Branches → edit).';
      } else {
        const allowedBrands = await this.tenantBrandIdsForLegalEntity(tenantId, legalEntityId);
        if (!allowedBrands.length) {
          catalogHint =
            'No brands for this branch’s GST company — add a tenant brand under Setup → Org for that company, then link FG products to it.';
        } else {
          catalogHint =
            'No finished goods for this company’s brands — assign Tenant brand on each FG product (same GST company as this branch), or use Stock → Request after HQ adds catalog.';
        }
      }
    }

    return {
      branch: { id: branch.id, code: branch.code, name: branch.name, warehouseId },
      saleGstTreatment,
      lowStockThreshold: threshold,
      factoryGodowns: factoryGodowns.map((f) => ({ id: f.id, name: f.name, code: f.code })),
      summary: {
        skuCount: items.length,
        totalQuantity: outletTotalQuantity,
        totalQty: outletTotalQuantity,
        outletTotalQuantity,
        factoryTotalQuantity: Math.round(factoryTotalQuantity * 1000) / 1000,
        lowSkuCount: lowItems.length,
        needsReorder: lowItems.length > 0,
      },
      items,
      lowItems,
      transferHint,
      catalogHint,
    };
  }

  /** Single payload for manufacturing trade branch manager mobile desk home */
  async branchDeskDashboard(tenantId: string, branchId: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
      select: { id: true, code: true, name: true, warehouseId: true },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const today = istCalendarDate();
    const yesterday = addIstCalendarDays(today, -1);
    const chartStart = addIstCalendarDays(today, -6);
    const chartFrom = dbDateFromIstCalendar(chartStart);
    const monthStartStr = `${today.slice(0, 7)}-01`;
    const monthFrom = dbDateFromIstCalendar(monthStartStr);
    const tomorrowBill = dbDateFromIstCalendar(addIstCalendarDays(today, 1));
    const tomorrowStart = parseIstCalendarDate(addIstCalendarDays(today, 1));

    const displayDate = parseIstCalendarDate(today).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });

    const chartLabel = (dateStr: string) =>
      parseIstCalendarDate(dateStr).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Kolkata',
      });

    const pctChange = (current: number, previous: number) => {
      if (previous <= 0) return null;
      return Math.round(((current - previous) / previous) * 1000) / 10;
    };

    const branchStaff = await this.prisma.manufactureRetailBranchStaff.findMany({
      where: { tenantId, retailBranchId: branchId },
      select: { employeeId: true },
    });
    const staffEmployeeIds = branchStaff.map((s) => s.employeeId);

    const [
      bills7d,
      billsMtd,
      stockPayload,
      dispatchedRequests,
      pendingExpenses,
      expensesToday,
      receivedToday,
      pendingStockRequests,
      staffPunchesToday,
      unpostedCashSales,
    ] = await Promise.all([
        this.prisma.manufactureSupplyBill.findMany({
          where: {
            tenantId,
            retailBranchId: branchId,
            status: { not: ManufactureSupplyBillStatus.CANCELLED },
            OR: [
              { billDate: { gte: chartFrom, lt: tomorrowBill } },
              { createdAt: { gte: parseIstCalendarDate(chartStart), lt: tomorrowStart } },
            ],
          },
          select: {
            id: true,
            billNo: true,
            billDate: true,
            createdAt: true,
            createdBy: true,
            customerName: true,
            paymentMode: true,
            grandTotal: true,
            amountPaid: true,
            balanceDue: true,
            status: true,
            lines: { select: { id: true } },
            payments: { select: { amount: true, paymentMode: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.manufactureSupplyBill.findMany({
          where: {
            tenantId,
            retailBranchId: branchId,
            status: { not: ManufactureSupplyBillStatus.CANCELLED },
            OR: [
              { billDate: { gte: monthFrom, lt: tomorrowBill } },
              { createdAt: { gte: parseIstCalendarDate(monthStartStr), lt: tomorrowStart } },
            ],
          },
          select: { grandTotal: true, billDate: true, createdAt: true },
        }),
        this.getBranchStock(tenantId, branchId),
        this.prisma.manufactureRetailBranchStockRequest.findMany({
          where: { tenantId, retailBranchId: branchId, status: 'DISPATCHED' },
          orderBy: { updatedAt: 'desc' },
          take: 10,
        }),
        this.prisma.manufactureExpense.findMany({
          where: {
            tenantId,
            retailBranchId: branchId,
            approvalStatus: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
          },
          include: { categoryDef: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        this.prisma.manufactureExpense.findMany({
          where: {
            tenantId,
            retailBranchId: branchId,
            createdAt: { gte: parseIstCalendarDate(today), lt: tomorrowStart },
          },
          include: { categoryDef: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        this.prisma.manufactureRetailBranchStockRequest.findMany({
          where: {
            tenantId,
            retailBranchId: branchId,
            status: 'RECEIVED',
            receivedAt: { gte: parseIstCalendarDate(today), lt: tomorrowStart },
          },
          orderBy: { receivedAt: 'desc' },
          take: 5,
        }),
        this.prisma.manufactureRetailBranchStockRequest.count({
          where: { tenantId, retailBranchId: branchId, status: 'PENDING' },
        }),
        staffEmployeeIds.length
          ? this.prisma.manufactureAttendancePunch.findMany({
              where: {
                tenantId,
                employeeId: { in: staffEmployeeIds },
                punchedAt: { gte: parseIstCalendarDate(today), lt: tomorrowStart },
              },
              select: { employeeId: true, punchType: true },
            })
          : Promise.resolve([]),
        this.sumUnpostedCashSales(tenantId, branchId),
      ]);

    const saleDay = (b: { billDate: Date; createdAt: Date }) =>
      retailSaleCalendarDay(b.billDate, b.createdAt);

    const billsToday = bills7d.filter((b) => saleDay(b) === today);
    const billsYesterday = bills7d.filter((b) => saleDay(b) === yesterday);

    const todaySales = round2(billsToday.reduce((s, b) => s + Number(b.grandTotal), 0));
    const mtdSales = round2(
      billsMtd
        .filter((b) => {
          const day = saleDay(b);
          return day >= monthStartStr && day <= today;
        })
        .reduce((s, b) => s + Number(b.grandTotal), 0),
    );
    const yesterdaySales = round2(billsYesterday.reduce((s, b) => s + Number(b.grandTotal), 0));
    const billCount = billsToday.length;
    const billCountYesterday = billsYesterday.length;
    const cashCollected = sumBillPaymentBreakdowns(billsToday).cash;
    const cashYesterday = sumBillPaymentBreakdowns(billsYesterday).cash;

    const lowItems = (stockPayload.lowItems ?? []) as Array<Record<string, unknown>>;
    const stockAlerts = lowItems.length;
    const lowStockPreview = lowItems
      .slice(0, 2)
      .map((i) => {
        const variant = String(i.variantName ?? i.variantLabel ?? '').trim();
        const product = String(i.productName ?? i.name ?? 'Item').trim();
        return variant ? `${product} ${variant}` : product;
      });

    const salesByDay = new Map<string, number>();
    for (let i = 0; i < 7; i += 1) {
      const d = addIstCalendarDays(chartStart, i);
      salesByDay.set(d, 0);
    }
    for (const b of bills7d) {
      const key = saleDay(b);
      if (!salesByDay.has(key)) continue;
      salesByDay.set(key, round2((salesByDay.get(key) ?? 0) + Number(b.grandTotal)));
    }
    const salesChart = [...salesByDay.entries()].map(([date, total]) => ({
      date,
      label: chartLabel(date),
      total,
    }));

    const payBreakdown = sumBillPaymentBreakdowns(billsToday);
    const payments = {
      cash: payBreakdown.cash,
      upi: payBreakdown.upi,
      card: payBreakdown.card,
      others: payBreakdown.other,
    };

    const pendingExpenseTotal = round2(
      pendingExpenses.reduce((s, e) => s + Number(e.amount), 0),
    );

    const attention: Array<{
      id: string;
      title: string;
      message: string;
      tone: 'danger' | 'warning' | 'info';
      screen: string;
    }> = [];

    if (stockAlerts > 0) {
      const names = lowStockPreview.join(', ');
      const more = stockAlerts > lowStockPreview.length
        ? ` and ${stockAlerts - lowStockPreview.length} more`
        : '';
      attention.push({
        id: 'low-stock',
        title: 'Low stock alert',
        message: `${stockAlerts} item${stockAlerts === 1 ? '' : 's'} are low in stock${names ? ` — ${names}${more}` : ''}`,
        tone: 'danger',
        screen: 'BranchLowStock',
      });
    }
    if (dispatchedRequests.length > 0) {
      attention.push({
        id: 'pending-receipts',
        title: 'Pending receipts',
        message: `${dispatchedRequests.length} stock receipt${dispatchedRequests.length === 1 ? '' : 's'} pending — tap to receive`,
        tone: 'warning',
        screen: 'BranchStockInbound',
      });
    }
    if (pendingExpenses.length > 0) {
      attention.push({
        id: 'pending-expenses',
        title: 'Awaiting approval',
        message: `${pendingExpenses.length} expense${pendingExpenses.length === 1 ? '' : 's'} awaiting approval — total ${pendingExpenseTotal}`,
        tone: 'info',
        screen: 'BranchExpenses',
      });
    }
    if (unpostedCashSales > 0) {
      attention.push({
        id: 'unposted-cash',
        title: 'Cash not in ledger',
        message: `₹${unpostedCashSales} cash collected but not in branch cash ledger — settle biller counters or sync legacy sales on web`,
        tone: 'warning',
        screen: 'BranchCashLedger',
      });
    }
    if (pendingStockRequests > 0) {
      attention.push({
        id: 'stock-req-pending',
        title: 'Stock requests at HQ',
        message: `${pendingStockRequests} request${pendingStockRequests === 1 ? '' : 's'} waiting for plant approval`,
        tone: 'warning',
        screen: 'BranchStock',
      });
    }

    const staffCount = staffEmployeeIds.length;
    const presentIds = new Set(
      staffPunchesToday
        .filter((p) => String(p.punchType) === 'CHECK_IN')
        .map((p) => p.employeeId),
    );
    const presentCount = presentIds.size;
    const absentCount = Math.max(staffCount - presentCount, 0);
    if (staffCount > 0 && absentCount > 0 && staffPunchesToday.length > 0) {
      attention.push({
        id: 'attendance',
        title: 'Staff attendance',
        message: `${absentCount} of ${staffCount} not checked in today`,
        tone: 'warning',
        screen: 'BranchAttendance',
      });
    }

    type ActivityRow = {
      id: string;
      type: 'sale' | 'stock' | 'expense';
      title: string;
      subtitle: string;
      amount?: number;
      meta?: string;
      at: string;
    };
    const activity: ActivityRow[] = [];

    for (const b of billsToday.slice(0, 6)) {
      const lineCount = b.lines.length;
      activity.push({
        id: `sale-${b.id}`,
        type: 'sale',
        title: `Sale #${b.billNo ?? '—'}`,
        subtitle: `${lineCount} item${lineCount === 1 ? '' : 's'} · ${String(b.paymentMode ?? '—')}`,
        amount: Number(b.grandTotal),
        at: b.createdAt.toISOString(),
      });
    }
    for (const r of receivedToday) {
      const lines = Array.isArray(r.dispatchLines) ? r.dispatchLines : r.lines;
      const count = Array.isArray(lines) ? lines.length : 0;
      activity.push({
        id: `recv-${r.id}`,
        type: 'stock',
        title: 'Stock received',
        subtitle: r.requestNo,
        meta: count ? `${count} line${count === 1 ? '' : 's'}` : undefined,
        at: (r.receivedAt ?? r.updatedAt).toISOString(),
      });
    }
    for (const e of expensesToday.slice(0, 4)) {
      const label = e.categoryDef?.name ?? e.category.replace(/_/g, ' ');
      activity.push({
        id: `exp-${e.id}`,
        type: 'expense',
        title: 'Expense submitted',
        subtitle: label,
        amount: Number(e.amount),
        at: e.createdAt.toISOString(),
      });
    }
    activity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    const outstanding = round2(
      bills7d
        .filter((b) => {
          const mode = String(b.paymentMode ?? '').toUpperCase();
          const status = String(b.status ?? '').toUpperCase();
          return mode === 'CREDIT' && ['OPEN', 'PARTIALLY_PAID'].includes(status);
        })
        .reduce((s, b) => s + Number(b.balanceDue ?? 0), 0),
    );

    const creatorIds = [...new Set(billsToday.map((b) => b.createdBy).filter(Boolean))] as string[];
    const sellerEmployees = creatorIds.length
      ? await this.prisma.manufactureEmployee.findMany({
          where: { tenantId, userId: { in: creatorIds } },
          select: { userId: true, fullName: true, employeeCode: true },
        })
      : [];
    const sellerByUserId = new Map(
      sellerEmployees.filter((e) => e.userId).map((e) => [e.userId!, e]),
    );
    const staffSalesMap = new Map<
      string,
      { staffKey: string; staffName: string; employeeCode?: string; billCount: number; grandTotal: number }
    >();
    for (const bill of billsToday) {
      const staffKey = bill.createdBy ?? 'unknown';
      const emp = bill.createdBy ? sellerByUserId.get(bill.createdBy) : undefined;
      const staffName = emp?.fullName ?? (bill.createdBy ? 'Staff' : '—');
      const row = staffSalesMap.get(staffKey) ?? {
        staffKey,
        staffName,
        employeeCode: emp?.employeeCode,
        billCount: 0,
        grandTotal: 0,
      };
      row.billCount += 1;
      row.grandTotal = round2(row.grandTotal + Number(bill.grandTotal));
      staffSalesMap.set(staffKey, row);
    }
    const salesByStaff = [...staffSalesMap.values()].sort((a, b) => b.grandTotal - a.grandTotal);

    return {
      branch: { id: branch.id, code: branch.code, name: branch.name },
      asOfDate: today,
      displayDate,
      glance: {
        todaySales,
        mtdSales,
        todaySalesTrend: pctChange(todaySales, yesterdaySales),
        billCount,
        billCountTrend: pctChange(billCount, billCountYesterday),
        cashCollected,
        cashCollectedTrend: pctChange(cashCollected, cashYesterday),
        stockAlerts,
      },
      salesByStaff,
      payments,
      salesChart,
      lowStockPreview,
      attention,
      activity: activity.slice(0, 8),
      attendance: staffCount > 0
        ? {
            staff: staffCount,
            present: presentCount,
            absent: absentCount,
            late: 0,
          }
        : null,
      summary: {
        outstanding,
        pendingReceipts: dispatchedRequests.length,
        pendingStockRequests,
        pendingExpenseCount: pendingExpenses.length,
        pendingExpenseTotal,
      },
    };
  }

  async reorderSuggestions(tenantId: string) {
    const threshold = await this.lowStockThreshold(tenantId);
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });
    if (!branches.length) return { threshold, suggestions: [] };

    const warehouseIds = branches.map((b) => b.warehouseId).filter(Boolean) as string[];
    const balances = warehouseIds.length
      ? await this.prisma.stockBalance.findMany({
          where: { tenantId, warehouseId: { in: warehouseIds }, quantityOnHand: { gt: 0 } },
          include: {
            tenantProductVariant: {
              include: { tenantProduct: { select: { name: true } } },
            },
          },
        })
      : [];

    const byBranch = new Map<string, Array<{ variantId: string; productName: string; quantity: number }>>();
    for (const b of balances) {
      const qty = Number(b.quantityOnHand);
      if (qty >= threshold) continue;
      const branch = branches.find((br) => br.warehouseId === b.warehouseId);
      if (!branch) continue;
      const list = byBranch.get(branch.id) ?? [];
      list.push({
        variantId: b.tenantProductVariantId,
        productName: b.tenantProductVariant.tenantProduct.name,
        quantity: qty,
      });
      byBranch.set(branch.id, list);
    }

    const suggestions = branches
      .filter((b) => byBranch.has(b.id))
      .map((b) => ({
        branchId: b.id,
        branchCode: b.code,
        branchName: b.name,
        warehouseId: b.warehouseId,
        lowSkus: byBranch.get(b.id) ?? [],
      }));

    return { threshold, suggestions };
  }

  async reorderAlertMessage(tenantId: string, branchId?: string) {
    const { threshold, suggestions } = await this.reorderSuggestions(tenantId);
    const targets = branchId
      ? suggestions.filter((s) => s.branchId === branchId)
      : suggestions;

    if (!targets.length) {
      return { message: 'All branches are above stock threshold — no reorder needed.', targets: [] };
    }

    const lines = targets.map((s) => {
      const skuList = s.lowSkus
        .slice(0, 5)
        .map((sku) => `${sku.productName} (${sku.quantity})`)
        .join(', ');
      const more = s.lowSkus.length > 5 ? ` +${s.lowSkus.length - 5} more` : '';
      return `• ${s.branchName}: ${skuList}${more}`;
    });

    const message = [
      'Vedic Hivery — Branch stock reorder alert',
      `${targets.length} outlet(s) below ${threshold} units/SKU:`,
      ...lines,
      'Please arrange factory FG transfer.',
    ].join('\n');

    return { message, threshold, targets };
  }

  async notifyReorderAlert(tenantId: string, opts: { branchId?: string; toPhone?: string }) {
    const { message, targets } = await this.reorderAlertMessage(tenantId, opts.branchId);
    if (!targets.length) {
      return { sent: false, message, hint: 'No low-stock branches to notify' };
    }

    let phone = opts.toPhone?.trim();
    if (!phone && opts.branchId) {
      const branch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: opts.branchId, tenantId },
        include: {
          staff: {
            where: { staffRole: 'MANAGER' },
            include: { employee: { select: { mobile: true } } },
            take: 1,
          },
        },
      });
      phone = branch?.contactPhone?.trim() || branch?.staff[0]?.employee.mobile?.trim() || undefined;
    }

    if (!phone) {
      return {
        sent: false,
        message,
        whatsappUrl: `https://wa.me/?text=${encodeURIComponent(message)}`,
        hint: 'Provide toPhone or set branch contact / manager mobile',
      };
    }

    const creds = this.whatsapp.globalCreds();
    if (creds) {
      try {
        const result = await this.whatsapp.sendTextMessage({ creds, to: phone, text: message });
        return { sent: true, to: phone, message, result };
      } catch {
        // fall through to wa.me link
      }
    }

    const link = this.whatsapp.waMeLink(phone, message);
    return {
      sent: false,
      to: phone,
      message,
      whatsappUrl: link.mode === 'link' ? link.url : undefined,
      hint: link.mode === 'link' ? link.hint : undefined,
    };
  }

  async gstFilingReminderMessage(tenantId: string, month: string) {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m) throw new BadRequestException('month must be YYYY-MM');
    const from = `${month}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${month}-${String(lastDay).padStart(2, '0')}`;
    const start = new Date(from);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: { not: null },
        billDate: { gte: start, lte: end },
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
      },
      select: { subtotal: true, taxAmount: true, gstInvoiceNo: true },
    });

    const taxable = round2(bills.reduce((s, b) => s + Number(b.subtotal), 0));
    const tax = round2(bills.reduce((s, b) => s + Number(b.taxAmount), 0));
    const missingGst = bills.filter((b) => !b.gstInvoiceNo?.trim()).length;

    const lines = [
      `Vedic Hivery — GST filing reminder (${month})`,
      `Branch B2C: taxable ₹${taxable.toLocaleString('en-IN')} · tax ₹${tax.toLocaleString('en-IN')} · ${bills.length} bill(s)`,
    ];
    if (missingGst > 0) {
      lines.push(`⚠ ${missingGst} bill(s) missing GST invoice no — fix before GSTR-1 upload`);
    }
    lines.push('Download filing pack from ERP → Branches → GST filing');
    lines.push('Merge with HO GSTR-1 & file GSTR-3B before due date');

    return { message: lines.join('\n'), month, summary: { taxable, tax, billCount: bills.length, missingGst } };
  }

  async notifyGstFilingReminder(
    tenantId: string,
    opts: { month?: string; toPhone?: string },
  ) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const y = Number(parts.find((p) => p.type === 'year')?.value ?? 0);
    const m = Number(parts.find((p) => p.type === 'month')?.value ?? 0);
    const prior = new Date(y, m - 2, 1);
    const defaultMonth = `${prior.getFullYear()}-${String(prior.getMonth() + 1).padStart(2, '0')}`;
    const month = opts.month?.trim() || defaultMonth;

    const { message, summary } = await this.gstFilingReminderMessage(tenantId, month);
    const phone = opts.toPhone?.trim() || cfg.gstFilingReminderPhone?.trim();
    if (!phone) {
      return {
        sent: false,
        message,
        summary,
        whatsappUrl: `https://wa.me/?text=${encodeURIComponent(message)}`,
        hint: 'Set GST reminder phone in automation settings or pass toPhone',
      };
    }

    const creds = this.whatsapp.globalCreds();
    if (creds) {
      try {
        const result = await this.whatsapp.sendTextMessage({ creds, to: phone, text: message });
        return { sent: true, to: phone, month, message, summary, result };
      } catch {
        // fall through
      }
    }

    const link = this.whatsapp.waMeLink(phone, message);
    return {
      sent: false,
      to: phone,
      month,
      message,
      summary,
      whatsappUrl: link.mode === 'link' ? link.url : undefined,
      hint: link.mode === 'link' ? link.hint : undefined,
    };
  }

  async createReorderTransferDrafts(
    tenantId: string,
    opts: { branchId?: string; branchIds?: string[]; autoDispatch?: boolean },
    userId?: string,
  ) {
    const { threshold, suggestions } = await this.reorderSuggestions(tenantId);
    let targets = suggestions;
    if (opts.branchIds?.length) {
      const idSet = new Set(opts.branchIds);
      targets = suggestions.filter((s) => idSet.has(s.branchId));
    } else if (opts.branchId) {
      targets = suggestions.filter((s) => s.branchId === opts.branchId);
    }

    if (!targets.length) {
      return {
        message: 'All branches are above stock threshold — no transfer drafts needed',
        threshold,
        transfers: [],
        skipped: [],
      };
    }

    const ctx = await this.loadTransferPlannerContext(tenantId);
    if (!ctx.factories.length) {
      throw new BadRequestException(
        'No factory warehouse found — create a FACTORY warehouse before drafting replenishment transfers',
      );
    }

    const legalMap = await this.loadRetailBranchLegalMap(
      tenantId,
      targets.map((t) => t.branchId),
    );

    const allVariantIds = [
      ...new Set(targets.flatMap((t) => t.lowSkus.map((s) => s.variantId))),
    ];
    const factoryIds = ctx.factories.map((f) => f.id);
    const factoryBalances = allVariantIds.length
      ? await this.prisma.stockBalance.findMany({
          where: {
            tenantId,
            warehouseId: { in: factoryIds },
            tenantProductVariantId: { in: allVariantIds },
          },
        })
      : [];

    const factoryStockPools = new Map<string, Map<string, number>>();
    for (const factory of ctx.factories) {
      factoryStockPools.set(factory.id, new Map());
    }
    for (const balance of factoryBalances) {
      const pool = factoryStockPools.get(balance.warehouseId);
      if (!pool) continue;
      pool.set(balance.tenantProductVariantId, Number(balance.quantityOnHand));
    }

    const transferDate = istCalendarDate();
    const transfers: Array<{
      branchId: string;
      branchName: string;
      transferId: string;
      transferNo: string;
      lineCount: number;
      sourceFactoryName?: string;
      documentType?: string | null;
    }> = [];
    const skipped: Array<{ branchId: string; branchName: string; reason: string }> = [];

    for (const target of targets) {
      if (!target.warehouseId) {
        skipped.push({
          branchId: target.branchId,
          branchName: target.branchName,
          reason: 'No sales godown linked to this retail branch',
        });
        continue;
      }
      const branchLegal = legalMap.get(target.branchId);
      const destLegalEntityId = branchLegal?.legalEntityId ?? null;
      const sourceFactory = this.resolveSourceFactory(
        destLegalEntityId,
        ctx.factories,
        ctx.centralFactory,
      );
      if (!sourceFactory) {
        skipped.push({
          branchId: target.branchId,
          branchName: target.branchName,
          reason: 'No source factory configured for this branch',
        });
        continue;
      }

      const factoryStock = factoryStockPools.get(sourceFactory.id) ?? new Map<string, number>();
      const lines: Array<{ variantId: string; quantity: number }> = [];
      for (const sku of target.lowSkus) {
        const need = Math.max(threshold - sku.quantity, 1);
        const available = factoryStock.get(sku.variantId) ?? 0;
        const qty = Math.min(need, available);
        if (qty <= 0) continue;
        factoryStock.set(sku.variantId, available - qty);
        lines.push({ variantId: sku.variantId, quantity: qty });
      }

      if (!lines.length) {
        skipped.push({
          branchId: target.branchId,
          branchName: target.branchName,
          reason: `No FG stock at ${sourceFactory.name} for low SKUs`,
        });
        continue;
      }

      const sourceWh = ctx.factories.find((f) => f.id === sourceFactory.id);
      const destWh = branchLegal?.destWh ?? null;
      const sourceEntityId =
        sourceWh?.legalEntityId ?? sourceWh?.branch.legalEntityId ?? null;
      if (
        destLegalEntityId &&
        sourceEntityId &&
        destLegalEntityId !== sourceEntityId
      ) {
        skipped.push({
          branchId: target.branchId,
          branchName: target.branchName,
          reason:
            'Cross-GST company — raise inter-company PO from the child unit; plant will dispatch when stock is ready',
        });
        continue;
      }
      const docPreview =
        sourceWh && destWh
          ? resolveTransferDocumentType(
              this.warehouseGstProfile(
                sourceWh,
                ctx.entityMap,
                ctx.defaultGstin,
                ctx.defaultState,
                ctx.defaultStateCode,
              ),
              this.warehouseGstProfile(
                destWh,
                ctx.entityMap,
                ctx.defaultGstin,
                ctx.defaultState,
                ctx.defaultStateCode,
              ),
            )
          : null;

      const result = await this.warehouse.createTransfer(
        tenantId,
        {
          fromWarehouseId: sourceFactory.id,
          toWarehouseId: target.warehouseId,
          transferDate,
          lines,
          notes: `Reorder draft — ${target.branchName} · ${lines.length} SKU(s) below ${threshold} units${docPreview ? ` · ${docPreview.documentType}` : ''}`,
        },
        userId,
      );
      const transfer = (result as { transfer: { id: string; transferNo?: string } }).transfer;
      transfers.push({
        branchId: target.branchId,
        branchName: target.branchName,
        transferId: transfer.id,
        transferNo: transfer.transferNo ?? transfer.id.slice(0, 8),
        lineCount: lines.length,
        sourceFactoryName: sourceFactory.name,
        documentType: docPreview?.documentType ?? null,
      });
    }

    let autoApproved: Awaited<ReturnType<ManufacturingWarehouseService['bulkApproveDraftTransfers']>> | null =
      null;
    if (opts.autoDispatch && transfers.length) {
      autoApproved = await this.warehouse.bulkApproveDraftTransfers(
        tenantId,
        { ids: transfers.map((t) => t.transferId), autoDispatch: true },
        userId,
      );
    }

    return {
      message: autoApproved?.message
        ? autoApproved.message
        : transfers.length
          ? `Created ${transfers.length} draft transfer(s) — review and approve under Stock transfers`
          : 'No drafts created — replenish factory FG stock first',
      threshold,
      transfers,
      skipped,
      autoApproved,
    };
  }

  async createPlannerTransferDrafts(
    tenantId: string,
    opts: { branchIds?: string[]; autoDispatch?: boolean },
    userId?: string,
  ) {
    const planner = await this.transferPlanner(tenantId);
    const planBranchIds =
      opts.branchIds?.length
        ? opts.branchIds
        : planner.plans.map((p) => p.branchId);
    const fulfillableIds = planner.plans
      .filter((p) => p.suggestedUnits > 0 && planBranchIds.includes(p.branchId))
      .map((p) => p.branchId);
    if (!fulfillableIds.length) {
      return {
        message: 'No fulfillable transfer plans — check factory stock or branch selection',
        threshold: planner.threshold,
        transfers: [],
        skipped: [],
        plannerSummary: planner.summary,
      };
    }
    const result = await this.createReorderTransferDrafts(
      tenantId,
      { branchIds: fulfillableIds, autoDispatch: opts.autoDispatch },
      userId,
    );
    return { ...result, plannerSummary: planner.summary };
  }

  async listDayCloses(tenantId: string, branchId: string) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const closes = await this.prisma.manufactureRetailBranchDayClose.findMany({
      where: { tenantId, retailBranchId: branchId },
      orderBy: { closeDate: 'desc' },
      take: 30,
    });
    return {
      dayCloses: closes.map((c) => this.mapDayClose(c)),
    };
  }

  async closeDay(
    tenantId: string,
    branchId: string,
    dto: { closeDate?: string; notes?: string; createReturnTransfer?: boolean },
    userId?: string,
  ) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    const branchWarehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      branchId,
      userId,
    );

    const closeDate = dto.closeDate ? new Date(dto.closeDate) : new Date();
    const dayStart = new Date(closeDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(closeDate);
    dayEnd.setHours(23, 59, 59, 999);

    const existing = await this.prisma.manufactureRetailBranchDayClose.findUnique({
      where: {
        tenantId_retailBranchId_closeDate: { tenantId, retailBranchId: branchId, closeDate: dayStart },
      },
    });
    if (existing?.status === ManufactureRetailDayCloseStatus.CLOSED) {
      throw new BadRequestException('Day already closed');
    }

    const [bills, balances] = await Promise.all([
      this.prisma.manufactureSupplyBill.findMany({
        where: {
          tenantId,
          retailBranchId: branchId,
          billDate: { gte: dayStart, lte: dayEnd },
        },
      }),
      this.prisma.stockBalance.findMany({
        where: { tenantId, warehouseId: branchWarehouseId, quantityOnHand: { gt: 0 } },
        include: { tenantProductVariant: { select: { tenantProductId: true } } },
      }),
    ]);

    const productIds = [
      ...new Set(balances.map((b) => b.tenantProductVariant.tenantProductId)),
    ];
    const profiles = productIds.length
      ? await this.prisma.manufactureProductProfile.findMany({
          where: { tenantId, tenantProductId: { in: productIds } },
          select: { tenantProductId: true, buyPrice: true },
        })
      : [];
    const buyMap = new Map(
      profiles.map((p) => [p.tenantProductId, p.buyPrice != null ? Number(p.buyPrice) : 0]),
    );

    const salesTotal = round2(bills.reduce((s, b) => s + Number(b.grandTotal), 0));
    const taxTotal = round2(bills.reduce((s, b) => s + Number(b.taxAmount), 0));
    const stockQty = round2(balances.reduce((s, b) => s + Number(b.quantityOnHand), 0));
    let stockValue = 0;
    for (const b of balances) {
      const cost = buyMap.get(b.tenantProductVariant.tenantProductId) ?? 0;
      stockValue += Number(b.quantityOnHand) * cost;
    }
    stockValue = round2(stockValue);

    let returnTransferId: string | null = null;
    if (dto.createReturnTransfer && balances.length) {
      const factoryWh = await this.prisma.warehouse.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          warehouseKind: WarehouseKind.FACTORY,
          id: { not: branchWarehouseId },
        },
        orderBy: { createdAt: 'asc' },
      });
      if (factoryWh) {
        const transfer = await this.warehouse.createTransfer(
          tenantId,
          {
            fromWarehouseId: branchWarehouseId,
            toWarehouseId: factoryWh.id,
            transferDate: closeDate.toISOString().slice(0, 10),
            lines: balances.map((b) => ({
              variantId: b.tenantProductVariantId,
              quantity: Number(b.quantityOnHand),
            })),
            notes: `Return unsold stock — day close ${branch.code} ${dayStart.toISOString().slice(0, 10)}`,
          },
          userId,
        );
        returnTransferId = (transfer as { transfer: { id: string } }).transfer.id;
      }
    }

    const dayClose = await this.prisma.manufactureRetailBranchDayClose.upsert({
      where: {
        tenantId_retailBranchId_closeDate: { tenantId, retailBranchId: branchId, closeDate: dayStart },
      },
      create: {
        tenantId,
        retailBranchId: branchId,
        closeDate: dayStart,
        status: ManufactureRetailDayCloseStatus.CLOSED,
        billCount: bills.length,
        salesTotal,
        taxTotal,
        stockSkuCount: balances.length,
        stockQty,
        stockValue,
        returnTransferId,
        notes: dto.notes?.trim() || null,
        closedAt: new Date(),
        createdBy: userId,
      },
      update: {
        status: ManufactureRetailDayCloseStatus.CLOSED,
        billCount: bills.length,
        salesTotal,
        taxTotal,
        stockSkuCount: balances.length,
        stockQty,
        stockValue,
        returnTransferId,
        notes: dto.notes?.trim() || null,
        closedAt: new Date(),
      },
    });

    if (branch.branchType === 'MOVING' && branch.eventEndDate && branch.eventEndDate <= closeDate) {
      await this.prisma.manufactureRetailBranch.update({
        where: { id: branchId },
        data: { status: 'INACTIVE' },
      });
    }

    return {
      dayClose: this.mapDayClose(dayClose),
      returnTransferId,
    };
  }

  async deployReadiness(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);

    const [branchCount, factoryWh, pendingAudits, draftTransfers] = await Promise.all([
      this.prisma.manufactureRetailBranch.count({ where: { tenantId, status: 'ACTIVE' } }),
      this.prisma.warehouse.findFirst({
        where: { tenantId, deletedAt: null, warehouseKind: WarehouseKind.FACTORY },
        select: { id: true, name: true },
      }),
      this.prisma.manufactureRetailBranchStockAudit.count({
        where: { tenantId, status: { in: ['DRAFT', 'SUBMITTED'] } },
      }),
      this.prisma.manufactureStockTransfer.count({
        where: { tenantId, status: 'DRAFT', notes: { contains: 'Reorder draft' } },
      }),
    ]);

    const checks = [
      {
        id: 'module-enabled',
        label: 'Retail branches module enabled',
        status: cfg.enabled ? 'pass' : 'fail',
        hint: cfg.enabled ? undefined : 'Enable from branches dashboard',
      },
      {
        id: 'active-branches',
        label: 'At least one active retail branch',
        status: branchCount > 0 ? 'pass' : 'warn',
        hint: branchCount > 0 ? `${branchCount} branch(es)` : 'Create a branch and link warehouse',
      },
      {
        id: 'factory-warehouse',
        label: 'Factory warehouse for FG transfers',
        status: factoryWh ? 'pass' : 'fail',
        hint: factoryWh ? factoryWh.name : 'Create FACTORY warehouse kind',
      },
      {
        id: 'company-gstin',
        label: 'Company GSTIN in manufacturing settings',
        status: settings?.gstin?.trim() ? 'pass' : 'warn',
        hint: settings?.gstin?.trim() ? settings.gstin : 'Add GSTIN for tax invoices',
      },
      {
        id: 'pending-audits',
        label: 'No pending stock audits',
        status: pendingAudits === 0 ? 'pass' : 'warn',
        hint: pendingAudits ? `${pendingAudits} open audit(s)` : undefined,
      },
      {
        id: 'reorder-drafts',
        label: 'Reorder transfer drafts cleared',
        status: draftTransfers === 0 ? 'pass' : 'warn',
        hint: draftTransfers ? `${draftTransfers} draft reorder transfer(s)` : undefined,
      },
      {
        id: 'monthly-email',
        label: 'Monthly CA email configured',
        status:
          !cfg.monthlyPlEmailEnabled || cfg.monthlyPlEmailTo
            ? 'pass'
            : 'warn',
        hint:
          cfg.monthlyPlEmailEnabled && !cfg.monthlyPlEmailTo
            ? 'Set CA email in automation settings'
            : undefined,
      },
      {
        id: 'gst-filing-email',
        label: 'GST filing pack email configured',
        status:
          !cfg.gstFilingEmailEnabled || cfg.gstFilingEmailTo
            ? 'pass'
            : 'warn',
        hint:
          cfg.gstFilingEmailEnabled && !cfg.gstFilingEmailTo
            ? 'Set CA email for GST filing pack'
            : undefined,
      },
      {
        id: 'gst-filing-reminder',
        label: 'GST filing WhatsApp reminder configured',
        status:
          !cfg.gstFilingReminderEnabled || cfg.gstFilingReminderPhone
            ? 'pass'
            : 'warn',
        hint:
          cfg.gstFilingReminderEnabled && !cfg.gstFilingReminderPhone
            ? 'Set WhatsApp phone for GST filing reminder'
            : undefined,
      },
      {
        id: 'commission-auto-finalize',
        label: 'Partner commission auto-finalize',
        status: !cfg.commissionAutoFinalizeEnabled ? 'pass' : 'pass',
        hint: cfg.commissionAutoFinalizeEnabled
          ? `Runs on day ${cfg.commissionAutoFinalizeDay} for prior month`
          : undefined,
      },
      {
        id: 'weekly-digest-email',
        label: 'Weekly digest email configured',
        status: !cfg.weeklyDigestEmailEnabled || cfg.weeklyDigestEmailTo ? 'pass' : 'warn',
        hint:
          cfg.weeklyDigestEmailEnabled && !cfg.weeklyDigestEmailTo
            ? 'Set digest email in automation settings'
            : cfg.weeklyDigestEmailEnabled
              ? `Weekday ${cfg.weeklyDigestWeekday} (1=Mon)`
              : undefined,
      },
    ];

    const failCount = checks.filter((c) => c.status === 'fail').length;
    const warnCount = checks.filter((c) => c.status === 'warn').length;

    return {
      ready: failCount === 0,
      score: `${checks.length - failCount - warnCount}/${checks.length} clear`,
      failCount,
      warnCount,
      checks,
      migrationsNote:
        'Run scripts/mfg-prod-migrate.sh --apply on production DB (manual_retail_branches.sql through phase4).',
    };
  }

  private istToday(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }

  private eventStatus(dueDate: string): 'overdue' | 'due_soon' | 'upcoming' | 'done' {
    const today = this.istToday();
    if (dueDate < today) return 'overdue';
    const due = new Date(`${dueDate}T00:00:00+05:30`);
    const now = new Date(`${today}T00:00:00+05:30`);
    const diffDays = Math.round((due.getTime() - now.getTime()) / 86_400_000);
    if (diffDays <= 3) return 'due_soon';
    if (diffDays <= 0) return 'done';
    return 'upcoming';
  }

  async filingCalendar(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);
    const today = this.istToday();

    const events: Array<{
      id: string;
      returnMonth: string;
      type: string;
      label: string;
      dueDate: string;
      status: string;
      automated?: boolean;
    }> = [];

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    let y = Number(parts.find((p) => p.type === 'year')?.value ?? 0);
    let m = Number(parts.find((p) => p.type === 'month')?.value ?? 0);

    for (let i = -2; i <= 4; i++) {
      const d = new Date(y, m - 1 + i, 1);
      const returnMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const ny = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
      const nm = d.getMonth() === 11 ? 1 : d.getMonth() + 2;

      const gstr1Due = `${ny}-${String(nm).padStart(2, '0')}-11`;
      const gstr3bDue = `${ny}-${String(nm).padStart(2, '0')}-20`;
      const tdsDue = `${ny}-${String(nm).padStart(2, '0')}-07`;

      events.push({
        id: `gstr1-${returnMonth}`,
        returnMonth,
        type: 'GSTR1',
        label: `GSTR-1 filing (${returnMonth})`,
        dueDate: gstr1Due,
        status: this.eventStatus(gstr1Due),
      });
      events.push({
        id: `gstr3b-${returnMonth}`,
        returnMonth,
        type: 'GSTR3B',
        label: `GSTR-3B filing (${returnMonth})`,
        dueDate: gstr3bDue,
        status: this.eventStatus(gstr3bDue),
      });
      events.push({
        id: `tds-${returnMonth}`,
        returnMonth,
        type: 'TDS_194H',
        label: `TDS 194H deposit (${returnMonth} commission)`,
        dueDate: tdsDue,
        status: this.eventStatus(tdsDue),
      });

      if (cfg.monthlyPlEmailEnabled) {
        const plDue = `${ny}-${String(nm).padStart(2, '0')}-${String(cfg.monthlyPlEmailDay).padStart(2, '0')}`;
        events.push({
          id: `pl-email-${returnMonth}`,
          returnMonth,
          type: 'AUTO_EMAIL',
          label: 'Monthly P&L email to CA',
          dueDate: plDue,
          status: this.eventStatus(plDue),
          automated: true,
        });
      }
      if (cfg.gstFilingEmailEnabled) {
        const gstDue = `${ny}-${String(nm).padStart(2, '0')}-${String(cfg.gstFilingEmailDay).padStart(2, '0')}`;
        events.push({
          id: `gst-pack-${returnMonth}`,
          returnMonth,
          type: 'AUTO_EMAIL',
          label: 'GST filing pack email to CA',
          dueDate: gstDue,
          status: this.eventStatus(gstDue),
          automated: true,
        });
      }
      if (cfg.gstFilingReminderEnabled) {
        const remDue = `${ny}-${String(nm).padStart(2, '0')}-${String(cfg.gstFilingReminderDay).padStart(2, '0')}`;
        events.push({
          id: `gst-remind-${returnMonth}`,
          returnMonth,
          type: 'AUTO_WHATSAPP',
          label: 'GST filing WhatsApp reminder',
          dueDate: remDue,
          status: this.eventStatus(remDue),
          automated: true,
        });
      }
    }

    const overdue = events.filter((e) => e.status === 'overdue').length;
    const dueSoon = events.filter((e) => e.status === 'due_soon').length;

    return {
      today,
      summary: { totalEvents: events.length, overdue, dueSoon },
      events: events.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      note:
        'Standard monthly due dates for regular GST filers (GSTR-1 by 11th, GSTR-3B by 20th, TDS by 7th). Confirm with CA for your filing frequency.',
    };
  }

  filingCalendarIcal(tenantId: string) {
    return this.filingCalendar(tenantId).then((cal) => {
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Vedic Hivery//Branch Filing Calendar//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
      ];

      for (const e of cal.events) {
        const due = e.dueDate.replace(/-/g, '');
        const uid = `${e.id}@gumasta-branches`;
        const summary = e.label.replace(/[,;\\]/g, ' ');
        lines.push('BEGIN:VEVENT');
        lines.push(`UID:${uid}`);
        lines.push(`DTSTART;VALUE=DATE:${due}`);
        lines.push(`DTEND;VALUE=DATE:${due}`);
        lines.push(`SUMMARY:${summary}`);
        lines.push(`DESCRIPTION:Return month ${e.returnMonth} (${e.type})`);
        lines.push('END:VEVENT');
      }

      lines.push('END:VCALENDAR');
      return {
        filename: 'branch-filing-calendar.ics',
        ics: lines.join('\r\n'),
        eventCount: cal.events.length,
      };
    });
  }

  async productionRunbook(tenantId: string) {
    const readiness = await this.deployReadiness(tenantId);
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);

    return {
      ...readiness,
      moduleEnabled: cfg.enabled,
      runbook: [
        {
          step: 1,
          category: 'database',
          title: 'Apply retail branch SQL migrations',
          command: 'bash scripts/mfg-prod-migrate.sh --check',
          applyCommand: 'bash scripts/mfg-prod-migrate.sh --apply',
          detail: 'manual_retail_branches.sql through phase4 — idempotent, safe to re-run.',
        },
        {
          step: 2,
          category: 'env',
          title: 'Configure API environment',
          vars: [
            'BRANCH_REORDER_ALERTS_ENABLED=true',
            'BRANCH_MONTHLY_PL_EMAIL_ENABLED=true',
            'RESEND_API_KEY',
            'WHATSAPP_ACCESS_TOKEN (optional, for auto WhatsApp)',
          ],
        },
        {
          step: 3,
          category: 'settings',
          title: 'Enable module & create branches',
          detail:
            'Desktop → Manufacturing → Branches → Enable. Create retail branch, link warehouse & staff.',
        },
        {
          step: 4,
          category: 'automation',
          title: 'Configure CA email & WhatsApp reminders',
          detail: 'Set monthly P&L email, GST filing pack email, and optional WhatsApp reminder phone.',
        },
        {
          step: 5,
          category: 'verify',
          title: 'Smoke-test key endpoints',
          detail: 'Use authenticated API or desktop UI to verify dashboard, filing pack, and stock transfer flow.',
        },
      ],
      smokeTests: [
        { name: 'Branch config', method: 'GET', path: '/api/v1/manufacturing/branches/config' },
        { name: 'Dashboard', method: 'GET', path: '/api/v1/manufacturing/retail-branches/dashboard' },
        { name: 'Deploy readiness', method: 'GET', path: '/api/v1/manufacturing/retail-branches/deploy-readiness' },
        { name: 'Filing calendar', method: 'GET', path: '/api/v1/manufacturing/retail-branches/filing-calendar' },
        { name: 'Reorder suggestions', method: 'GET', path: '/api/v1/manufacturing/retail-branches/reorder-suggestions' },
      ],
      postDeployChecklist: [
        'Factory warehouse exists and FG stock available',
        'At least one active branch with linked godown',
        'GSTIN set in manufacturing company settings',
        'Run one test counter sale and verify stock deduction',
        'Generate GST filing pack for prior month',
      ],
    };
  }

  async tdsComplianceReport(tenantId: string, month: string) {
    const [y, m] = month.split('-').map(Number);
    const periodMonth = new Date(y, m - 1, 1);

    const statements = await this.prisma.manufactureRetailBranchCommissionStatement.findMany({
      where: { tenantId, periodMonth },
      include: {
        retailBranch: {
          select: { id: true, code: true, name: true, partnerName: true, partnerPan: true },
        },
      },
    });

    const totalCommission = round2(statements.reduce((s, c) => s + Number(c.commissionAmount), 0));
    const totalTds = round2(statements.reduce((s, c) => s + Number(c.tdsAmount), 0));
    const totalNet = round2(statements.reduce((s, c) => s + Number(c.netPayable), 0));

    return {
      periodMonth: month,
      section: '194H',
      summary: { partnerCount: statements.length, totalCommission, totalTds, totalNet },
      partners: statements.map((s) => ({
        branchId: s.retailBranchId,
        branchCode: s.retailBranch.code,
        branchName: s.retailBranch.name,
        partnerName: s.retailBranch.partnerName,
        partnerPan: s.partnerPan ?? s.retailBranch.partnerPan,
        grossSales: Number(s.grossSales),
        netProfit: Number(s.netProfit),
        commissionPct: Number(s.commissionPct),
        commissionAmount: Number(s.commissionAmount),
        tdsRatePct: Number(s.tdsRatePct),
        tdsAmount: Number(s.tdsAmount),
        netPayable: Number(s.netPayable),
      })),
      note: 'TDS u/s 194H on channel partner commission. Deposit via TRACES and issue Form 16A. Verify with CA before filing.',
    };
  }

  private async nextStockRequestNo(tenantId: string) {
    const count = await this.prisma.manufactureRetailBranchStockRequest.count({ where: { tenantId } });
    const seq = String(count + 1).padStart(5, '0');
    return `BSR-${seq}`;
  }

  private async nextStockReturnNo(tenantId: string) {
    const count = await this.prisma.manufactureRetailBranchStockReturn.count({ where: { tenantId } });
    const seq = String(count + 1).padStart(5, '0');
    return `BRT-${seq}`;
  }

  private stockReturnTransferNote(returnNo: string, branchName: string) {
    return `Branch stock return ${returnNo} — ${branchName}`;
  }

  private mapStockReturn(
    row: {
      id: string;
      retailBranchId: string;
      returnNo: string;
      status: string;
      lines: unknown;
      notes: string | null;
      stockTransferId: string | null;
      valuationTotal: unknown;
      requestedBy: string | null;
      approvedBy: string | null;
      approvedAt: Date | null;
      rejectedReason: string | null;
      receivedAt: Date | null;
      receivedBy: string | null;
      receiveSnapshot: unknown;
      createdAt: Date;
      updatedAt: Date;
      retailBranch?: { code?: string; name?: string } | null;
    },
    transfer?: { transferNo?: string | null; status?: string | null } | null,
  ) {
    return {
      id: row.id,
      branchId: row.retailBranchId,
      branchCode: row.retailBranch?.code,
      branchName: row.retailBranch?.name,
      returnNo: row.returnNo,
      status: row.status,
      lines: row.lines,
      notes: row.notes,
      stockTransferId: row.stockTransferId,
      stockTransferNo: transfer?.transferNo ?? null,
      stockTransferStatus: transfer?.status ?? null,
      valuationTotal: row.valuationTotal != null ? Number(row.valuationTotal) : null,
      requestedBy: row.requestedBy,
      approvedBy: row.approvedBy,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      rejectedReason: row.rejectedReason,
      receivedAt: row.receivedAt?.toISOString() ?? null,
      receivedBy: row.receivedBy ?? null,
      receiveSnapshot: row.receiveSnapshot ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async assertBranchOutletStockForLines(
    tenantId: string,
    branchWarehouseId: string,
    lines: Array<{ variantId: string; quantity: number; productName?: string }>,
  ) {
    const variantIds = lines.map((l) => l.variantId);
    const balances = await this.prisma.stockBalance.findMany({
      where: {
        tenantId,
        warehouseId: branchWarehouseId,
        tenantProductVariantId: { in: variantIds },
      },
    });
    const onHand = new Map(balances.map((b) => [b.tenantProductVariantId, Number(b.quantityOnHand)]));
    for (const line of lines) {
      const avail = onHand.get(line.variantId) ?? 0;
      if (line.quantity > avail) {
        const label = line.productName?.trim() || line.variantId.slice(0, 8);
        throw new BadRequestException(
          `Insufficient outlet stock for ${label}: on hand ${avail}, return ${line.quantity}`,
        );
      }
    }
  }

  private normalizeVariantLabel(name: string | null | undefined) {
    const trimmed = (name ?? '').trim();
    if (!trimmed || trimmed.toLowerCase() === 'default') return '';
    return trimmed;
  }

  private async listFactoryWarehouses(tenantId: string) {
    return this.prisma.warehouse.findMany({
      where: { tenantId, deletedAt: null, warehouseKind: WarehouseKind.FACTORY },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async resolveDispatchFactoryWarehouseId(tenantId: string, retailBranchId: string) {
    const ctx = await this.loadTransferPlannerContext(tenantId);
    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [retailBranchId]);
    const destLegalEntityId = legalMap.get(retailBranchId)?.legalEntityId ?? null;
    const wh = this.resolveSourceFactory(destLegalEntityId, ctx.factories, ctx.centralFactory);
    return wh?.id ?? ctx.factories[0]?.id ?? null;
  }

  /** FG on-hand per variant summed across all factory godowns (packing may post to plant 2, not oldest WH). */
  private async factoryStockTotalsByVariant(tenantId: string, variantIds: string[]) {
    const uniqueIds = [...new Set(variantIds.filter(Boolean))];
    const totals = new Map<string, number>();
    const byWarehouse = new Map<string, Map<string, number>>();
    if (!uniqueIds.length) return { totals, byWarehouse };

    const factories = await this.listFactoryWarehouses(tenantId);
    const factoryIds = factories.map((f) => f.id);
    if (!factoryIds.length) return { totals, byWarehouse };

    const balances = await this.prisma.stockBalance.findMany({
      where: {
        tenantId,
        warehouseId: { in: factoryIds },
        tenantProductVariantId: { in: uniqueIds },
      },
    });

    for (const b of balances) {
      const qty = Number(b.quantityOnHand);
      if (qty <= 0) continue;
      totals.set(b.tenantProductVariantId, (totals.get(b.tenantProductVariantId) ?? 0) + qty);
      const whMap = byWarehouse.get(b.tenantProductVariantId) ?? new Map<string, number>();
      whMap.set(b.warehouseId, (whMap.get(b.warehouseId) ?? 0) + qty);
      byWarehouse.set(b.tenantProductVariantId, whMap);
    }

    return { totals, byWarehouse };
  }

  private canonicalFactorySkuKey(sku: string | null | undefined): string {
    const aliases = this.factorySkuAliases(sku);
    const canonical =
      aliases.find((a) => !a.includes('-TS-') && !a.includes('-KA-')) ?? aliases[0] ?? sku ?? '';
    return canonical.toLowerCase();
  }

  /**
   * After plant dispatch, outlet ledger may hold plant variant IDs while catalog shows branch clone SKUs — one row per pack.
   */
  private async collapseBranchStockSkuAliases(
    tenantId: string,
    retailBranchId: string,
    items: Array<Record<string, unknown>>,
    threshold: number,
  ): Promise<Array<Record<string, unknown>>> {
    if (items.length < 2) return items;

    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [retailBranchId]);
    const branchEntityId = legalMap.get(retailBranchId)?.legalEntityId ?? null;
    const allowedBrands = branchEntityId
      ? await this.tenantBrandIdsForLegalEntity(tenantId, branchEntityId)
      : [];

    const variantIds = items.map((i) => String(i.variantId));
    const variants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: variantIds }, deletedAt: null },
      select: {
        id: true,
        sku: true,
        tenantProduct: { select: { tenantBrandId: true } },
      },
    });
    const variantMeta = new Map(variants.map((v) => [v.id, v]));

    const groups = new Map<string, Array<Record<string, unknown>>>();
    for (const item of items) {
      const vid = String(item.variantId);
      const meta = variantMeta.get(vid);
      const sku = meta?.sku ?? (typeof item.sku === 'string' ? item.sku : null);
      const key = this.canonicalFactorySkuKey(sku);
      if (!key) {
        const solo = groups.get(vid) ?? [];
        solo.push(item);
        groups.set(vid, solo);
        continue;
      }
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }

    const merged: Array<Record<string, unknown>> = [];
    for (const [, group] of groups) {
      if (group.length === 1) {
        merged.push(group[0]);
        continue;
      }

      const ranked = group.map((item) => {
        const vid = String(item.variantId);
        const meta = variantMeta.get(vid);
        const brandId = meta?.tenantProduct.tenantBrandId;
        const isBranchBrand = Boolean(brandId && allowedBrands.includes(brandId));
        const sku = meta?.sku ?? '';
        const isCloneSku = sku.includes('-TS-') || sku.includes('-KA-');
        const priority = (isBranchBrand ? 100 : 0) + (isCloneSku ? 10 : 0);
        return { item, priority };
      });
      ranked.sort((a, b) => b.priority - a.priority);

      const primary = { ...ranked[0].item };
      let outletSum = 0;
      let factoryQty = 0;
      const lotByDisplayKey = new Map<
        string,
        {
          productionBatchId: string;
          batchNo: string;
          lotNo: string;
          expiryDate: string | null;
          quantityRemaining: number;
        }
      >();
      for (const { item } of ranked) {
        outletSum += Number(item.outletQuantity ?? item.quantity ?? 0);
        factoryQty = Math.max(factoryQty, Number(item.factoryQuantity ?? 0));
        const lots = item.outletLots as
          | Array<{
              productionBatchId?: string;
              batchNo?: string;
              lotNo?: string;
              expiryDate?: string | null;
              quantityRemaining?: number;
            }>
          | undefined;
        for (const lot of lots ?? []) {
          const batchId = lot.productionBatchId?.trim();
          if (!batchId) continue;
          const qty = Number(lot.quantityRemaining ?? 0);
          if (qty <= 0) continue;
          const { batchNo, lotNo } = counterFgBatchLabel(lot.batchNo, batchId, lot.lotNo);
          const displayKey = `${batchNo}\0${lot.expiryDate != null ? String(lot.expiryDate) : ''}`;
          const prev = lotByDisplayKey.get(displayKey);
          if (prev) {
            prev.quantityRemaining += qty;
          } else {
            lotByDisplayKey.set(displayKey, {
              productionBatchId: batchId,
              batchNo,
              lotNo: lotNo ?? '',
              expiryDate: lot.expiryDate != null ? String(lot.expiryDate) : null,
              quantityRemaining: qty,
            });
          }
        }
        const fifo = item.fifoLot as
          | {
              productionBatchId?: string | null;
              batchNo?: string | null;
              lotNo?: string | null;
              expiryDate?: string | null;
            }
          | null
          | undefined;
        const fifoBatchId = fifo?.productionBatchId?.trim();
        if (fifoBatchId) {
          const { batchNo, lotNo } = counterFgBatchLabel(
            fifo?.batchNo,
            fifoBatchId,
            fifo?.lotNo,
          );
          const displayKey = `${batchNo}\0${fifo?.expiryDate != null ? String(fifo.expiryDate) : ''}`;
          if (!lotByDisplayKey.has(displayKey)) {
            lotByDisplayKey.set(displayKey, {
              productionBatchId: fifoBatchId,
              batchNo,
              lotNo: lotNo ?? '',
              expiryDate: fifo?.expiryDate != null ? String(fifo.expiryDate) : null,
              quantityRemaining: Number(item.outletQuantity ?? item.quantity ?? 0),
            });
          }
        }
      }
      const lowStock = outletSum < threshold;
      primary.outletQuantity = outletSum;
      primary.quantity = outletSum;
      primary.factoryQuantity = factoryQty;
      primary.lowStock = lowStock;
      primary.reorderSuggested = lowStock;
      if (lotByDisplayKey.size) {
        primary.outletLots = capOutletLotsToOnHand(
          [...lotByDisplayKey.values()].sort((a, b) => a.lotNo.localeCompare(b.lotNo)),
          outletSum,
        );
      }
      merged.push(primary);
    }

    merged.sort((a, b) => {
      const qa = Number(a.quantity ?? 0);
      const qb = Number(b.quantity ?? 0);
      if ((qa > 0) !== (qb > 0)) return qa > 0 ? -1 : 1;
      const la = Boolean(a.lowStock);
      const lb = Boolean(b.lowStock);
      if (la !== lb) return la ? -1 : 1;
      return String(a.productName ?? '').localeCompare(String(b.productName ?? ''));
    });

    return merged;
  }

  /** Map branch-catalog variant SKUs (e.g. FG-*-TS-*) to plant FG SKUs sharing factory stock. */
  private factorySkuAliases(sku: string | null | undefined): string[] {
    if (!sku?.trim()) return [];
    const s = sku.trim();
    const out = new Set<string>([s]);
    if (s.includes('-TS-')) out.add(s.replace('-TS-', '-'));
    if (s.includes('-KA-')) out.add(s.replace('-KA-', '-'));
    return [...out];
  }

  /**
   * Factory on-hand for branch request / desk lines — uses plant variant when catalog clone has no ledger.
   */
  private async resolveFactoryStockPool(
    tenantId: string,
    branchVariantIds: string[],
  ): Promise<
    Map<
      string,
      {
        available: number;
        sourceVariantId: string;
        factoryWarehouseName?: string;
        factoryWarehouseId?: string;
      }
    >
  > {
    const unique = [...new Set(branchVariantIds.filter(Boolean))];
    const result = new Map<
      string,
      {
        available: number;
        sourceVariantId: string;
        factoryWarehouseName?: string;
        factoryWarehouseId?: string;
      }
    >();
    if (!unique.length) return result;

    const branchVariants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: unique }, deletedAt: null },
      select: { id: true, sku: true },
    });

    const aliasSkus = new Set<string>();
    const aliasesByBranchId = new Map<string, string[]>();
    for (const v of branchVariants) {
      const aliases = this.factorySkuAliases(v.sku);
      aliasesByBranchId.set(v.id, aliases);
      for (const a of aliases) aliasSkus.add(a);
    }

    const poolVariants = aliasSkus.size
      ? await this.prisma.tenantProductVariant.findMany({
          where: { tenantId, sku: { in: [...aliasSkus] }, deletedAt: null },
          select: { id: true, sku: true },
        })
      : [];

    const idsBySku = new Map<string, string[]>();
    for (const pv of poolVariants) {
      if (!pv.sku) continue;
      const list = idsBySku.get(pv.sku) ?? [];
      list.push(pv.id);
      idsBySku.set(pv.sku, list);
    }

    const poolVariantIds = [...new Set(poolVariants.map((p) => p.id))];
    const factories = await this.listFactoryWarehouses(tenantId);
    const factoryNameById = new Map(factories.map((f) => [f.id, f.name]));
    const { totals, byWarehouse } = await this.factoryStockTotalsByVariant(
      tenantId,
      poolVariantIds,
    );

    for (const bv of branchVariants) {
      const aliases = aliasesByBranchId.get(bv.id) ?? [];
      let bestQty = 0;
      let bestSourceId = bv.id;
      let bestWhName: string | undefined;
      let bestWhId: string | undefined;

      for (const sku of aliases) {
        for (const sourceId of idsBySku.get(sku) ?? []) {
          const qty = totals.get(sourceId) ?? 0;
          if (qty <= bestQty) continue;
          bestQty = qty;
          bestSourceId = sourceId;
          const whMap = byWarehouse.get(sourceId);
          if (whMap?.size) {
            let whBestId = '';
            let whQty = 0;
            for (const [whId, q] of whMap) {
              if (q > whQty) {
                whQty = q;
                whBestId = whId;
              }
            }
            bestWhId = whBestId || bestWhId;
            bestWhName = factoryNameById.get(whBestId);
          }
        }
      }

      result.set(bv.id, {
        available: bestQty,
        sourceVariantId: bestSourceId,
        ...(bestWhName ? { factoryWarehouseName: bestWhName } : {}),
        ...(bestWhId ? { factoryWarehouseId: bestWhId } : {}),
      });
    }

    for (const id of unique) {
      if (!result.has(id)) {
        result.set(id, { available: 0, sourceVariantId: id });
      }
    }

    return result;
  }

  private pickFactoryWarehouseForDispatch(
    factoryWarehouses: Array<{ id: string; name: string }>,
    preferredWarehouseId: string | null,
    lines: Array<{ variantId: string; quantity: number }>,
    stockByWarehouse: Map<string, Map<string, number>>,
    overrideMap: Map<string, number>,
    hasDispatchOverrides: boolean,
  ) {
    const scoreWarehouse = (warehouseId: string) => {
      let score = 0;
      for (const line of lines) {
        const requested = overrideMap.has(line.variantId)
          ? overrideMap.get(line.variantId)!
          : hasDispatchOverrides
            ? 0
            : line.quantity;
        if (requested <= 0) continue;
        const avail = stockByWarehouse.get(line.variantId)?.get(warehouseId) ?? 0;
        score += Math.min(requested, avail);
      }
      return score;
    };

    const ordered = [...factoryWarehouses].sort((a, b) => {
      if (preferredWarehouseId) {
        if (a.id === preferredWarehouseId) return -1;
        if (b.id === preferredWarehouseId) return 1;
      }
      return scoreWarehouse(b.id) - scoreWarehouse(a.id);
    });

    const chosen = ordered.find((w) => scoreWarehouse(w.id) > 0) ?? ordered[0] ?? null;
    return chosen;
  }

  private async buildVariantStockContext(tenantId: string, variantIds: string[]) {
    const uniqueIds = [...new Set(variantIds.filter(Boolean))];
    const variantMap = new Map<
      string,
      { variantName: string; tenantProduct: { name: string } | null }
    >();
    const stockMap = new Map<string, number>();
    const stockWarehouseName = new Map<string, string>();
    const suggestedUnitCost = new Map<string, number>();

    if (!uniqueIds.length) {
      return { variantMap, stockMap, stockWarehouseName, suggestedUnitCost };
    }

    const variants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: uniqueIds }, deletedAt: null },
      include: { tenantProduct: { select: { name: true, id: true } } },
    });
    const productIds = [...new Set(variants.map((v) => v.tenantProductId))];
    const profiles = productIds.length
      ? await this.prisma.manufactureProductProfile.findMany({
          where: { tenantId, tenantProductId: { in: productIds } },
          select: { tenantProductId: true, buyPrice: true },
        })
      : [];
    const buyPriceByProduct = new Map(
      profiles.map((p) => [p.tenantProductId, p.buyPrice != null ? Number(p.buyPrice) : 0]),
    );
    for (const v of variants) {
      variantMap.set(v.id, { variantName: v.variantName, tenantProduct: v.tenantProduct });
      const buy = buyPriceByProduct.get(v.tenantProductId) ?? 0;
      if (buy > 0) suggestedUnitCost.set(v.id, buy);
    }

    const pool = await this.resolveFactoryStockPool(tenantId, uniqueIds);
    for (const variantId of uniqueIds) {
      const row = pool.get(variantId);
      if (!row) continue;
      stockMap.set(variantId, row.available);
      if (row.factoryWarehouseName) {
        stockWarehouseName.set(variantId, row.factoryWarehouseName);
      }
    }

    return { variantMap, stockMap, stockWarehouseName, suggestedUnitCost };
  }

  /** Child company depot desk — show depot on-hand + lots, not plant FG pool. */
  private async buildDepotStockContext(
    tenantId: string,
    variantIds: string[],
    depotWarehouseId: string,
  ) {
    const ctx = await this.buildVariantStockContext(tenantId, variantIds);
    const uniqueIds = [...new Set(variantIds.filter(Boolean))];
    if (!uniqueIds.length) return ctx;

    const candidateMap = await this.buildDepotVariantCandidateMap(tenantId, uniqueIds);
    const allDepotVariantIds = [
      ...new Set([...uniqueIds, ...[...candidateMap.values()].flat()]),
    ];
    const depot = await this.prisma.warehouse.findFirst({
      where: { id: depotWarehouseId, tenantId },
      select: { name: true },
    });
    const balances = await this.prisma.stockBalance.findMany({
      where: {
        tenantId,
        warehouseId: depotWarehouseId,
        tenantProductVariantId: { in: allDepotVariantIds },
      },
    });
    const depotStockByVariant = new Map<string, number>();
    for (const b of balances) {
      const qty = Number(b.quantityOnHand);
      if (qty <= 0) continue;
      depotStockByVariant.set(
        b.tenantProductVariantId,
        (depotStockByVariant.get(b.tenantProductVariantId) ?? 0) + qty,
      );
    }
    const labelLines = uniqueIds.map((variantId) => {
      const v = ctx.variantMap.get(variantId);
      return {
        variantId,
        productName: v?.tenantProduct?.name,
        variantName: v?.variantName,
      };
    });
    await this.mergeDepotStockLabelCandidates(
      tenantId,
      candidateMap,
      labelLines,
      depotStockByVariant,
    );
    for (const vid of uniqueIds) {
      const total = this.depotTotalOnHandForCandidates(
        candidateMap.get(vid) ?? [vid],
        depotStockByVariant,
      );
      ctx.stockMap.set(vid, total);
      if (depot?.name) ctx.stockWarehouseName.set(vid, depot.name);
    }
    return ctx;
  }

  private enrichStockRequestLine<
    T extends {
      variantId: string;
      productName?: string;
      variantName?: string;
      quantity?: number;
      requestedQty?: number;
      dispatchQty?: number;
      availableStock?: number;
    },
  >(
    line: T,
    ctx: {
      variantMap: Map<string, { variantName: string; tenantProduct: { name: string } | null }>;
      stockMap: Map<string, number>;
      stockWarehouseName: Map<string, string>;
      suggestedUnitCost: Map<string, number>;
    },
  ) {
    const v = ctx.variantMap.get(line.variantId);
    const productName = line.productName?.trim() || v?.tenantProduct?.name || 'Product';
    const variantName =
      this.normalizeVariantLabel(line.variantName) ||
      this.normalizeVariantLabel(v?.variantName);
    const availableStock = ctx.stockMap.get(line.variantId) ?? 0;
    const factoryWarehouseName = ctx.stockWarehouseName.get(line.variantId) ?? null;
    const suggested = ctx.suggestedUnitCost.get(line.variantId);
    return {
      ...line,
      productName,
      variantName,
      availableStock,
      ...(factoryWarehouseName ? { factoryWarehouseName } : {}),
      ...(suggested != null && suggested > 0 ? { suggestedUnitCost: suggested } : {}),
    };
  }

  private mergeTransferQtyIntoDispatchLines<
    T extends {
      variantId: string;
      productName?: string;
      quantity?: number;
      dispatchQty?: number;
      requestedQty?: number;
      depotDispatchQty?: number;
      factoryDispatchQty?: number;
    },
  >(
    dispatchLines: T[] | null | undefined,
    transferLines: Array<{ tenantProductVariantId: string; quantity: unknown }> | undefined,
    candidateMap: Map<string, string[]> | null,
  ): T[] | null {
    if (!transferLines?.length) {
      return dispatchLines?.length ? dispatchLines : null;
    }
    const base = dispatchLines?.length ? [...dispatchLines] : [];
    const qtyByBranchVariant = new Map<string, number>();

    for (const tl of transferLines) {
      const transferVariantId = tl.tenantProductVariantId;
      const q = Number(tl.quantity);
      if (!transferVariantId || q <= 0) continue;

      let matchedBranchId: string | null = null;
      for (const dl of base) {
        if (dl.variantId === transferVariantId) {
          matchedBranchId = dl.variantId;
          break;
        }
        const candidates = candidateMap?.get(dl.variantId);
        if (candidates?.includes(transferVariantId)) {
          matchedBranchId = dl.variantId;
          break;
        }
      }
      if (!matchedBranchId) matchedBranchId = transferVariantId;
      qtyByBranchVariant.set(
        matchedBranchId,
        (qtyByBranchVariant.get(matchedBranchId) ?? 0) + q,
      );
    }

    if (!base.length) {
      return [...qtyByBranchVariant.entries()].map(([variantId, quantity]) => ({
        variantId,
        quantity,
        dispatchQty: quantity,
      })) as T[];
    }

    return base.map((dl) => {
      const transferQty = qtyByBranchVariant.get(dl.variantId);
      if (transferQty != null && transferQty > 0) {
        return {
          ...dl,
          dispatchQty: transferQty,
          quantity: transferQty,
        };
      }
      return dl;
    });
  }

  private mapStockRequest(
    row: {
      id: string;
      retailBranchId: string;
      requestNo: string;
      status: ManufactureRetailStockRequestStatus;
      lines: unknown;
      notes: string | null;
      stockTransferId: string | null;
      dispatchLines?: unknown;
      receiveReceipt?: unknown;
      requestedBy: string | null;
      approvedBy: string | null;
      approvedAt: Date | null;
      receivedAt?: Date | null;
      receivedBy?: string | null;
      rejectedReason: string | null;
      createdAt: Date;
      updatedAt: Date;
      retailBranch?: { code: string; name: string };
    },
    transfer?: {
      id: string;
      transferNo: string;
      status: string;
      lines: Array<{ tenantProductVariantId: string; quantity: unknown }>;
    } | null,
    candidateMap?: Map<string, string[]> | null,
    allTransferLines?: Array<{ tenantProductVariantId: string; quantity: unknown }>,
  ) {
    const rawDispatch =
      (row.dispatchLines as Array<{
        variantId: string;
        productName?: string;
        quantity?: number;
        dispatchQty?: number;
        requestedQty?: number;
        depotDispatchQty?: number;
        factoryDispatchQty?: number;
      }> | null) ?? null;
    const transferLinesForQty =
      allTransferLines?.length ? allTransferLines : transfer?.lines;
    const dispatchLines =
      this.mergeTransferQtyIntoDispatchLines(
        rawDispatch,
        transferLinesForQty,
        candidateMap ?? null,
      ) ??
      transfer?.lines.map((l) => ({
        variantId: l.tenantProductVariantId,
        quantity: Number(l.quantity),
        dispatchQty: Number(l.quantity),
      })) ??
      null;

    const qtySummary = this.stockRequestQtySummary(row);

    return {
      id: row.id,
      branchId: row.retailBranchId,
      branchCode: row.retailBranch?.code,
      branchName: row.retailBranch?.name,
      requestNo: row.requestNo,
      status: row.status,
      lines: row.lines,
      dispatchLines,
      qtySummary,
      notes: row.notes,
      stockTransferId: row.stockTransferId,
      stockTransferNo: transfer?.transferNo ?? null,
      stockTransferStatus: transfer?.status ?? null,
      receiveReceipt: row.receiveReceipt ?? null,
      requestedBy: row.requestedBy,
      approvedBy: row.approvedBy,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      receivedAt: row.receivedAt?.toISOString() ?? null,
      receivedBy: row.receivedBy ?? null,
      rejectedReason: row.rejectedReason,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Child/outlet catalog variant → plant factory on-hand (pcs), incl. SKU alias clones. */
  async factoryOnHandForCatalogVariants(tenantId: string, variantIds: string[]) {
    const unique = [...new Set(variantIds.filter(Boolean))];
    if (!unique.length) {
      return { hints: {} as Record<string, number>, batches: {} as Record<string, unknown[]> };
    }

    const depotMap = await this.buildDepotVariantCandidateMap(tenantId, unique);
    const labelMap = await buildVariantCandidateMap(this.prisma, tenantId, unique);
    const mergedCandidates = new Map<string, string[]>();
    for (const vid of unique) {
      const set = new Set<string>([vid]);
      for (const c of depotMap.get(vid) ?? []) set.add(c);
      for (const c of labelMap.get(vid) ?? []) set.add(c);
      mergedCandidates.set(vid, [...set]);
    }

    const allIds = [...new Set([...unique, ...[...mergedCandidates.values()].flat()])];
    let { totals } = await this.factoryStockTotalsByVariant(tenantId, allIds);
    const hints: Record<string, number> = {};
    for (const vid of unique) {
      const cands = mergedCandidates.get(vid) ?? [vid];
      let sum = 0;
      for (const c of cands) sum += totals.get(c) ?? 0;
      hints[vid] = round2(sum);
    }

    const zeroIds = unique.filter((vid) => (hints[vid] ?? 0) <= 0);
    if (zeroIds.length) {
      const metaRows = await this.prisma.tenantProductVariant.findMany({
        where: { tenantId, id: { in: zeroIds }, deletedAt: null },
        select: { id: true, sku: true },
      });
      const keys = new Set(
        metaRows.map((m) => this.canonicalFactorySkuKey(m.sku)).filter(Boolean),
      );
      if (keys.size) {
        const allVariants = await this.prisma.tenantProductVariant.findMany({
          where: { tenantId, deletedAt: null, sku: { not: null } },
          select: { id: true, sku: true },
          take: 2500,
        });
        const idsByKey = new Map<string, string[]>();
        for (const v of allVariants) {
          const k = this.canonicalFactorySkuKey(v.sku);
          if (!k || !keys.has(k)) continue;
          const list = idsByKey.get(k) ?? [];
          list.push(v.id);
          idsByKey.set(k, list);
        }
        const extraIds = [...new Set([...idsByKey.values()].flat())];
        if (extraIds.length) {
          const extra = await this.factoryStockTotalsByVariant(tenantId, extraIds);
          for (const m of metaRows) {
            const k = this.canonicalFactorySkuKey(m.sku);
            const ids = k ? idsByKey.get(k) ?? [] : [];
            let sum = 0;
            for (const id of ids) sum += extra.totals.get(id) ?? 0;
            if (sum > 0) hints[m.id] = round2(sum);
          }
          totals = new Map([...totals, ...extra.totals]);
        }
      }
    }

    const batches: Record<
      string,
      Array<{
        productionBatchId: string;
        batchNo: string;
        lotNo: string | null;
        expiryDate: string | null;
        quantityRemaining: number;
      }>
    > = {};
    const factories = await this.listFactoryWarehouses(tenantId);
    const factoryWh = factories[0];
    if (factoryWh) {
      for (const vid of unique) {
        const cands = mergedCandidates.get(vid) ?? [vid];
        const fifo = await expandFifoLookupVariantIds(this.prisma, tenantId, cands);
        const lotMap = await listOutletFifoLots(
          this.prisma,
          tenantId,
          factoryWh.id,
          fifo.queryIds,
        );
        let rows: Array<{
          productionBatchId: string;
          batchNo: string;
          lotNo: string | null;
          expiryDate: string | null;
          quantityRemaining: number;
        }> = [];
        for (const qid of fifo.idsForRequested(vid)) {
          rows.push(...(lotMap.get(qid) ?? []));
        }
        const merged = mergeOutletLotsByBatchId(rows);
        const onHand = hints[vid] ?? 0;
        batches[vid] = capOutletLotsToOnHand(merged, onHand).map((l) => ({
          productionBatchId: l.productionBatchId,
          batchNo: l.batchNo,
          lotNo: l.lotNo,
          expiryDate: l.expiryDate,
          quantityRemaining: l.quantityRemaining,
        }));
      }
    }

    return { hints, batches };
  }

  async listStockRequests(
    tenantId: string,
    branchId?: string,
    status?: string,
    legalEntityId?: string,
  ) {
    if (branchId) await this.branches.getRetailBranch(tenantId, branchId);

    let retailBranchScope: string[] | undefined;
    if (!branchId && legalEntityId?.trim()) {
      retailBranchScope = await this.retailBranchIdsForLegalEntity(tenantId, legalEntityId.trim());
      if (!retailBranchScope.length) {
        return { requests: [] };
      }
    } else if (!branchId && !legalEntityId?.trim()) {
      const primary = await this.prisma.legalEntity.findFirst({
        where: { tenantId, status: EntityStatus.ACTIVE, isPrimary: true },
        select: { id: true },
      });
      if (primary) {
        retailBranchScope = await this.retailBranchIdsForLegalEntity(tenantId, primary.id);
        if (!retailBranchScope.length) {
          return { requests: [] };
        }
      }
    }

    await this.interCompany.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, {
      retailBranchId: branchId,
      retailBranchIds: retailBranchScope,
    });
    await this.fulfillIcPoApprovedBranchRequestsFromDepot(
      tenantId,
      {
        retailBranchId: branchId,
        retailBranchIds: retailBranchScope,
      },
      undefined,
    );

    const rows = await this.prisma.manufactureRetailBranchStockRequest.findMany({
      where: {
        tenantId,
        ...(branchId ? { retailBranchId: branchId } : {}),
        ...(retailBranchScope ? { retailBranchId: { in: retailBranchScope } } : {}),
        ...(status ? { status: status as ManufactureRetailStockRequestStatus } : {}),
      },
      include: { retailBranch: { select: { code: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const transferIds = rows.map((r) => r.stockTransferId).filter(Boolean) as string[];
    const transfers = transferIds.length
      ? await this.prisma.manufactureStockTransfer.findMany({
          where: { tenantId, id: { in: transferIds } },
          include: { lines: true },
        })
      : [];
    const transferMap = new Map(transfers.map((t) => [t.id, t]));
    const requestNos = rows.map((r) => r.requestNo);
    const transferLinesByRequestNo = await this.loadBranchStockRequestTransferLines(
      tenantId,
      requestNos,
    );
    const candidateVariantIds: string[] = [];
    for (const r of rows) {
      const disp =
        (r.dispatchLines as Array<{ variantId: string }> | null) ??
        (r.lines as Array<{ variantId: string }> | null) ??
        [];
      for (const l of disp) {
        if (l.variantId) candidateVariantIds.push(l.variantId);
      }
    }
    const transferCandidateMap = candidateVariantIds.length
      ? await this.buildDepotVariantCandidateMap(tenantId, candidateVariantIds)
      : null;
    const mapped = rows.map((r) =>
      this.mapStockRequest(
        r,
        r.stockTransferId ? transferMap.get(r.stockTransferId) ?? null : null,
        transferCandidateMap,
        transferLinesByRequestNo.get(r.requestNo),
      ),
    );

    const requestIds = rows.map((r) => r.id);
    const icPos = requestIds.length
      ? await this.prisma.manufacturePurchaseOrder.findMany({
          where: {
            tenantId,
            sourceStockRequestId: { in: requestIds },
            poCategory: ManufacturePoCategory.INTER_COMPANY,
          },
          select: {
            id: true,
            poNo: true,
            status: true,
            sourceStockRequestId: true,
            warehouseId: true,
          },
        })
      : [];
    const icPoByRequestId = new Map(
      icPos
        .filter((p) => p.sourceStockRequestId)
        .map((p) => [p.sourceStockRequestId!, p]),
    );
    const icPlantMeta = icPos.length
      ? await this.interCompany.attachLinkedTransferMeta(
          tenantId,
          icPos.map((p) => ({ poNo: p.poNo, warehouseId: p.warehouseId, lines: [] })),
        )
      : new Map<string, { id: string; transferNo: string; status: string }>();

    const variantIds: string[] = [];
    for (const r of mapped) {
      const reqLines = (r.lines as Array<{ variantId: string }>) ?? [];
      for (const l of reqLines) {
        if (l.variantId) variantIds.push(l.variantId);
      }
      const disp = (r.dispatchLines as Array<{ variantId: string }> | null) ?? [];
      for (const l of disp) {
        if (l.variantId) variantIds.push(l.variantId);
      }
    }
    let depotWarehouseId: string | null = null;
    if (legalEntityId?.trim()) {
      const le = await this.prisma.legalEntity.findFirst({
        where: { tenantId, id: legalEntityId.trim() },
        select: { isPrimary: true },
      });
      if (le && !le.isPrimary) {
        depotWarehouseId = await this.branches.resolveDepotWarehouseId(tenantId, legalEntityId.trim());
      }
    }

    if (depotWarehouseId && status === 'PENDING') {
      try {
        await this.warehouse.backfillMissingIcPlantDeliveryTransfers(tenantId, depotWarehouseId);
      } catch {
        /* best-effort — listing must not fail */
      }
    }

    const ctx = depotWarehouseId
      ? await this.buildDepotStockContext(tenantId, variantIds, depotWarehouseId)
      : await this.buildVariantStockContext(tenantId, variantIds);

    const withEnriched = mapped.map((r) => ({
      ...r,
      lines: ((r.lines as Array<{ variantId: string }>) ?? []).map((l) =>
        this.enrichStockRequestLine(l, ctx),
      ),
      dispatchLines: r.dispatchLines
        ? ((r.dispatchLines as Array<{ variantId: string }>) ?? []).map((l) =>
            this.enrichStockRequestLine(l, ctx),
          )
        : null,
    }));

    const requests =
      status === 'PENDING'
        ? await this.attachFactoryLotsToStockRequests(tenantId, withEnriched, depotWarehouseId)
        : withEnriched;

    const branchXferByRequestNo = new Map<
      string,
      { transferNo: string; status: string } | null
    >();
    for (const row of rows) {
      const existing = await this.findTransfersForBranchStockRequest(tenantId, row.requestNo);
      const hit = existing.find((t) =>
        ['DISPATCHED', 'IN_TRANSIT', 'RECEIVED'].includes(t.status),
      );
      branchXferByRequestNo.set(
        row.requestNo,
        hit ? { transferNo: hit.transferNo ?? '', status: hit.status } : null,
      );
    }

    return {
      requests: requests.map((r) => {
        const id = (r as { id: string }).id;
        const ic = icPoByRequestId.get(id);
        const plant = ic ? icPlantMeta.get(ic.poNo) : null;
        const branchXfer = branchXferByRequestNo.get((r as { requestNo: string }).requestNo);
        const stockTransferStatus =
          branchXfer?.status ?? (r as { stockTransferStatus?: string | null }).stockTransferStatus ?? null;
        const stockTransferNo =
          branchXfer?.transferNo ??
          (r as { stockTransferNo?: string | null }).stockTransferNo ??
          null;
        return {
          ...r,
          stockTransferStatus,
          stockTransferNo,
          icPlantTransferStatus: plant?.status ?? null,
          icPlantTransferNo: plant?.transferNo ?? null,
          linkedInterCompanyPo: ic
            ? { id: ic.id, poNo: ic.poNo, status: ic.status }
            : null,
        };
      }),
    };
  }

  private async attachFactoryLotsToStockRequests<
    T extends { lines: Array<{ variantId: string } & Record<string, unknown>> },
  >(tenantId: string, requests: T[], depotWarehouseId?: string | null): Promise<T[]> {
    const variantIds: string[] = [];
    for (const r of requests) {
      for (const l of r.lines) {
        if (l.variantId) variantIds.push(l.variantId);
      }
    }
    if (!variantIds.length) return requests;

    const pool = await this.resolveFactoryStockPool(tenantId, variantIds);

    if (depotWarehouseId) {
      const uniqueLineVariants = [...new Set(variantIds)];
      const expanded = await expandFifoLookupVariantIds(
        this.prisma,
        tenantId,
        uniqueLineVariants,
      );
      const lotMap = await listOutletFifoLots(
        this.prisma,
        tenantId,
        depotWarehouseId,
        expanded.queryIds,
      );
      return requests.map((r) => ({
        ...r,
        lines: r.lines.map((line) => {
          const row = pool.get(line.variantId);
          const sourceId = row?.sourceVariantId ?? line.variantId;
          const relatedIds = expanded.idsForRequested(line.variantId);
          const factoryLots = mergeOutletLotsByBatchId(
            relatedIds.flatMap((id) => lotMap.get(id) ?? []),
          );
          return {
            ...line,
            sourceVariantId: sourceId,
            factoryWarehouseId: depotWarehouseId,
            factoryLots,
          };
        }),
      }));
    }
    const byWarehouse = new Map<string, Set<string>>();
    for (const vid of variantIds) {
      const row = pool.get(vid);
      if (!row?.factoryWarehouseId) continue;
      const set = byWarehouse.get(row.factoryWarehouseId) ?? new Set<string>();
      set.add(row.sourceVariantId);
      byWarehouse.set(row.factoryWarehouseId, set);
    }

    const lotsCache = new Map<string, Awaited<ReturnType<typeof listOutletFifoLots>>>();
    for (const [whId, sourceIds] of byWarehouse) {
      const lotMap = await listOutletFifoLots(this.prisma, tenantId, whId, [...sourceIds]);
      lotsCache.set(whId, lotMap);
    }

    return requests.map((r) => ({
      ...r,
      lines: r.lines.map((line) => {
        const row = pool.get(line.variantId);
        if (!row?.factoryWarehouseId) return line;
        const lotMap = lotsCache.get(row.factoryWarehouseId);
        const factoryLots = lotMap?.get(row.sourceVariantId) ?? [];
        return {
          ...line,
          sourceVariantId: row.sourceVariantId,
          factoryWarehouseId: row.factoryWarehouseId,
          factoryLots,
        };
      }),
    }));
  }

  async createStockRequest(
    tenantId: string,
    branchId: string,
    dto: {
      lines: Array<{ variantId: string; productName: string; variantName?: string; quantity: number }>;
      notes?: string;
    },
    userId?: string,
    permissions?: string[],
  ) {
    const { branch } = await this.branches.getRetailBranch(tenantId, branchId);
    const isStaff = await this.branches.isUserBranchStaff(tenantId, branchId, userId);
    if (!canRequestBranchStock(permissions, isStaff)) {
      throw new BadRequestException('Only active branch team members can request stock');
    }
    if (!dto.lines?.length) throw new BadRequestException('Add at least one product line');

    const mergedLines: Array<{
      variantId: string;
      productName: string;
      variantName?: string;
      quantity: number;
    }> = [];
    const byVariant = new Map<
      string,
      { variantId: string; productName: string; variantName?: string; quantity: number }
    >();
    for (const line of dto.lines) {
      const variantId = line.variantId?.trim();
      if (!variantId) continue;
      const qty = Math.max(Number(line.quantity) || 0, 0);
      if (qty <= 0) continue;
      const variantName = this.normalizeVariantLabel(line.variantName);
      const prev = byVariant.get(variantId);
      if (prev) {
        prev.quantity += qty;
      } else {
        byVariant.set(variantId, {
          variantId,
          productName: line.productName?.trim() || 'Product',
          ...(variantName ? { variantName } : {}),
          quantity: qty,
        });
      }
    }
    mergedLines.push(...byVariant.values());
    if (!mergedLines.length) throw new BadRequestException('Add at least one product line');

    await this.assertStockRequestLinesMatchBranchBrands(tenantId, branchId, mergedLines);

    const lineFingerprint = this.stockRequestLinesFingerprint(mergedLines);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    type StockReqClient = Pick<PrismaService, 'manufactureRetailBranchStockRequest'>;
    const findDuplicate = async (client: StockReqClient) => {
      const recentSame = await client.manufactureRetailBranchStockRequest.findMany({
        where: {
          tenantId,
          retailBranchId: branchId,
          status: { in: ['PENDING', 'APPROVED'] },
          createdAt: { gte: since },
        },
        include: { retailBranch: { select: { code: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 15,
      });
      for (const row of recentSame) {
        const rows =
          (row.lines as Array<{ variantId: string; quantity: number }> | null) ?? [];
        if (this.stockRequestLinesFingerprint(rows) !== lineFingerprint) continue;
        return row;
      }
      return null;
    };

    const dupBefore = await findDuplicate(this.prisma);
    if (dupBefore) {
      return {
        request: this.mapStockRequest(dupBefore),
        branchName: branch.name,
        duplicate: true as const,
        message: `Same request already exists as ${dupBefore.requestNo} — not created again`,
      };
    }

    const requestNo = await this.nextStockRequestNo(tenantId);
    const result = await this.prisma.$transaction(async (tx) => {
      const dupInTx = await findDuplicate(tx);
      if (dupInTx) return { kind: 'duplicate' as const, row: dupInTx };

      const row = await tx.manufactureRetailBranchStockRequest.create({
        data: {
          tenantId,
          retailBranchId: branchId,
          requestNo,
          status: 'PENDING',
          lines: mergedLines,
          notes: dto.notes?.trim() || null,
          requestedBy: userId,
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return { kind: 'created' as const, row };
    });

    if (result.kind === 'duplicate') {
      return {
        request: this.mapStockRequest(result.row),
        branchName: branch.name,
        duplicate: true as const,
        message: `Same request already exists as ${result.row.requestNo} — not created again`,
      };
    }

    void this.notifyStockRequestCreated(tenantId, result.row, branch.name).catch(() => undefined);

    return {
      request: this.mapStockRequest(result.row),
      branchName: branch.name,
    };
  }

  private stockRequestLinesFingerprint(
    lines: Array<{ variantId: string; quantity: number }>,
  ): string {
    const byVariant = new Map<string, number>();
    for (const l of lines) {
      const variantId = l.variantId?.trim();
      if (!variantId) continue;
      const quantity = Math.max(Number(l.quantity) || 0, 0);
      if (quantity <= 0) continue;
      byVariant.set(variantId, (byVariant.get(variantId) ?? 0) + quantity);
    }
    return [...byVariant.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, q]) => `${id}:${Math.round(q * 1000) / 1000}`)
      .join('|');
  }

  private async notifyStockRequestCreated(
    tenantId: string,
    request: {
      requestNo: string;
      lines: unknown;
    },
    branchName: string,
  ) {
    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
      select: { businessName: true, phone: true },
    });
    const phone = settings?.phone?.trim();
    if (!phone) return;

    const lines = Array.isArray(request.lines) ? request.lines : [];
    const unitTotal = lines.reduce(
      (sum, line) => sum + Math.max(Number((line as { quantity?: number }).quantity) || 0, 0),
      0,
    );
    const skuPreview = lines
      .slice(0, 4)
      .map((line) => {
        const row = line as { productName?: string; variantName?: string; quantity?: number };
        const label = row.variantName
          ? `${row.productName ?? 'Product'} (${row.variantName})`
          : row.productName ?? 'Product';
        return `• ${label} × ${row.quantity ?? 0}`;
      })
      .join('\n');
    const more = lines.length > 4 ? `\n+${lines.length - 4} more SKU(s)` : '';

    const message = [
      `${settings?.businessName ?? 'Manufacturing'} — branch stock request`,
      `${branchName} submitted ${request.requestNo}`,
      `${lines.length} SKU(s) · ${unitTotal} unit(s)`,
      skuPreview + more,
      'Open HQ → Retail branches → Stock requests to approve.',
    ]
      .filter(Boolean)
      .join('\n');

    const creds = this.whatsapp.globalCreds();
    if (creds) {
      try {
        await this.whatsapp.sendTextMessage({ creds, to: phone, text: message });
        return;
      } catch {
        // best-effort only
      }
    }
  }

  private stockRequestTransferNote(requestNo: string, branchName: string) {
    return `Branch stock request ${requestNo} — ${branchName}`;
  }

  private stockRequestLineQtyToDispatchFromDepot(line: {
    dispatchQty?: number;
    depotDispatchQty?: number;
    factoryDispatchQty?: number;
    quantity?: number;
    requestedQty?: number;
  }): number {
    const requested = Math.max(Number(line.requestedQty ?? line.quantity ?? 0), 0);
    const shippedFromDepot = Math.max(Number(line.depotDispatchQty ?? 0), 0);
    /** Factory leg = IC-PO / plant path — not qty to pull again from depot on auto-fulfill. */
    return Math.max(requested - shippedFromDepot, 0);
  }

  private stockRequestQtySummary(row: {
    lines: unknown;
    dispatchLines?: unknown;
    receiveReceipt?: unknown;
  }) {
    const requestLines =
      (row.lines as Array<{ variantId: string; quantity?: number }> | null) ?? [];
    const dispatchLines =
      (row.dispatchLines as Array<{
        variantId: string;
        requestedQty?: number;
        quantity?: number;
        depotDispatchQty?: number;
        factoryDispatchQty?: number;
      }> | null) ?? [];
    const receipt = row.receiveReceipt as {
      lines?: Array<{ variantId?: string; goodQty?: number; receivedQty?: number; damageQty?: number }>;
    } | null;

    const requestedTotal = round2(
      requestLines.reduce((s, l) => s + Math.max(Number(l.quantity ?? 0), 0), 0),
    );
    const shippedToBranchTotal = round2(
      dispatchLines.reduce((s, l) => s + Math.max(Number(l.depotDispatchQty ?? 0), 0), 0),
    );
    const receivedByVariant = new Map<string, number>();
    for (const l of receipt?.lines ?? []) {
      const vid = l.variantId;
      if (!vid) continue;
      const good =
        l.goodQty != null
          ? Number(l.goodQty)
          : Math.max(
              0,
              Number(l.receivedQty ?? 0) - Math.max(Number(l.damageQty ?? 0), 0),
            );
      receivedByVariant.set(vid, round2((receivedByVariant.get(vid) ?? 0) + good));
    }
    let receivedGoodTotal = 0;
    for (const rl of requestLines) {
      receivedGoodTotal += receivedByVariant.get(rl.variantId) ?? 0;
    }
    receivedGoodTotal = round2(receivedGoodTotal);
    const pendingToBranch = round2(Math.max(0, requestedTotal - receivedGoodTotal));
    const factoryPendingTotal = round2(
      dispatchLines.reduce((s, l) => s + Math.max(Number(l.factoryDispatchQty ?? 0), 0), 0),
    );

    return {
      requestedTotal,
      shippedToBranchTotal,
      receivedGoodTotal,
      pendingToBranch,
      factoryPendingTotal,
      isPartiallyReceived: pendingToBranch > 0.01 && receivedGoodTotal > 0,
    };
  }

  private normalizeProductPackLabel(name: string | null | undefined): string {
    return (name ?? '')
      .trim()
      .toLowerCase()
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[^a-z0-9\s]/g, '');
  }

  /** Branch outlet SKU → all tenant variant IDs that may hold depot stock (plant bill vs clone). */
  private async buildDepotVariantCandidateMap(
    tenantId: string,
    branchVariantIds: string[],
  ): Promise<Map<string, string[]>> {
    const unique = [...new Set(branchVariantIds.filter(Boolean))];
    const result = new Map<string, string[]>();
    if (!unique.length) return result;

    const factoryPool = await this.resolveFactoryStockPool(tenantId, unique);
    const branchVariants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: unique }, deletedAt: null },
      select: {
        id: true,
        sku: true,
        variantName: true,
        tenantProduct: { select: { name: true } },
      },
    });

    const aliasSkus = new Set<string>();
    const aliasesByBranchId = new Map<string, string[]>();
    for (const v of branchVariants) {
      const aliases = this.factorySkuAliases(v.sku);
      aliasesByBranchId.set(v.id, aliases);
      for (const a of aliases) aliasSkus.add(a);
    }

    const poolVariants = aliasSkus.size
      ? await this.prisma.tenantProductVariant.findMany({
          where: { tenantId, sku: { in: [...aliasSkus] }, deletedAt: null },
          select: { id: true, sku: true },
        })
      : [];
    const idsBySku = new Map<string, string[]>();
    for (const pv of poolVariants) {
      if (!pv.sku) continue;
      const list = idsBySku.get(pv.sku) ?? [];
      list.push(pv.id);
      idsBySku.set(pv.sku, list);
    }

    for (const id of unique) {
      const ordered = new Set<string>([id]);
      const pool = factoryPool.get(id);
      if (pool?.sourceVariantId) ordered.add(pool.sourceVariantId);
      for (const sku of aliasesByBranchId.get(id) ?? []) {
        for (const cid of idsBySku.get(sku) ?? []) ordered.add(cid);
      }
      for (const cid of result.get(id) ?? []) ordered.add(cid);
      result.set(id, [...ordered]);
    }

    return result;
  }

  /** Match plant inward variant IDs to outlet request lines when SKUs differ (same pack label). */
  private async mergeDepotStockLabelCandidates(
    tenantId: string,
    candidateMap: Map<string, string[]>,
    dispatchLines: Array<{ variantId: string; productName?: string }>,
    depotStockByVariant: Map<string, number>,
  ) {
    const depotIds = [...depotStockByVariant.keys()].filter((id) => (depotStockByVariant.get(id) ?? 0) > 0);
    if (!depotIds.length) return;

    const depotMeta = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: depotIds }, deletedAt: null },
      select: {
        id: true,
        variantName: true,
        tenantProduct: { select: { name: true } },
      },
    });
    const depotByLabel = new Map<string, string[]>();
    for (const row of depotMeta) {
      const label = this.normalizeProductPackLabel(
        [row.tenantProduct.name, row.variantName].filter(Boolean).join(' '),
      );
      if (!label) continue;
      const list = depotByLabel.get(label) ?? [];
      list.push(row.id);
      depotByLabel.set(label, list);
    }

    for (const line of dispatchLines) {
      const label = this.normalizeProductPackLabel(
        [line.productName, (line as { variantName?: string }).variantName]
          .filter((s) => s?.trim())
          .join(' '),
      );
      if (!label) continue;
      const depotIdsForLabel = depotByLabel.get(label);
      if (!depotIdsForLabel?.length) continue;
      const list = new Set(candidateMap.get(line.variantId) ?? [line.variantId]);
      for (const id of depotIdsForLabel) list.add(id);
      candidateMap.set(line.variantId, [...list]);
    }
  }

  /** Sum on-hand across outlet + depot FG clone variant ids (same pack, split ledger rows). */
  private depotTotalOnHandForCandidates(
    candidateIds: string[],
    depotStockByVariant: Map<string, number>,
  ): number {
    const seen = new Set<string>();
    let total = 0;
    for (const id of candidateIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      total += Math.max(depotStockByVariant.get(id) ?? 0, 0);
    }
    return total;
  }

  private allocateDepotQtyFromCandidates(
    candidateIds: string[],
    depotStockByVariant: Map<string, number>,
    needQty: number,
  ): Array<{ variantId: string; quantity: number }> {
    const qty = Math.max(0, needQty);
    if (qty <= 0) return [];
    const ranked = [...new Set(candidateIds)]
      .map((id) => ({ id, onHand: Math.max(depotStockByVariant.get(id) ?? 0, 0) }))
      .filter((r) => r.onHand > 0)
      .sort((a, b) => b.onHand - a.onHand);
    const out: Array<{ variantId: string; quantity: number }> = [];
    let left = qty;
    for (const row of ranked) {
      if (left <= 0) break;
      const take = Math.min(left, row.onHand);
      if (take <= 0) continue;
      out.push({ variantId: row.id, quantity: take });
      depotStockByVariant.set(row.id, row.onHand - take);
      left -= take;
    }
    return out;
  }

  /** After IC plant delivery is in depot stock, auto dispatch depot → outlet for linked BSR. */
  async tryFulfillApprovedStockRequestFromDepot(
    tenantId: string,
    requestId: string,
    userId?: string,
  ) {
    const req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: {
        id: requestId,
        tenantId,
        status: { in: ['APPROVED', 'DISPATCHED'] },
      },
      include: { retailBranch: { select: { id: true, name: true, code: true } } },
    });
    if (!req) return { fulfilled: false as const, reason: 'not_approved' };

    type DispatchRow = {
      variantId: string;
      productName?: string;
      dispatchQty?: number;
      depotDispatchQty?: number;
      factoryDispatchQty?: number;
      quantity?: number;
      requestedQty?: number;
    };
    const dispatchLinesEarly =
      (req.dispatchLines as DispatchRow[] | null) ??
      (req.lines as DispatchRow[] | null) ??
      [];
    const needsMoreDepotShip = dispatchLinesEarly.some(
      (l) => this.stockRequestLineQtyToDispatchFromDepot(l) > 0,
    );

    const existing = await this.findTransfersForBranchStockRequest(tenantId, req.requestNo);
    const active = existing.find((t) =>
      ['DISPATCHED', 'IN_TRANSIT', 'RECEIVED'].includes(t.status),
    );
    if (active && !needsMoreDepotShip) {
      await this.prisma.manufactureRetailBranchStockRequest.updateMany({
        where: { id: req.id, tenantId, status: { in: ['APPROVED', 'DISPATCHED'] } },
        data: { status: 'DISPATCHED', stockTransferId: active.id },
      });
      return { fulfilled: true as const, transferNo: active.transferNo };
    }
    if (active && needsMoreDepotShip && active.status !== 'RECEIVED') {
      return { fulfilled: false as const, reason: 'transfer_in_progress' };
    }

    const branchLegal = await this.loadRetailBranchLegalMap(tenantId, [req.retailBranchId]);
    const destLegalEntityId = branchLegal.get(req.retailBranchId)?.legalEntityId ?? null;
    const destLegalEntity = destLegalEntityId
      ? await this.prisma.legalEntity.findFirst({
          where: { id: destLegalEntityId, tenantId },
          select: { isPrimary: true },
        })
      : null;
    if (!destLegalEntity || destLegalEntity.isPrimary) {
      return { fulfilled: false as const, reason: 'not_child_outlet' };
    }

    const companyDepotId = await this.branches.resolveDepotWarehouseId(tenantId, destLegalEntityId!);
    if (!companyDepotId) return { fulfilled: false as const, reason: 'no_depot' };

    const destWarehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      req.retailBranchId,
      userId,
    );

    const dispatchLines = dispatchLinesEarly;
    const branchVariantIds = [
      ...new Set(dispatchLines.map((l) => l.variantId).filter(Boolean)),
    ];
    const candidateMap = await this.buildDepotVariantCandidateMap(tenantId, branchVariantIds);
    const depotBalances = await this.prisma.stockBalance.findMany({
      where: {
        tenantId,
        warehouseId: companyDepotId,
        quantityOnHand: { gt: 0 },
      },
    });
    const depotStockByVariant = new Map<string, number>();
    for (const b of depotBalances) {
      const qty = Number(b.quantityOnHand);
      if (qty <= 0) continue;
      depotStockByVariant.set(
        b.tenantProductVariantId,
        (depotStockByVariant.get(b.tenantProductVariantId) ?? 0) + qty,
      );
    }

    await this.mergeDepotStockLabelCandidates(
      tenantId,
      candidateMap,
      dispatchLines,
      depotStockByVariant,
    );

    const depotLines: Array<{ variantId: string; quantity: number }> = [];
    const shippedByBranchVariant = new Map<string, number>();
    for (const line of dispatchLines) {
      const qty = this.stockRequestLineQtyToDispatchFromDepot(line);
      if (qty <= 0) continue;
      const candidates = candidateMap.get(line.variantId) ?? [line.variantId];
      const slices = this.allocateDepotQtyFromCandidates(candidates, depotStockByVariant, qty);
      if (!slices.length) continue;
      const take = slices.reduce((s, x) => s + x.quantity, 0);
      shippedByBranchVariant.set(
        line.variantId,
        (shippedByBranchVariant.get(line.variantId) ?? 0) + take,
      );
      for (const slice of slices) {
        const prev = depotLines.find((d) => d.variantId === slice.variantId);
        if (prev) prev.quantity += slice.quantity;
        else depotLines.push({ variantId: slice.variantId, quantity: slice.quantity });
      }
    }
    if (!depotLines.length) return { fulfilled: false as const, reason: 'no_depot_stock' };

    const result = await this.warehouse.createTransfer(
      tenantId,
      {
        fromWarehouseId: companyDepotId,
        toWarehouseId: destWarehouseId,
        transferDate: istCalendarDate(),
        lines: depotLines,
        notes: `${this.stockRequestTransferNote(req.requestNo, req.retailBranch.name)} (company depot)`,
      },
      userId,
    );
    const transfer = (result as { transfer: { id: string; transferNo?: string } }).transfer;
    try {
      await this.warehouse.approveTransfer(tenantId, transfer.id, userId);
      await this.warehouse.dispatchTransfer(tenantId, transfer.id, {}, userId);
    } catch {
      return { fulfilled: false as const, reason: 'dispatch_failed', transferNo: transfer.transferNo };
    }

    await this.prisma.manufactureRetailBranchStockRequest.update({
      where: { id: req.id },
      data: {
        status: 'DISPATCHED',
        stockTransferId: transfer.id,
        dispatchLines: (dispatchLines as DispatchRow[]).map((line) => {
          const add = shippedByBranchVariant.get(line.variantId) ?? 0;
          if (add <= 0) return line;
          const prevDispatch = Math.max(Number(line.dispatchQty ?? 0), 0);
          const prevDepot = Math.max(Number(line.depotDispatchQty ?? 0), 0);
          return {
            ...line,
            dispatchQty: prevDispatch + add,
            depotDispatchQty: prevDepot + add,
          };
        }),
        notes: [req.notes?.trim(), 'Auto-dispatched from company depot after factory delivery']
          .filter(Boolean)
          .join('\n'),
      },
    });
    return { fulfilled: true as const, transferNo: transfer.transferNo ?? transfer.id };
  }

  async fulfillIcPoApprovedBranchRequestsFromDepot(
    tenantId: string,
    scope?: {
      retailBranchId?: string;
      retailBranchIds?: string[];
      stockRequestIds?: string[];
      poNos?: string[];
    },
    userId?: string,
  ) {
    const bsrWhere = {
      tenantId,
      status: ManufactureRetailStockRequestStatus.APPROVED,
      ...(scope?.retailBranchId ? { retailBranchId: scope.retailBranchId } : {}),
      ...(scope?.retailBranchIds?.length ? { retailBranchId: { in: scope.retailBranchIds } } : {}),
      ...(scope?.stockRequestIds?.length ? { id: { in: scope.stockRequestIds } } : {}),
    };
    const approved = await this.prisma.manufactureRetailBranchStockRequest.findMany({
      where: bsrWhere,
      select: { id: true },
    });
    if (!approved.length) return { fulfilled: 0 };

    const pos = await this.prisma.manufacturePurchaseOrder.findMany({
      where: {
        tenantId,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
        sourceStockRequestId: { in: approved.map((r) => r.id) },
        ...(scope?.poNos?.length ? { poNo: { in: scope.poNos } } : {}),
      },
      select: {
        poNo: true,
        warehouseId: true,
        sourceStockRequestId: true,
      },
    });
    if (!pos.length) return { fulfilled: 0 };

    let fulfilled = 0;
    for (const po of pos) {
      if (!po.sourceStockRequestId) continue;
      const res = await this.tryFulfillApprovedStockRequestFromDepot(
        tenantId,
        po.sourceStockRequestId,
        userId,
      );
      if (res.fulfilled) fulfilled += 1;
    }
    return { fulfilled };
  }

  async afterChildDepotGatePassApproved(tenantId: string, passId: string, userId?: string) {
    const pass = await this.prisma.manufactureGatePass.findFirst({
      where: { id: passId, tenantId },
      include: { stockTransfer: true },
    });
    const transfer = pass?.stockTransfer;
    if (!transfer || !isIcPoPlantDeliveryTransfer(transfer.notes)) return;

    const poNo = ManufacturingInterCompanyService.parseIcPoNoFromText(transfer.notes);
    if (!poNo) return;

    await this.interCompany.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, { poNos: [poNo] });

    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { tenantId, poNo, poCategory: ManufacturePoCategory.INTER_COMPANY },
      select: { sourceStockRequestId: true },
    });
    if (!po?.sourceStockRequestId) return;

    if (transfer.status === 'RECEIVED') {
      await this.tryFulfillApprovedStockRequestFromDepot(tenantId, po.sourceStockRequestId, userId);
    }
  }

  /** Transfers already raised for this request (prevents double approve / double-click). */
  private async loadBranchStockRequestTransferLines(
    tenantId: string,
    requestNos: string[],
  ): Promise<Map<string, Array<{ tenantProductVariantId: string; quantity: unknown }>>> {
    const result = new Map<string, Array<{ tenantProductVariantId: string; quantity: unknown }>>();
    const unique = [...new Set(requestNos.filter(Boolean))];
    if (!unique.length) return result;

    const transfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        status: { not: ManufactureStockTransferStatus.CANCELLED },
        OR: unique.map((no) => ({
          notes: { contains: `Branch stock request ${no}` },
        })),
      },
      include: { lines: true },
    });

    for (const no of unique) {
      const needle = `Branch stock request ${no}`;
      const lines: Array<{ tenantProductVariantId: string; quantity: unknown }> = [];
      for (const t of transfers) {
        if (!t.notes?.includes(needle)) continue;
        for (const line of t.lines) {
          lines.push({
            tenantProductVariantId: line.tenantProductVariantId,
            quantity: line.quantity,
          });
        }
      }
      if (lines.length) result.set(no, lines);
    }
    return result;
  }

  private async findTransfersForBranchStockRequest(tenantId: string, requestNo: string) {
    const needle = `Branch stock request ${requestNo}`;
    return this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        notes: { contains: needle },
        status: { not: 'CANCELLED' },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, transferNo: true, status: true },
    });
  }

  /** `manufacturing-hq` = plant / owner desk (primary GST outlets only). `child-depot` = child company trade desk. */
  async approveStockRequest(
    tenantId: string,
    requestId: string,
    userId?: string,
    dto?: ApproveMfgBranchStockRequestDto,
    approverScope: 'manufacturing-hq' | 'child-depot' = 'manufacturing-hq',
  ) {
    const autoDispatch = dto?.autoDispatch ?? true;
    const dispatchLineOverrides = dto?.lines;
    let req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId },
      include: { retailBranch: true },
    });
    if (!req) throw new NotFoundException('Stock request not found');

    const existingTransfers = await this.findTransfersForBranchStockRequest(
      tenantId,
      req.requestNo,
    );
    if (existingTransfers.length > 0) {
      const transferRow = await this.prisma.manufactureStockTransfer.findFirst({
        where: { id: existingTransfers[0].id, tenantId },
        include: { lines: true },
      });
      const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: req.id },
        data: {
          status:
            existingTransfers.some((t) => t.status === 'DISPATCHED' || t.status === 'RECEIVED')
              ? 'DISPATCHED'
              : 'APPROVED',
          stockTransferId: existingTransfers[0].id,
          approvedBy: req.approvedBy ?? userId,
          approvedAt: req.approvedAt ?? new Date(),
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return {
        request: this.mapStockRequest(updated, transferRow),
        transfer: {
          id: existingTransfers[0].id,
          transferNo: existingTransfers[0].transferNo ?? 'Transfer',
        },
        transfers: existingTransfers.map((t) => ({
          id: t.id,
          transferNo: t.transferNo ?? 'Transfer',
        })),
        message: 'Stock transfer already created for this request — not duplicated.',
      };
    }

    if (req.status !== 'PENDING') {
      throw new BadRequestException(`Request is already ${req.status}`);
    }

    const claim = await this.prisma.manufactureRetailBranchStockRequest.updateMany({
      where: { id: requestId, tenantId, status: 'PENDING' },
      data: {
        status: 'APPROVED',
        approvedBy: userId ?? null,
        approvedAt: new Date(),
      },
    });
    if (claim.count === 0) {
      const row = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
        where: { id: requestId, tenantId },
      });
      throw new BadRequestException(
        row ? `Request is already ${row.status}` : 'Stock request not found',
      );
    }

    req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId },
      include: { retailBranch: true },
    });
    if (!req) throw new NotFoundException('Stock request not found');

    const revertApproveClaim = async () => {
      const stillLinked = await this.findTransfersForBranchStockRequest(tenantId, req!.requestNo);
      if (stillLinked.length > 0) return;
      await this.prisma.manufactureRetailBranchStockRequest.updateMany({
        where: { id: requestId, tenantId, status: 'APPROVED', stockTransferId: null },
        data: { status: 'PENDING', approvedBy: null, approvedAt: null },
      });
    };

    try {
      return await this.approveStockRequestBody(
        tenantId,
        req,
        userId,
        dto,
        autoDispatch,
        dispatchLineOverrides,
        approverScope,
      );
    } catch (err) {
      await revertApproveClaim();
      throw err;
    }
  }

  private async approveStockRequestBody(
    tenantId: string,
    req: {
      id: string;
      requestNo: string;
      retailBranchId: string;
      retailBranch: { name: string };
      notes: string | null;
      lines: unknown;
    },
    userId?: string,
    dto?: ApproveMfgBranchStockRequestDto,
    autoDispatch = true,
    dispatchLineOverrides?: ApproveMfgBranchStockRequestDto['lines'],
    approverScope: 'manufacturing-hq' | 'child-depot' = 'manufacturing-hq',
  ) {
    const destWarehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      req.retailBranchId,
      userId,
    );

    const branchLegalEarly = await this.loadRetailBranchLegalMap(tenantId, [req.retailBranchId]);
    const destLegalEntityIdEarly = branchLegalEarly.get(req.retailBranchId)?.legalEntityId ?? null;
    const destLegalEntity = destLegalEntityIdEarly
      ? await this.prisma.legalEntity.findFirst({
          where: { id: destLegalEntityIdEarly, tenantId },
          select: { id: true, isPrimary: true },
        })
      : null;
    const isChildTradingEntity = Boolean(destLegalEntity && !destLegalEntity.isPrimary);
    const companyDepotId =
      isChildTradingEntity && destLegalEntityIdEarly
        ? await this.branches.resolveDepotWarehouseId(tenantId, destLegalEntityIdEarly)
        : null;

    if (approverScope === 'manufacturing-hq' && isChildTradingEntity) {
      throw new BadRequestException(
        'Child company branch requests are not approved at factory HQ. Open Trade → Child company → Branch stock requests — child admin dispatches from company depot (inter-company PO from plant lands in depot only, not direct factory transfer to outlet).',
      );
    }

    const lines =
      (req.lines as Array<{ variantId: string; productName?: string; variantName?: string; quantity: number }>) ??
      [];
    if (!lines.length) throw new BadRequestException('Request has no lines');

    const hasDispatchOverrides = dispatchLineOverrides !== undefined;
    const overrideByVariant = new Map((dispatchLineOverrides ?? []).map((l) => [l.variantId, l]));
    const overrideMap = new Map(
      (dispatchLineOverrides ?? []).map((l) => {
        const allocSum = (l.allocations ?? [])
          .filter((a) => Number(a.quantity) > 0)
          .reduce((s, a) => s + Number(a.quantity), 0);
        const qty =
          allocSum > 0 ? allocSum : Math.max(Number(l.quantity) || 0, 0);
        return [l.variantId, qty];
      }),
    );
    const unitCostOverrideMap = new Map(
      (dispatchLineOverrides ?? [])
        .filter((l) => l.unitCost != null && Number(l.unitCost) >= 0)
        .map((l) => [l.variantId, Number(l.unitCost)]),
    );

    const factoryWarehouses = await this.listFactoryWarehouses(tenantId);
    if (!factoryWarehouses.length) {
      throw new BadRequestException('No factory warehouse found for dispatch');
    }

    const preferredFactoryId = await this.resolveDispatchFactoryWarehouseId(
      tenantId,
      req.retailBranchId,
    );
    const factoryPool = await this.resolveFactoryStockPool(
      tenantId,
      lines.map((l) => l.variantId),
    );
    const sourceVariantIds = [
      ...new Set(
        lines.map((l) => factoryPool.get(l.variantId)?.sourceVariantId ?? l.variantId),
      ),
    ];
    const { byWarehouse: stockByWarehouse } = await this.factoryStockTotalsByVariant(
      tenantId,
      sourceVariantIds,
    );

    const stockByWarehouseForBranchLines = new Map<string, Map<string, number>>();
    for (const line of lines) {
      const sourceId = factoryPool.get(line.variantId)?.sourceVariantId ?? line.variantId;
      const whMap = stockByWarehouse.get(sourceId);
      if (whMap) stockByWarehouseForBranchLines.set(line.variantId, whMap);
    }

    const factoryWh =
      this.pickFactoryWarehouseForDispatch(
        factoryWarehouses,
        preferredFactoryId,
        lines,
        stockByWarehouseForBranchLines,
        overrideMap,
        hasDispatchOverrides,
      ) ?? factoryWarehouses[0];

    const factoryTransferLines: Array<{
      fromWarehouseId: string;
      variantId: string;
      quantity: number;
      unitCost?: number;
      productionBatchId?: string;
      lotNo?: string;
      expiryDate?: string;
    }> = [];
    const depotTransferLines: Array<{
      fromWarehouseId: string;
      variantId: string;
      quantity: number;
      unitCost?: number;
    }> = [];
    const depotStockByVariant = new Map<string, number>();

    const allocBatchIds: string[] = [];
    for (const line of lines) {
      const override = overrideByVariant.get(line.variantId);
      for (const a of override?.allocations ?? []) {
        const id = a.productionBatchId?.trim();
        if (id && Number(a.quantity) > 0) allocBatchIds.push(id);
      }
    }
    const productionBatches = allocBatchIds.length
      ? await this.prisma.manufactureProductionBatch.findMany({
          where: { tenantId, id: { in: [...new Set(allocBatchIds)] } },
          select: {
            id: true,
            warehouseId: true,
            variantId: true,
            status: true,
            quantityRemaining: true,
          },
        })
      : [];
    const productionBatchById = new Map(productionBatches.map((b) => [b.id, b]));
    const batchWarehouseIds = [...new Set(productionBatches.map((b) => b.warehouseId))];
    const batchWarehouses = batchWarehouseIds.length
      ? await this.prisma.warehouse.findMany({
          where: { tenantId, id: { in: batchWarehouseIds } },
          select: { id: true, name: true },
        })
      : [];
    const batchWarehouseNameById = new Map(batchWarehouses.map((w) => [w.id, w.name]));
    const savedDispatchLines: Array<{
      variantId: string;
      productName: string;
      variantName?: string;
      requestedQty: number;
      dispatchQty: number;
      depotDispatchQty: number;
      factoryDispatchQty: number;
      unitCost?: number;
    }> = [];

    let depotCandidateMap: Map<string, string[]> | null = null;
    if (companyDepotId && sourceVariantIds.length) {
      depotCandidateMap = await this.buildDepotVariantCandidateMap(
        tenantId,
        lines.map((l) => l.variantId),
      );
      const allDepotVariantIds = [
        ...new Set([...sourceVariantIds, ...[...depotCandidateMap.values()].flat()]),
      ];
      const depotBalances = await this.prisma.stockBalance.findMany({
        where: {
          tenantId,
          warehouseId: companyDepotId,
          tenantProductVariantId: { in: allDepotVariantIds },
        },
      });
      for (const b of depotBalances) {
        const qty = Number(b.quantityOnHand);
        if (qty <= 0) continue;
        depotStockByVariant.set(
          b.tenantProductVariantId,
          (depotStockByVariant.get(b.tenantProductVariantId) ?? 0) + qty,
        );
      }
      await this.mergeDepotStockLabelCandidates(
        tenantId,
        depotCandidateMap,
        lines.map((l) => ({
          variantId: l.variantId,
          productName: l.productName,
          variantName: l.variantName,
        })),
        depotStockByVariant,
      );
    }

    for (const line of lines) {
      const override = overrideByVariant.get(line.variantId);
      const allocations = (override?.allocations ?? []).filter((a) => Number(a.quantity) > 0);
      const useLotAlloc =
        allocations.length > 0 &&
        !(approverScope === 'child-depot' && isChildTradingEntity);
      const hasAlloc = useLotAlloc;
      let requestedQty = overrideMap.has(line.variantId)
        ? overrideMap.get(line.variantId)!
        : hasDispatchOverrides
          ? 0
          : line.quantity;
      if (
        approverScope === 'child-depot' &&
        isChildTradingEntity &&
        !hasAlloc &&
        line.quantity > 0
      ) {
        requestedQty = Math.max(requestedQty, line.quantity);
      }
      const sourceVariantId =
        factoryPool.get(line.variantId)?.sourceVariantId ?? line.variantId;
      const lineFactoryWhId =
        factoryPool.get(line.variantId)?.factoryWarehouseId ?? factoryWh.id;
      const whMap = stockByWarehouse.get(sourceVariantId);
      const available = whMap?.get(lineFactoryWhId) ?? 0;
      const variantName = this.normalizeVariantLabel(line.variantName);
      const lineUnitCost = unitCostOverrideMap.get(line.variantId);

      let dispatchQty = 0;
      let depotDispatchQty = 0;
      let factoryDispatchQty = 0;
      if (hasAlloc) {
        let leftAvail = available;
        for (const alloc of allocations) {
          const batchId = alloc.productionBatchId?.trim();
          const allocQty = Number(alloc.quantity) || 0;
          if (!batchId || allocQty <= 0) continue;
          const batch = productionBatchById.get(batchId);
          const whName = batch
            ? batchWarehouseNameById.get(batch.warehouseId) ?? 'plant godown'
            : 'plant godown';
          if (
            !batch ||
            batch.status !== ManufactureBatchStatus.RELEASED ||
            Number(batch.quantityRemaining) <= 0
          ) {
            throw new BadRequestException(
              `Lot not available for ${line.productName ?? 'product'} (${whName})`,
            );
          }
          if (batch.variantId !== sourceVariantId) {
            throw new BadRequestException(
              `Selected lot does not match ${line.productName ?? 'product'}`,
            );
          }
          const cappedRequest = Math.min(allocQty, leftAvail);
          if (cappedRequest <= 0) continue;
          const slices = await splitQuantityAcrossTankLotNo(
            this.prisma,
            tenantId,
            batch.warehouseId,
            sourceVariantId,
            cappedRequest,
            {
              preferredProductionBatchId: batchId,
              lotNo: alloc.lotNo?.trim(),
            },
          );
          for (const slice of slices) {
            leftAvail -= slice.quantity;
            dispatchQty += slice.quantity;
            factoryTransferLines.push({
              fromWarehouseId: batch.warehouseId,
              variantId: sourceVariantId,
              quantity: slice.quantity,
              productionBatchId: slice.productionBatchId,
              lotNo: slice.lotNo,
              expiryDate: slice.expiryDate ?? undefined,
              ...(lineUnitCost != null ? { unitCost: lineUnitCost } : {}),
            });
            factoryDispatchQty += slice.quantity;
          }
        }
      } else {
        let needQty = requestedQty;
        if (companyDepotId && needQty > 0) {
          const depotCandidates =
            depotCandidateMap?.get(line.variantId) ?? [line.variantId, sourceVariantId];
          const depotAvail = this.depotTotalOnHandForCandidates(
            depotCandidates,
            depotStockByVariant,
          );
          const fromDepot = Math.min(needQty, depotAvail);
          if (fromDepot > 0) {
            depotDispatchQty = fromDepot;
            dispatchQty += fromDepot;
            needQty -= fromDepot;
            const slices = this.allocateDepotQtyFromCandidates(
              depotCandidates,
              depotStockByVariant,
              fromDepot,
            );
            for (const slice of slices) {
              depotTransferLines.push({
                fromWarehouseId: companyDepotId,
                variantId: slice.variantId,
                quantity: slice.quantity,
                ...(lineUnitCost != null ? { unitCost: lineUnitCost } : {}),
              });
            }
          }
        }
        const skipParentFactoryPull =
          approverScope === 'child-depot' && isChildTradingEntity;
        if (skipParentFactoryPull) {
          if (needQty > 0) {
            factoryDispatchQty += needQty;
          }
        } else {
          const qty = Math.min(needQty, available);
          factoryDispatchQty += qty;
          dispatchQty += qty;
          if (qty > 0) {
            factoryTransferLines.push({
              fromWarehouseId: lineFactoryWhId,
              variantId: sourceVariantId,
              quantity: qty,
              ...(lineUnitCost != null ? { unitCost: lineUnitCost } : {}),
            });
          }
        }
      }

      savedDispatchLines.push({
        variantId: line.variantId,
        productName: line.productName?.trim() || 'Product',
        ...(variantName ? { variantName } : {}),
        requestedQty: line.quantity,
        dispatchQty,
        depotDispatchQty,
        factoryDispatchQty,
        ...(lineUnitCost != null ? { unitCost: lineUnitCost } : {}),
      });
    }

    const backorderLines = savedDispatchLines
      .filter((l) => l.requestedQty > l.dispatchQty)
      .map((l) => ({
        variantId: l.variantId,
        productName: l.productName,
        ...(l.variantName ? { variantName: l.variantName } : {}),
        quantity: l.requestedQty - l.dispatchQty,
      }));

    const factoryLegCoversShortfall = savedDispatchLines.some((l) => l.factoryDispatchQty > 0);

    let backorderRequest: ReturnType<typeof this.mapStockRequest> | null = null;
    if (backorderLines.length && !factoryLegCoversShortfall) {
      const backorderNo = await this.nextStockRequestNo(tenantId);
      const bo = await this.prisma.manufactureRetailBranchStockRequest.create({
        data: {
          tenantId,
          retailBranchId: req.retailBranchId,
          requestNo: backorderNo,
          status: 'PENDING',
          lines: backorderLines,
          notes: `Plant backorder — shortfall from ${req.requestNo}`,
          requestedBy: userId,
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      backorderRequest = this.mapStockRequest(bo);
      void this.notifyStockRequestCreated(tenantId, bo, req.retailBranch.name).catch(() => undefined);
    }

    const hasAnyDispatch =
      depotTransferLines.length > 0 ||
      factoryTransferLines.length > 0 ||
      (approverScope === 'child-depot' &&
        isChildTradingEntity &&
        savedDispatchLines.some((l) => l.factoryDispatchQty > 0));
    if (!hasAnyDispatch) {
      const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: req.id },
        data: {
          status: 'APPROVED',
          dispatchLines: savedDispatchLines,
          approvedBy: userId,
          approvedAt: new Date(),
          notes: [
            req.notes?.trim(),
            backorderRequest
              ? `No units dispatched now — plant request ${backorderRequest.requestNo} created for shortfall`
              : null,
          ]
            .filter(Boolean)
            .join('\n'),
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return {
        request: this.mapStockRequest(updated),
        transfer: null,
        backorderRequest,
      };
    }

    const branchLegalMap = await this.loadRetailBranchLegalMap(tenantId, [req.retailBranchId]);
    const destLegalEntityId = branchLegalMap.get(req.retailBranchId)?.legalEntityId ?? null;
    const factoryWhRow = await this.prisma.warehouse.findFirst({
      where: { id: factoryWh.id, tenantId, deletedAt: null },
      select: { legalEntityId: true, branch: { select: { legalEntityId: true } } },
    });
    const factoryEntityId = warehouseLegalEntityId(factoryWhRow);
    const isCrossCompany =
      Boolean(destLegalEntityId && factoryEntityId && destLegalEntityId !== factoryEntityId);

    // Cross-GST: plant IC-PO + delivery ST must land in the child company depot — never factory → outlet.
    // Child admin then depot → branch transfer (same GST company).
    const icDeliverWarehouseId = companyDepotId ?? destWarehouseId;
    if (isCrossCompany && factoryTransferLines.length > 0 && !companyDepotId) {
      throw new BadRequestException(
        'Child company depot warehouse is missing. Re-save the GST company in Setup → Org, then approve from the child trade desk.',
      );
    }

    const runDepotToBranchTransfers = async () => {
      if (!depotTransferLines.length) return [] as Array<{ id: string; transferNo: string }>;
      const created: Array<{ id: string; transferNo: string }> = [];
      const result = await this.warehouse.createTransfer(
        tenantId,
        {
          fromWarehouseId: companyDepotId!,
          toWarehouseId: destWarehouseId,
          transferDate: istCalendarDate(),
          lines: depotTransferLines.map(({ fromWarehouseId: _w, ...line }) => line),
          notes: `${this.stockRequestTransferNote(req.requestNo, req.retailBranch.name)} (company depot)`,
          fleetVehicleId: dto?.fleetVehicleId,
          vehicleNo: dto?.vehicleNo,
          transporterName: dto?.transporterName,
        },
        userId,
      );
      const transfer = (result as { transfer: { id: string; transferNo?: string } }).transfer;
      if (autoDispatch) {
        try {
          await this.warehouse.approveTransfer(tenantId, transfer.id, userId);
          await this.warehouse.dispatchTransfer(
            tenantId,
            transfer.id,
            {
              vehicleNo: dto?.vehicleNo,
              transporterName: dto?.transporterName,
              driverName: dto?.driverName,
              driverMobile: dto?.driverMobile,
            },
            userId,
          );
        } catch {
          /* HQ can approve manually */
        }
      }
      created.push({ id: transfer.id, transferNo: transfer.transferNo ?? 'Transfer' });
      return created;
    };

    if (isCrossCompany && destLegalEntityId && savedDispatchLines.some((l) => l.factoryDispatchQty > 0)) {
      const depotTransfers = await runDepotToBranchTransfers();
      const poLines = savedDispatchLines
        .filter((l) => l.factoryDispatchQty > 0)
        .map((l) => ({
          variantId: l.variantId,
          productName: l.productName,
          quantity: l.factoryDispatchQty,
          rate: l.unitCost,
        }));
      const existingIc = await this.prisma.manufacturePurchaseOrder.findFirst({
        where: {
          tenantId,
          sourceStockRequestId: req.id,
          poCategory: ManufacturePoCategory.INTER_COMPANY,
          status: { not: ManufacturePoStatus.CANCELLED },
        },
      });
      const purchaseOrder =
        existingIc ??
        (
          await this.interCompany.createPurchaseOrder(
            tenantId,
            {
              buyerLegalEntityId: destLegalEntityId,
              deliverWarehouseId: icDeliverWarehouseId,
              lines: poLines,
              sourceStockRequestId: req.id,
              notes: `From branch stock request ${req.requestNo} — ${req.retailBranch.name}`,
              autoApprove: true,
            },
            userId,
          )
        ).purchaseOrder;
      const depotDispatched = depotTransfers.length > 0 && autoDispatch;
      const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: req.id },
        data: {
          status: depotDispatched ? 'DISPATCHED' : 'APPROVED',
          stockTransferId: depotTransfers[0]?.id ?? null,
          dispatchLines: savedDispatchLines,
          approvedBy: userId,
          approvedAt: new Date(),
          notes: [
            req.notes?.trim(),
            `Inter-company PO ${purchaseOrder.poNo} — awaiting factory bill (delivery + child gate, no plant gate)`,
            backorderRequest ? `Backorder ${backorderRequest.requestNo}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return {
        request: this.mapStockRequest(updated),
        transfer: depotTransfers[0] ?? null,
        depotTransfers: depotTransfers.length > 1 ? depotTransfers.slice(1) : undefined,
        interCompanyPurchaseOrder: purchaseOrder,
        backorderRequest,
        message:
          depotTransfers.length && poLines.length
            ? 'Depot stock dispatched to branch; balance raised as inter-company PO to company depot.'
            : 'Stock request converted to inter-company PO. Manufacturing will fulfill when FG is available (or produce then dispatch).',
      };
    }

    if (isCrossCompany && destLegalEntityId && !factoryTransferLines.length && depotTransferLines.length) {
      const depotTransfers = await runDepotToBranchTransfers();
      const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: req.id },
        data: {
          status: autoDispatch ? 'DISPATCHED' : 'APPROVED',
          stockTransferId: depotTransfers[0]?.id ?? null,
          dispatchLines: savedDispatchLines,
          approvedBy: userId,
          approvedAt: new Date(),
          notes: [req.notes?.trim(), 'Fulfilled from company depot', backorderRequest ? `Backorder ${backorderRequest.requestNo}` : null]
            .filter(Boolean)
            .join('\n'),
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return {
        request: this.mapStockRequest(updated),
        transfer: depotTransfers[0] ?? null,
        backorderRequest,
      };
    }

    const linesByFromWarehouse = new Map<string, typeof factoryTransferLines>();
    for (const row of factoryTransferLines) {
      const list = linesByFromWarehouse.get(row.fromWarehouseId) ?? [];
      list.push(row);
      linesByFromWarehouse.set(row.fromWarehouseId, list);
    }

    const createdTransfers: Array<{ id: string; transferNo: string }> = [];
    if (depotTransferLines.length) {
      createdTransfers.push(...(await runDepotToBranchTransfers()));
    }
    for (const [fromWarehouseId, whLines] of linesByFromWarehouse) {
      const result = await this.warehouse.createTransfer(
        tenantId,
        {
          fromWarehouseId,
          toWarehouseId: destWarehouseId,
          transferDate: istCalendarDate(),
          lines: whLines.map(({ fromWarehouseId: _w, ...line }) => line),
          notes: this.stockRequestTransferNote(req.requestNo, req.retailBranch.name),
          fleetVehicleId: dto?.fleetVehicleId,
          vehicleNo: dto?.vehicleNo,
          transporterName: dto?.transporterName,
        },
        userId,
      );
      const transfer = (result as { transfer: { id: string; transferNo?: string } }).transfer;

      if (autoDispatch) {
        try {
          await this.warehouse.approveTransfer(tenantId, transfer.id, userId);
          await this.warehouse.dispatchTransfer(
            tenantId,
            transfer.id,
            {
              vehicleNo: dto?.vehicleNo,
              transporterName: dto?.transporterName,
              driverName: dto?.driverName,
              driverMobile: dto?.driverMobile,
            },
            userId,
          );
        } catch {
          /* draft transfer created; HQ can approve manually */
        }
      }
      createdTransfers.push({ id: transfer.id, transferNo: transfer.transferNo ?? 'Transfer' });
    }

    const primaryTransfer = createdTransfers[0] ?? null;
    const extraTransfers = createdTransfers.slice(1);

    const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
      where: { id: req.id },
      data: {
        status: primaryTransfer && autoDispatch ? 'DISPATCHED' : 'APPROVED',
        stockTransferId: primaryTransfer?.id ?? null,
        dispatchLines: savedDispatchLines,
        approvedBy: userId,
        approvedAt: new Date(),
        ...(extraTransfers.length
          ? {
              notes: [
                req.notes?.trim(),
                `Additional transfers: ${extraTransfers.map((t) => t.transferNo).join(', ')}`,
              ]
                .filter(Boolean)
                .join('\n'),
            }
          : {}),
      },
      include: { retailBranch: { select: { code: true, name: true } } },
    });

    const transferRow = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id: primaryTransfer.id, tenantId },
      include: { lines: true },
    });

    return {
      request: this.mapStockRequest(updated, transferRow),
      transfer: { id: primaryTransfer.id, transferNo: primaryTransfer.transferNo },
      transfers: createdTransfers,
      backorderRequest,
    };
  }

  async receiveStockRequest(
    tenantId: string,
    branchId: string,
    requestId: string,
    dto: {
      lines: Array<{
        variantId: string;
        receivedQty: number;
        damageQty?: number;
        damageNote?: string;
      }>;
      notes?: string;
    },
    userId?: string,
    permissions?: string[],
  ) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const branchWarehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      branchId,
      userId,
    );
    const isStaff = await this.branches.isUserBranchStaff(tenantId, branchId, userId);
    if (!canRequestBranchStock(permissions, isStaff)) {
      throw new BadRequestException('Only active branch team members can receive stock');
    }

    await this.interCompany.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, {
      stockRequestIds: [requestId],
    });

    const req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId, retailBranchId: branchId },
      include: { retailBranch: { select: { code: true, name: true } } },
    });
    if (!req) throw new NotFoundException('Stock request not found');
    if (req.status !== 'DISPATCHED') {
      throw new BadRequestException(`Request cannot be received while ${req.status}`);
    }
    if (!req.stockTransferId) {
      const icPo = await this.prisma.manufacturePurchaseOrder.findFirst({
        where: {
          tenantId,
          sourceStockRequestId: req.id,
          poCategory: ManufacturePoCategory.INTER_COMPANY,
          status: { in: [ManufacturePoStatus.PARTIAL, ManufacturePoStatus.RECEIVED] },
        },
      });
      if (!icPo) {
        throw new BadRequestException(
          'No transfer or completed inter-company dispatch linked to this request',
        );
      }
      if (!dto.lines?.length) throw new BadRequestException('Confirm received quantities');
      const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: req.id },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedBy: userId,
          receiveReceipt: { lines: dto.lines, notes: dto.notes?.trim() ?? null, via: icPo.poNo },
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return {
        request: this.mapStockRequest(updated),
        message: `Received via inter-company PO ${icPo.poNo} — stock is already in the branch godown`,
      };
    }

    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id: req.stockTransferId, tenantId, toWarehouseId: branchWarehouseId },
      include: { lines: true },
    });
    if (!transfer) throw new NotFoundException('Linked stock transfer not found');

    if (
      transfer.status === 'DRAFT' ||
      transfer.status === 'APPROVED'
    ) {
      try {
        if (transfer.status === 'DRAFT') {
          await this.warehouse.bulkApproveDraftTransfers(
            tenantId,
            { ids: [transfer.id], autoDispatch: true },
            userId,
          );
        } else {
          await this.warehouse.dispatchTransfer(tenantId, transfer.id, undefined, userId);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Could not dispatch transfer before receive';
        throw new BadRequestException(msg);
      }
    }

    if (!dto.lines?.length) throw new BadRequestException('Confirm received quantities');

    if (transfer.status === 'RECEIVED') {
      const receiptLines = dto.lines.map((row) => {
        const dispatchLine = (
          (req.dispatchLines as Array<{ variantId: string; productName?: string; dispatchQty?: number }> | null) ??
          []
        ).find((l) => l.variantId === row.variantId);
        const requestLine = (
          (req.lines as Array<{ variantId: string; productName?: string; quantity?: number }>) ?? []
        ).find((l) => l.variantId === row.variantId);
        const dispatchedQty = Number(
          dispatchLine?.dispatchQty ?? requestLine?.quantity ?? row.receivedQty,
        );
        const receivedQty = Number(row.receivedQty);
        const damageQty = Math.min(Math.max(Number(row.damageQty ?? 0), 0), receivedQty);
        return {
          variantId: row.variantId,
          productName: requestLine?.productName ?? dispatchLine?.productName ?? 'Product',
          dispatchedQty,
          receivedQty,
          damageQty,
          goodQty: receivedQty - damageQty,
          shortageQty: Math.max(0, dispatchedQty - receivedQty),
          damageNote: row.damageNote?.trim() || null,
        };
      });
      const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
        where: { id: req.id },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedBy: userId,
          receiveReceipt: {
            lines: receiptLines,
            notes: dto.notes?.trim() || null,
            receivedAt: new Date().toISOString(),
            transferAlreadyReceived: true,
            transferNo: transfer.transferNo,
          },
        },
        include: { retailBranch: { select: { code: true, name: true } } },
      });
      return {
        request: this.mapStockRequest(updated, transfer),
        message: `Stock already in godown via ${transfer.transferNo} — branch receipt recorded`,
      };
    }

    const receiveResult = await this.warehouse.receiveTransfer(
      tenantId,
      transfer.id,
      userId,
      { lines: dto.lines, notes: dto.notes },
    );

    const receiptLines = (receiveResult.receiveSummary ?? []).map((row) => {
      const requestLine = (
        (req.lines as Array<{ variantId: string; productName?: string }>) ?? []
      ).find((l) => l.variantId === row.variantId);
      const dispatchLine = (
        (req.dispatchLines as Array<{ variantId: string; productName?: string }> | null) ?? []
      ).find((l) => l.variantId === row.variantId);
      return {
        variantId: row.variantId,
        productName: requestLine?.productName ?? dispatchLine?.productName ?? 'Product',
        dispatchedQty: row.dispatchedQty,
        receivedQty: row.receivedQty,
        damageQty: row.damageQty,
        goodQty: row.goodQty,
        shortageQty: row.shortageQty,
        damageNote: row.damageNote ?? null,
      };
    });

    const unitCostByVariant = new Map(
      transfer.lines.map((l) => [l.tenantProductVariantId, Number(l.unitCost ?? 0)]),
    );
    const damageItems = receiptLines
      .filter((l) => Number(l.damageQty ?? 0) > 0)
      .map((l) => {
        const damageQty = Number(l.damageQty ?? 0);
        const unitCost = unitCostByVariant.get(l.variantId) ?? 0;
        const lineValue = round2(damageQty * unitCost);
        return {
          variantId: l.variantId,
          productName: l.productName,
          damageQty,
          unitCost,
          lineValue,
        };
      });
    const totalCharge = round2(damageItems.reduce((s, i) => s + i.lineValue, 0));
    const damageSettlement =
      damageItems.length > 0
        ? {
            status: 'PENDING' as const,
            totalCharge,
            items: damageItems,
          }
        : null;

    const valuationLines = receiptLines
      .filter((l) => Number(l.goodQty ?? 0) > 0)
      .map((l) => {
        const unitCost = unitCostByVariant.get(l.variantId) ?? 0;
        const goodQty = Number(l.goodQty ?? 0);
        return {
          variantId: l.variantId,
          productName: l.productName,
          goodQty,
          unitCost,
          taxableValue: round2(goodQty * unitCost),
        };
      });
    const transferValuation = {
      transferId: transfer.id,
      transferNo: transfer.transferNo,
      taxableTotal: round2(valuationLines.reduce((s, l) => s + l.taxableValue, 0)),
      grandTotal: Number(transfer.grandTotal),
      lines: valuationLines,
    };

    const mergedReceipt = {
      lines: receiptLines,
      notes: dto.notes?.trim() || null,
      receivedAt: new Date().toISOString(),
      transferValuation,
      ...(damageSettlement ? { damageSettlement } : {}),
    };
    const qtyAfter = this.stockRequestQtySummary({
      lines: req.lines,
      dispatchLines: req.dispatchLines,
      receiveReceipt: mergedReceipt,
    });
    const pendingQty = qtyAfter.pendingToBranch;
    const openIcPo = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: {
        tenantId,
        sourceStockRequestId: req.id,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
        status: {
          in: [
            ManufacturePoStatus.DRAFT,
            ManufacturePoStatus.PENDING_L1,
            ManufacturePoStatus.PENDING_L2,
            ManufacturePoStatus.APPROVED,
            ManufacturePoStatus.PARTIAL,
          ],
        },
      },
    });
    const keepOpenForBalance =
      pendingQty > 0.01 && (Boolean(openIcPo) || qtyAfter.factoryPendingTotal > 0.01);
    const nextStatus = keepOpenForBalance ? 'DISPATCHED' : 'RECEIVED';

    const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
      where: { id: req.id },
      data: {
        status: nextStatus,
        receivedAt: nextStatus === 'RECEIVED' ? new Date() : req.receivedAt,
        receivedBy: nextStatus === 'RECEIVED' ? userId : req.receivedBy,
        receiveReceipt: {
          ...mergedReceipt,
          partialFulfillment: keepOpenForBalance,
          pendingQty,
          requestedTotal: qtyAfter.requestedTotal,
          receivedGoodTotal: qtyAfter.receivedGoodTotal,
        },
      },
      include: { retailBranch: { select: { code: true, name: true } } },
    });

    return {
      request: this.mapStockRequest(updated, transfer),
      transfer: receiveResult.transfer,
      receiveSummary: receiveResult.receiveSummary,
      damageSettlement,
      message: keepOpenForBalance
        ? `Received ${qtyAfter.receivedGoodTotal} of ${qtyAfter.requestedTotal}. Balance ${pendingQty} pending (factory/depot leg).`
        : undefined,
    };
  }

  async listStockDamageClaims(tenantId: string, branchId?: string, status?: string) {
    const rows = await this.prisma.manufactureRetailBranchStockRequest.findMany({
      where: {
        tenantId,
        status: 'RECEIVED',
        ...(branchId ? { retailBranchId: branchId } : {}),
      },
      orderBy: { receivedAt: 'desc' },
      take: 200,
      include: { retailBranch: { select: { code: true, name: true } } },
    });
    const claims = rows
      .map((row) => {
        const receipt = row.receiveReceipt as {
          damageSettlement?: {
            status?: string;
            totalCharge?: number;
            items?: Array<Record<string, unknown>>;
          };
        } | null;
        const settlement = receipt?.damageSettlement;
        if (!settlement?.items?.length) return null;
        if (status && settlement.status !== status) return null;
        return {
          requestId: row.id,
          requestNo: row.requestNo,
          branchId: row.retailBranchId,
          branchCode: row.retailBranch?.code,
          branchName: row.retailBranch?.name,
          receivedAt: row.receivedAt?.toISOString() ?? null,
          damageSettlement: settlement,
        };
      })
      .filter(Boolean);
    return { claims };
  }

  async approveStockDamageSettlement(
    tenantId: string,
    requestId: string,
    dto: {
      action: 'WAIVE' | 'CHARGE_BRANCH' | 'CHARGE_EMPLOYEE';
      chargeAmount?: number;
      employeeId?: string;
      notes?: string;
    },
    userId?: string,
  ) {
    const req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId, status: 'RECEIVED' },
      include: { retailBranch: { select: { code: true, name: true } } },
    });
    if (!req) throw new NotFoundException('Received stock request not found');

    const receipt = (req.receiveReceipt ?? {}) as {
      lines?: unknown[];
      damageSettlement?: {
        status?: string;
        totalCharge?: number;
        items?: Array<Record<string, unknown>>;
      };
    };
    const settlement = receipt.damageSettlement;
    if (!settlement?.items?.length) {
      throw new BadRequestException('No damage claim on this receipt');
    }
    if (settlement.status && settlement.status !== 'PENDING') {
      throw new BadRequestException(`Damage already ${settlement.status}`);
    }

    const defaultCharge = Number(settlement.totalCharge ?? 0);
    const chargeAmount = round2(
      dto.chargeAmount != null ? Number(dto.chargeAmount) : defaultCharge,
    );

    if (dto.action === 'CHARGE_BRANCH' && chargeAmount <= 0) {
      throw new BadRequestException('Enter charge amount for branch loss');
    }
    if (dto.action === 'CHARGE_EMPLOYEE') {
      if (!dto.employeeId) throw new BadRequestException('Select employee for damage charge');
      if (chargeAmount <= 0) throw new BadRequestException('Enter charge amount');
    }

    let expenseNo: string | null = null;
    let deductionId: string | null = null;

    if (dto.action === 'CHARGE_BRANCH') {
      const count = await this.prisma.manufactureExpense.count({ where: { tenantId } });
      expenseNo = `DMG-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
      await this.prisma.manufactureExpense.create({
        data: {
          tenantId,
          expenseNo,
          category: ManufactureExpenseCategory.OTHER,
          expenseDate: new Date(),
          amount: chargeAmount,
          description: `Stock damage — ${req.requestNo} (${req.retailBranch?.name ?? 'branch'})`,
          referenceNo: req.requestNo,
          retailBranchId: req.retailBranchId,
          approvalStatus: ManufacturePaymentApprovalStatus.APPROVED,
          approvedBy: userId,
          approvedAt: new Date(),
          createdBy: userId,
        },
      });
    }

    if (dto.action === 'CHARGE_EMPLOYEE') {
      const deduction = await this.prisma.manufactureEmployeeDeduction.create({
        data: {
          tenantId,
          employeeId: dto.employeeId!,
          deductionType: ManufactureDeductionType.FINE,
          amount: chargeAmount,
          reason: `Stock damage ${req.requestNo}${dto.notes?.trim() ? ` — ${dto.notes.trim()}` : ''}`,
          deductionDate: new Date(),
          createdBy: userId,
        },
      });
      deductionId = deduction.id;
    }

    const nextStatus =
      dto.action === 'WAIVE'
        ? 'WAIVED'
        : dto.action === 'CHARGE_BRANCH'
          ? 'CHARGED_BRANCH'
          : 'CHARGED_EMPLOYEE';

    const updatedReceipt = {
      ...receipt,
      damageSettlement: {
        ...settlement,
        status: nextStatus,
        chargeAmount: dto.action === 'WAIVE' ? 0 : chargeAmount,
        employeeId: dto.action === 'CHARGE_EMPLOYEE' ? dto.employeeId : null,
        expenseNo,
        deductionId,
        approvedBy: userId,
        approvedAt: new Date().toISOString(),
        notes: dto.notes?.trim() || null,
      },
    };

    const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
      where: { id: req.id },
      data: { receiveReceipt: updatedReceipt as never },
      include: { retailBranch: { select: { code: true, name: true } } },
    });

    return {
      request: this.mapStockRequest(updated),
      damageSettlement: updatedReceipt.damageSettlement,
    };
  }

  async rejectStockRequest(tenantId: string, requestId: string, reason: string, userId?: string) {
    const req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId },
    });
    if (!req) throw new NotFoundException('Stock request not found');
    if (req.status !== 'PENDING') {
      throw new BadRequestException(`Request is already ${req.status}`);
    }

    const updated = await this.prisma.manufactureRetailBranchStockRequest.update({
      where: { id: req.id },
      data: {
        status: 'REJECTED',
        rejectedReason: reason.trim(),
        approvedBy: userId,
        approvedAt: new Date(),
      },
      include: { retailBranch: { select: { code: true, name: true } } },
    });

    return { request: this.mapStockRequest(updated) };
  }

  async listStockReturns(
    tenantId: string,
    branchId?: string,
    status?: string,
    legalEntityId?: string,
    retailBranchIds?: string[],
  ) {
    if (branchId) await this.branches.getRetailBranch(tenantId, branchId);

    let retailBranchScope: string[] | undefined;
    if (!branchId && retailBranchIds?.length) {
      retailBranchScope = [...new Set(retailBranchIds)];
    } else if (!branchId && legalEntityId?.trim()) {
      retailBranchScope = await this.retailBranchIdsForLegalEntity(tenantId, legalEntityId.trim());
      if (!retailBranchScope.length) return { returns: [] };
    } else if (!branchId && !legalEntityId?.trim()) {
      const primary = await this.prisma.legalEntity.findFirst({
        where: { tenantId, status: EntityStatus.ACTIVE, isPrimary: true },
        select: { id: true },
      });
      if (primary) {
        retailBranchScope = await this.retailBranchIdsForLegalEntity(tenantId, primary.id);
        if (!retailBranchScope.length) return { returns: [] };
      }
    }

    const rows = await this.prisma.manufactureRetailBranchStockReturn.findMany({
      where: {
        tenantId,
        ...(branchId ? { retailBranchId: branchId } : {}),
        ...(retailBranchScope ? { retailBranchId: { in: retailBranchScope } } : {}),
        ...(status ? { status: status as ManufactureRetailStockRequestStatus } : {}),
      },
      include: { retailBranch: { select: { code: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const transferIds = rows.map((r) => r.stockTransferId).filter(Boolean) as string[];
    const transfers = transferIds.length
      ? await this.prisma.manufactureStockTransfer.findMany({
          where: { tenantId, id: { in: transferIds } },
          select: { id: true, transferNo: true, status: true },
        })
      : [];
    const transferMap = new Map(transfers.map((t) => [t.id, t]));

    return {
      returns: rows.map((r) =>
        this.mapStockReturn(
          r,
          r.stockTransferId ? transferMap.get(r.stockTransferId) ?? null : null,
        ),
      ),
    };
  }

  async createStockReturn(
    tenantId: string,
    branchId: string,
    dto: {
      lines: Array<{ variantId: string; productName?: string; variantName?: string; quantity: number }>;
      notes?: string;
    },
    userId?: string,
    permissions?: string[],
  ) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const isStaff = await this.branches.isUserBranchStaff(tenantId, branchId, userId);
    if (!canRequestBranchStock(permissions, isStaff)) {
      throw new BadRequestException('Only active branch team members can submit stock returns');
    }
    if (!dto.lines?.length) throw new BadRequestException('Add at least one product line');

    const merged: Array<{
      variantId: string;
      productName: string;
      variantName?: string;
      quantity: number;
    }> = [];
    const byVariant = new Map<string, { variantId: string; productName: string; variantName?: string; quantity: number }>();
    for (const line of dto.lines) {
      const variantId = line.variantId?.trim();
      if (!variantId) continue;
      const qty = Math.max(Number(line.quantity) || 0, 0);
      if (qty <= 0) continue;
      const variantName = this.normalizeVariantLabel(line.variantName);
      const prev = byVariant.get(variantId);
      if (prev) prev.quantity += qty;
      else {
        byVariant.set(variantId, {
          variantId,
          productName: line.productName?.trim() || 'Product',
          ...(variantName ? { variantName } : {}),
          quantity: qty,
        });
      }
    }
    merged.push(...byVariant.values());
    if (!merged.length) throw new BadRequestException('Add at least one product line');

    await this.assertStockRequestLinesMatchBranchBrands(tenantId, branchId, merged);

    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [branchId]);
    const destLegalEntityId = legalMap.get(branchId)?.legalEntityId ?? null;
    if (!destLegalEntityId) {
      throw new BadRequestException('Branch is not mapped to a GST company — cannot return to depot');
    }
    const depotWarehouseId = await this.branches.resolveDepotWarehouseId(tenantId, destLegalEntityId);
    if (!depotWarehouseId) {
      throw new BadRequestException('No company depot warehouse — configure depot for this GST unit');
    }

    const branchWarehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      branchId,
      userId,
    );
    await this.assertBranchOutletStockForLines(tenantId, branchWarehouseId, merged);

    const returnNo = await this.nextStockReturnNo(tenantId);
    const created = await this.prisma.manufactureRetailBranchStockReturn.create({
      data: {
        tenantId,
        retailBranchId: branchId,
        returnNo,
        status: 'PENDING',
        lines: merged,
        notes: dto.notes?.trim() || null,
        requestedBy: userId,
      },
      include: { retailBranch: { select: { code: true, name: true } } },
    });

    return {
      return: this.mapStockReturn(created),
      message: 'Return submitted for approval. Stock moves only after depot or factory admin approves.',
    };
  }

  async approveStockReturn(
    tenantId: string,
    returnId: string,
    userId?: string,
    approverScope: 'manufacturing-hq' | 'child-depot' = 'manufacturing-hq',
  ) {
    const row = await this.prisma.manufactureRetailBranchStockReturn.findFirst({
      where: { id: returnId, tenantId },
      include: { retailBranch: { select: { code: true, name: true, branchId: true } } },
    });
    if (!row) throw new NotFoundException('Stock return not found');
    if (row.status !== 'PENDING') {
      throw new BadRequestException(`Return is already ${row.status}`);
    }

    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [row.retailBranchId]);
    const destLegalEntityId = legalMap.get(row.retailBranchId)?.legalEntityId ?? null;
    const destLegalEntity = destLegalEntityId
      ? await this.prisma.legalEntity.findFirst({
          where: { id: destLegalEntityId, tenantId },
          select: { id: true, isPrimary: true },
        })
      : null;
    const isChildTradingEntity = Boolean(destLegalEntity && !destLegalEntity.isPrimary);

    if (approverScope === 'manufacturing-hq' && isChildTradingEntity) {
      throw new BadRequestException(
        'Child company outlet returns must be approved from Trade → Child company desk (not factory HQ).',
      );
    }
    if (approverScope === 'child-depot' && !isChildTradingEntity) {
      throw new BadRequestException(
        'Primary company outlet returns are approved by manufacturing admin (factory owner role).',
      );
    }

    if (!destLegalEntityId) {
      throw new BadRequestException('Branch GST company not configured');
    }
    const depotWarehouseId = await this.branches.resolveDepotWarehouseId(tenantId, destLegalEntityId);
    if (!depotWarehouseId) {
      throw new BadRequestException('No company depot warehouse for this GST unit');
    }

    const lines =
      (row.lines as Array<{ variantId: string; productName?: string; quantity: number }>) ?? [];
    const fromWarehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      row.retailBranchId,
      userId,
    );
    await this.assertBranchOutletStockForLines(tenantId, fromWarehouseId, lines);

    const transferResult = await this.warehouse.createTransfer(
      tenantId,
      {
        fromWarehouseId,
        toWarehouseId: depotWarehouseId,
        transferDate: istCalendarDate(),
        lines: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
        notes: this.stockReturnTransferNote(row.returnNo, row.retailBranch.name),
      },
      userId,
    );
    const transfer = (transferResult as { transfer: { id: string; transferNo?: string; grandTotal?: unknown } })
      .transfer;

    try {
      await this.warehouse.approveTransfer(tenantId, transfer.id, userId);
      await this.warehouse.dispatchTransfer(tenantId, transfer.id, undefined, userId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not dispatch return transfer';
      throw new BadRequestException(msg);
    }

    const transferRow = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id: transfer.id, tenantId },
      include: { lines: true },
    });
    const valuationTotal = transferRow
      ? round2(
          transferRow.lines.reduce(
            (s, l) => s + Number(l.quantity) * Number(l.unitCost ?? 0),
            0,
          ),
        )
      : null;

    const updated = await this.prisma.manufactureRetailBranchStockReturn.update({
      where: { id: row.id },
      data: {
        status: 'DISPATCHED',
        stockTransferId: transfer.id,
        valuationTotal,
        approvedBy: userId,
        approvedAt: new Date(),
      },
      include: { retailBranch: { select: { code: true, name: true } } },
    });

    return {
      return: this.mapStockReturn(updated, transferRow ?? transfer),
      transfer: { id: transfer.id, transferNo: transfer.transferNo ?? 'Transfer' },
      message:
        'Return approved — outlet stock reduced. Depot receives when transfer is marked received (stock & valuation updated).',
    };
  }

  async rejectStockReturn(
    tenantId: string,
    returnId: string,
    reason: string,
    userId?: string,
    approverScope: 'manufacturing-hq' | 'child-depot' = 'manufacturing-hq',
  ) {
    const row = await this.prisma.manufactureRetailBranchStockReturn.findFirst({
      where: { id: returnId, tenantId },
      include: { retailBranch: true },
    });
    if (!row) throw new NotFoundException('Stock return not found');
    if (row.status !== 'PENDING') {
      throw new BadRequestException(`Return is already ${row.status}`);
    }

    const legalMap = await this.loadRetailBranchLegalMap(tenantId, [row.retailBranchId]);
    const destLegalEntityId = legalMap.get(row.retailBranchId)?.legalEntityId ?? null;
    const destLegalEntity = destLegalEntityId
      ? await this.prisma.legalEntity.findFirst({
          where: { id: destLegalEntityId, tenantId },
          select: { isPrimary: true },
        })
      : null;
    const isChildTradingEntity = Boolean(destLegalEntity && !destLegalEntity.isPrimary);
    if (approverScope === 'manufacturing-hq' && isChildTradingEntity) {
      throw new BadRequestException('Reject child company returns from the child trade depot desk.');
    }
    if (approverScope === 'child-depot' && !isChildTradingEntity) {
      throw new BadRequestException('Reject primary company returns from manufacturing admin.');
    }

    const updated = await this.prisma.manufactureRetailBranchStockReturn.update({
      where: { id: row.id },
      data: {
        status: 'REJECTED',
        rejectedReason: reason.trim(),
        approvedBy: userId,
        approvedAt: new Date(),
      },
      include: { retailBranch: { select: { code: true, name: true } } },
    });
    return { return: this.mapStockReturn(updated) };
  }

  /** @deprecated Use createStockReturn — returns now require approval before transfer. */
  async createBranchStockReturnTransfer(
    tenantId: string,
    retailBranchId: string,
    dto: { lines: Array<{ variantId: string; quantity: number; productName?: string }>; notes?: string },
    userId?: string,
    permissions?: string[],
  ) {
    return this.createStockReturn(
      tenantId,
      retailBranchId,
      {
        lines: dto.lines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          productName: l.productName,
        })),
        notes: dto.notes,
      },
      userId,
      permissions,
    );
  }

  private mapDayClose(c: {
    id: string;
    retailBranchId: string;
    closeDate: Date;
    status: ManufactureRetailDayCloseStatus;
    billCount: number;
    salesTotal: unknown;
    taxTotal: unknown;
    stockSkuCount: number;
    stockQty: unknown;
    stockValue: unknown;
    returnTransferId: string | null;
    notes: string | null;
    closedAt: Date | null;
  }) {
    return {
      id: c.id,
      retailBranchId: c.retailBranchId,
      closeDate: c.closeDate.toISOString().slice(0, 10),
      status: c.status,
      billCount: c.billCount,
      salesTotal: Number(c.salesTotal),
      taxTotal: Number(c.taxTotal),
      stockSkuCount: c.stockSkuCount,
      stockQty: Number(c.stockQty),
      stockValue: Number(c.stockValue),
      returnTransferId: c.returnTransferId,
      notes: c.notes,
      closedAt: c.closedAt?.toISOString() ?? null,
    };
  }
}
