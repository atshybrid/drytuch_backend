import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufacturePoCategory,
  ManufacturePoStatus,
  ManufactureProductKind,
  ManufactureStockTransferStatus,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingInterCompanyService } from './manufacturing-inter-company.service';
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import { ManufacturingFleetService } from './manufacturing-fleet.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import { ManufacturingHrmAttendanceService } from './manufacturing-hrm-attendance.service';
import { ManufacturingSalesService } from './manufacturing-sales.service';
import type { TenantContext } from '@gumasta/types';
import type { ApproveMfgGatePassExitDto, ScanMfgGatePassDto } from './dto/manufacturing.dto';
import { resolveTradeDepotWarehouse } from './manufacturing-trade-depot-desk.util';
import {
  displayFgBatchNo,
  expandFifoLookupVariantIds,
  listOutletFifoLots,
  mergeOutletLotsByBatchId,
  type OutletFifoLotRow,
} from './manufacturing-sales-fifo.util';
import { warehouseLegalEntityId } from './manufacturing-warehouse-org.util';
import type { ApproveMfgBranchStockRequestDto } from './dto/manufacturing.dto';
import { ManufacturingRetailSaleReturnService } from './manufacturing-retail-sale-return.service';

@Injectable()
export class ManufacturingTradeDepotDeskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly interCompany: ManufacturingInterCompanyService,
    private readonly branchOps: ManufacturingBranchOpsService,
    private readonly treasury: ManufacturingTreasuryService,
    private readonly fleet: ManufacturingFleetService,
    private readonly warehouse: ManufacturingWarehouseService,
    private readonly hrmAtt: ManufacturingHrmAttendanceService,
    private readonly sales: ManufacturingSalesService,
    private readonly retailSaleReturns: ManufacturingRetailSaleReturnService,
  ) {}

  async factoryStockHints(tenantId: string, userId: string, variantIds: string[]) {
    await this.getMyDeskContext(tenantId, userId);
    return this.branchOps.factoryOnHandForCatalogVariants(tenantId, variantIds);
  }

  async listChildGatePasses(
    tenantId: string,
    userId: string,
    status?: string,
    deskOpts?: {
      previewLegalEntityId?: string;
      sessionLegalEntityId?: string;
      permissions?: string[];
    },
  ) {
    const ctx = await this.getMyDeskContext(tenantId, userId, deskOpts);
    await this.warehouse.ensureChildDepotGatePassesForWarehouse(tenantId, ctx.warehouse.id, userId);
    return this.sales.listChildDepotGatePasses(tenantId, ctx.warehouse.id, status);
  }

  async scanChildGatePass(
    ctx: TenantContext,
    dto: ScanMfgGatePassDto,
    userId?: string,
  ) {
    const result = await this.sales.scanGatePass(ctx, dto, userId);
    const passId = (result as { pass?: { id?: string } })?.pass?.id;
    if (passId) {
      try {
        await this.branchOps.afterChildDepotGatePassApproved(ctx.tenantId, passId, userId);
      } catch {
        /* best-effort */
      }
    }
    return result;
  }

  async approveChildGatePassById(
    ctx: TenantContext,
    passId: string,
    dto: ApproveMfgGatePassExitDto,
    userId?: string,
  ) {
    const result = await this.sales.approveGatePassById(ctx, passId, dto, userId);
    try {
      await this.branchOps.afterChildDepotGatePassApproved(ctx.tenantId, passId, userId);
    } catch {
      /* gate saved — depot dispatch is best-effort */
    }
    return result;
  }

  private istToday(): string {
    return new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  }

  async listScopedStockDamages(tenantId: string, userId: string) {
    const { ctx, branchIds } = await this.scopedBranchIds(tenantId, userId);
    const all = await this.branchOps.listStockDamageClaims(tenantId);
    const outletClaims = ((all.claims ?? []) as Array<Record<string, unknown>>).filter((c) =>
      branchIds.includes(String(c.branchId)),
    );

    const retailWh = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, id: { in: branchIds }, warehouseId: { not: null } },
      select: { id: true, code: true, name: true, warehouseId: true },
    });
    const outletWhMap = new Map(
      retailWh.filter((r) => r.warehouseId).map((r) => [r.warehouseId!, r]),
    );
    const warehouseIds = [ctx.warehouse.id, ...outletWhMap.keys()];

    const damageEntries = warehouseIds.length
      ? await this.prisma.stockLedgerEntry.findMany({
          where: {
            tenantId,
            warehouseId: { in: warehouseIds },
            notes: { contains: ':DAMAGE' },
          },
          orderBy: { createdAt: 'desc' },
          take: 80,
          include: {
            tenantProductVariant: {
              include: { tenantProduct: { select: { name: true } } },
            },
          },
        })
      : [];

    const depotLines: Array<{
      entryDate: string;
      productName: string;
      damageQty: number;
      notes: string | null;
    }> = [];
    const outletLines: Array<{
      branchCode: string;
      branchName: string;
      entryDate: string;
      productName: string;
      damageQty: number;
      notes: string | null;
    }> = [];

    for (const e of damageEntries) {
      const qty = Number(e.quantityOut ?? 0);
      if (qty <= 0) continue;
      const productName = e.tenantProductVariant.tenantProduct.name;
      const entryDate = e.entryDate.toISOString().slice(0, 10);
      if (e.warehouseId === ctx.warehouse.id) {
        depotLines.push({
          entryDate,
          productName,
          damageQty: qty,
          notes: e.notes,
        });
      } else {
        const br = outletWhMap.get(e.warehouseId);
        outletLines.push({
          branchCode: br?.code ?? '—',
          branchName: br?.name ?? 'Outlet',
          entryDate,
          productName,
          damageQty: qty,
          notes: e.notes,
        });
      }
    }

    return {
      depot: { warehouseCode: ctx.warehouse.code, warehouseName: ctx.warehouse.name, lines: depotLines },
      outletLedgerDamages: outletLines,
      outletClaims,
    };
  }

  async dashboardSnapshot(
    tenantId: string,
    userId: string,
    viewer: { userId: string; permissions: string[] },
  ) {
    const { ctx, legalEntityId } = await this.scopedBranchIds(tenantId, userId);
    const workDate = this.istToday();

    const [payables, stock, ops, damages, expenses] = await Promise.all([
      this.purchasePayablesSummary(tenantId, userId),
      this.listBranchStockOverview(tenantId, userId),
      this.opsMonitor(tenantId, userId),
      this.listScopedStockDamages(tenantId, userId),
      this.listCompanyExpenses(tenantId, userId, {}, viewer),
    ]);

    const orders = (payables.orders ?? []) as Array<Record<string, unknown>>;
    const billsDue = orders
      .filter((o) => o.plantBillNo && Number(o.plantBillDue ?? 0) > 0)
      .map((o) => ({
        poId: String(o.id),
        poNo: String(o.poNo ?? ''),
        plantBillNo: String(o.plantBillNo),
        plantBillDue: Number(o.plantBillDue),
        plantBillTotal: Number(o.plantBillTotal ?? 0),
        plantBillPaid: Number(o.plantBillPaid ?? 0),
        plantBillDueDate: (o.plantBillDueDate as string | null) ?? null,
        plantBillDaysLeft: (o.plantBillDaysLeft as number | null) ?? null,
      }))
      .sort((a, b) => (a.plantBillDaysLeft ?? 99) - (b.plantBillDaysLeft ?? 99));

    const attendance: Array<{
      retailBranchId: string;
      code: string;
      name: string;
      present: number;
      absent: number;
      onLeave: number;
      staffCount: number;
    }> = [];

    for (const rb of ctx.retailBranches) {
      try {
        const desk = await this.hrmAtt.getRetailBranchAttendanceDesk(tenantId, rb.id, workDate);
        const summary = desk.summary ?? { present: 0, absent: 0, onLeave: 0, total: 0 };
        attendance.push({
          retailBranchId: rb.id,
          code: rb.code,
          name: rb.name,
          present: summary.present ?? 0,
          absent: summary.absent ?? 0,
          onLeave: summary.onLeave ?? 0,
          staffCount: summary.total ?? 0,
        });
      } catch {
        attendance.push({
          retailBranchId: rb.id,
          code: rb.code,
          name: rb.name,
          present: 0,
          absent: 0,
          onLeave: 0,
          staffCount: 0,
        });
      }
    }

    const totalBillDue = billsDue.reduce((s, b) => s + b.plantBillDue, 0);

    return {
      workDate,
      legalEntityId,
      legalEntityName: ctx.legalEntity?.legalName ?? ctx.employee.legalEntityName,
      accounts: {
        billsDue,
        totalBillDue: Math.round(totalBillDue * 100) / 100,
        onOrderValue: payables.onOrderValue,
        openPurchaseOrders: payables.openPurchaseOrders,
        pendingExpenses: expenses.pendingCount ?? expenses.pendingExpenses?.length ?? 0,
      },
      stock,
      damages,
      ops: {
        pendingOdometerCount: ops.pendingOdometerLogs.length,
        recentHygieneCount: ops.recentHygieneLogs.length,
        pendingOdometerLogs: ops.pendingOdometerLogs.slice(0, 10),
        recentHygieneLogs: ops.recentHygieneLogs.slice(0, 10),
      },
      attendance,
      attendanceTotals: {
        present: attendance.reduce((s, b) => s + b.present, 0),
        absent: attendance.reduce((s, b) => s + b.absent, 0),
        onLeave: attendance.reduce((s, b) => s + b.onLeave, 0),
        staff: attendance.reduce((s, b) => s + b.staffCount, 0),
      },
    };
  }

  private async findEmployeeForUser(tenantId: string, userId: string) {
    return this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      include: {
        warehouseAssignments: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
      },
    });
  }

  private async depotWarehouseForLegalEntity(tenantId: string, legalEntityId: string) {
    return this.prisma.warehouse.findFirst({
      where: {
        tenantId,
        legalEntityId,
        deletedAt: null,
        warehouseKind: WarehouseKind.DEPOT,
        status: EntityStatus.ACTIVE,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  private canPreviewChildDesk(permissions?: string[]) {
    const p = permissions ?? [];
    return p.includes('*') || p.includes('manufacture.manage') || p.includes('manufacture.ledger');
  }

  async getMyDeskContext(
    tenantId: string,
    userId: string,
    opts?: {
      previewLegalEntityId?: string;
      sessionLegalEntityId?: string;
      permissions?: string[];
      sessionDisplayName?: string;
    },
  ) {
    const employee = await this.findEmployeeForUser(tenantId, userId);
    const previewId = opts?.previewLegalEntityId?.trim();
    const sessionEntityId = opts?.sessionLegalEntityId?.trim();

    let scopedLegalEntityId = employee?.legalEntityId ?? sessionEntityId ?? null;
    let warehouse =
      employee
        ? await resolveTradeDepotWarehouse(this.prisma, tenantId, employee)
        : sessionEntityId
          ? await this.depotWarehouseForLegalEntity(tenantId, sessionEntityId)
          : null;

    if (previewId) {
      const sameAsSession =
        previewId === sessionEntityId || (employee?.legalEntityId && previewId === employee.legalEntityId);
      if (!sameAsSession && !this.canPreviewChildDesk(opts?.permissions)) {
        throw new BadRequestException('Only accounts or owner can preview another GST company desk');
      }
      if (sameAsSession && !this.canPreviewChildDesk(opts?.permissions)) {
        scopedLegalEntityId = previewId;
        warehouse = await this.depotWarehouseForLegalEntity(tenantId, previewId);
      } else {
        const previewEntity = await this.prisma.legalEntity.findFirst({
          where: { id: previewId, tenantId },
          select: { id: true, legalName: true, isPrimary: true },
        });
        if (!previewEntity) throw new NotFoundException('GST company not found');
        if (previewEntity.isPrimary) {
          throw new BadRequestException('Plant / HQ uses the manufacturing command center, not the child trade desk');
        }
        scopedLegalEntityId = previewEntity.id;
        warehouse = await this.depotWarehouseForLegalEntity(tenantId, previewEntity.id);
      }
    }

    if (!employee && !previewId && !sessionEntityId) {
      throw new NotFoundException(
        'Employee profile not found for this login. Create an HRM employee with child company + login, or open this desk from Setup → GST companies.',
      );
    }

    if (!warehouse) {
      throw new BadRequestException(
        previewId || scopedLegalEntityId
          ? 'No depot warehouse for this child company. Save the company again from Setup → GST companies or check provisioning completed.'
          : 'No company depot found. Use a child-company login, or open trade desk from Setup → GST companies after creating the child unit.',
      );
    }

    const legalEntity = scopedLegalEntityId
      ? await this.prisma.legalEntity.findFirst({
          where: { id: scopedLegalEntityId, tenantId },
          select: { id: true, legalName: true, isPrimary: true },
        })
      : null;

    const identityBranchIds = scopedLegalEntityId
      ? (
          await this.prisma.branch.findMany({
            where: { tenantId, legalEntityId: scopedLegalEntityId, deletedAt: null },
            select: { id: true },
          })
        ).map((b) => b.id)
      : [];
    const retailBranches = identityBranchIds.length
      ? await this.prisma.manufactureRetailBranch.findMany({
          where: {
            tenantId,
            status: 'ACTIVE',
            branchId: { in: identityBranchIds },
          },
          select: { id: true, code: true, name: true },
          orderBy: { name: 'asc' },
        })
      : [];

    const pendingBranchRequests = await this.prisma.manufactureRetailBranchStockRequest.count({
      where: {
        tenantId,
        status: 'PENDING',
        ...(retailBranches.length
          ? { retailBranchId: { in: retailBranches.map((b) => b.id) } }
          : {}),
      },
    });

    const pendingBranchStockReturns = retailBranches.length
      ? await this.prisma.manufactureRetailBranchStockReturn.count({
          where: {
            tenantId,
            status: 'PENDING',
            retailBranchId: { in: retailBranches.map((b) => b.id) },
          },
        })
      : 0;

    const transferPending = await this.prisma.manufactureStockTransfer.count({
      where: {
        tenantId,
        status: {
          in: [
            ManufactureStockTransferStatus.DRAFT,
            ManufactureStockTransferStatus.APPROVED,
            ManufactureStockTransferStatus.DISPATCHED,
          ],
        },
        OR: [{ fromWarehouseId: warehouse.id }, { toWarehouseId: warehouse.id }],
      },
    });

    const incomingToReceive = await this.prisma.manufactureStockTransfer.count({
      where: {
        tenantId,
        toWarehouseId: warehouse.id,
        status: {
          in: [
            ManufactureStockTransferStatus.DISPATCHED,
            ManufactureStockTransferStatus.IN_TRANSIT,
          ],
        },
      },
    });

    const openIcBuyer = scopedLegalEntityId
      ? await this.prisma.manufacturePurchaseOrder.count({
          where: {
            tenantId,
            poCategory: ManufacturePoCategory.INTER_COMPANY,
            buyerLegalEntityId: scopedLegalEntityId,
            status: {
              in: [
                ManufacturePoStatus.DRAFT,
                ManufacturePoStatus.APPROVED,
                ManufacturePoStatus.PARTIAL,
              ],
            },
          },
        })
      : 0;

    const skuRows = await this.prisma.stockBalance.count({
      where: { tenantId, warehouseId: warehouse.id, quantityOnHand: { gt: 0 } },
    });

    // Outlet requests already approved but still waiting on plant dispatch (IC-PO open, no transfer yet).
    const awaitingFactoryRequests = retailBranches.length
      ? await this.prisma.manufactureRetailBranchStockRequest.count({
          where: {
            tenantId,
            status: 'APPROVED',
            stockTransferId: null,
            retailBranchId: { in: retailBranches.map((b) => b.id) },
          },
        })
      : 0;

    const brandSkuCount = scopedLegalEntityId
      ? await this.prisma.tenantProductVariant.count({
          where: {
            tenantId,
            deletedAt: null,
            tenantProduct: {
              deletedAt: null,
              tenantBrand: { legalEntityId: scopedLegalEntityId, status: EntityStatus.ACTIVE },
            },
          },
        })
      : 0;

    const displayName =
      employee?.fullName?.trim() ||
      opts?.sessionDisplayName?.trim() ||
      legalEntity?.legalName ||
      'Company admin';

    return {
      employee: {
        id: employee?.id ?? userId,
        fullName: displayName,
        employeeCode: employee?.employeeCode ?? null,
        legalEntityId: scopedLegalEntityId,
        legalEntityName: legalEntity?.legalName ?? null,
      },
      warehouse: { id: warehouse.id, name: warehouse.name, code: warehouse.code },
      legalEntity: legalEntity
        ? { id: legalEntity.id, legalName: legalEntity.legalName, isPrimary: legalEntity.isPrimary }
        : null,
      retailBranches,
      summary: {
        skuWithStock: skuRows,
        pendingBranchStockRequests: pendingBranchRequests,
        pendingBranchStockReturns,
        openTransfers: transferPending,
        openInterCompanyOrders: openIcBuyer,
        awaitingFactoryRequests,
        brandSkuCount,
        incomingToReceive,
      },
    };
  }

  async getOutletStock(tenantId: string, userId: string, retailBranchId: string) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    if (!branchIds.includes(retailBranchId)) {
      throw new ForbiddenException('This outlet is outside your child company');
    }
    return this.branchOps.getBranchStock(tenantId, retailBranchId);
  }

  async listDepotStock(tenantId: string, userId: string, kind = ManufactureProductKind.FINISHED_GOOD) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const balances = await this.prisma.stockBalance.findMany({
      where: {
        tenantId,
        warehouseId: ctx.warehouse.id,
        quantityOnHand: { gt: 0 },
      },
      include: {
        tenantProductVariant: {
          include: {
            tenantProduct: {
              select: { name: true, code: true },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const profiles = balances.length
      ? await this.prisma.manufactureProductProfile.findMany({
          where: { tenantId, tenantProductId: { in: balances.map((b) => b.tenantProductVariant.tenantProductId) } },
        })
      : [];
    const profileByProduct = new Map(profiles.map((p) => [p.tenantProductId, p]));

    const filtered = balances.filter((b) => {
      const profile = profileByProduct.get(b.tenantProductVariant.tenantProductId);
      if (!profile) return kind === ManufactureProductKind.FINISHED_GOOD;
      return profile.productKind === kind;
    });

    const variantIds = filtered.map((b) => b.tenantProductVariantId);
    const expanded = variantIds.length
      ? await expandFifoLookupVariantIds(this.prisma, tenantId, variantIds)
      : null;
    const lotMap =
      expanded && expanded.queryIds.length
        ? await listOutletFifoLots(this.prisma, tenantId, ctx.warehouse.id, expanded.queryIds)
        : new Map();

    const items = filtered.map((b) => {
      const code = b.tenantProductVariant.tenantProduct.code;
      const rawName = b.tenantProductVariant.tenantProduct.name;
      const productName = this.cleanTradeProductDisplayName(rawName, code);
      const relatedIds = expanded?.idsForRequested(b.tenantProductVariantId) ?? [b.tenantProductVariantId];
      const lots = mergeOutletLotsByBatchId(
        relatedIds.flatMap((id) => lotMap.get(id) ?? []),
      ).map((lot: OutletFifoLotRow) => ({
        productionBatchId: lot.productionBatchId,
        batchNo: displayFgBatchNo(lot.batchNo),
        lotNo: lot.lotNo,
        expiryDate: lot.expiryDate,
        quantityRemaining: lot.quantityRemaining,
      }));
      return {
        variantId: b.tenantProductVariantId,
        productName,
        productNameRaw: rawName,
        variantName: b.tenantProductVariant.variantName,
        sku: b.tenantProductVariant.sku ?? code,
        quantity: Number(b.quantityOnHand),
        batches: lots,
      };
    });

    return { warehouse: ctx.warehouse, items };
  }

  private cleanTradeProductDisplayName(name: string, productCode?: string | null): string {
    let n = name.trim();
    const code = productCode?.trim();
    if (code) {
      const upperName = n.toUpperCase();
      const upperCode = code.toUpperCase();
      if (upperName.startsWith(upperCode)) {
        n = n.slice(code.length).replace(/^[\s\-–—:]+/, '').trim();
      }
    }
    if (/^FG-[A-Z0-9]+-/i.test(n)) {
      n = n.replace(/^FG-[A-Z0-9]+-/i, '').trim();
    }
    return n || name.trim();
  }

  async listRetailBranches(tenantId: string, userId: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    return { branches: ctx.retailBranches };
  }

  async createFactoryReplenishmentPo(
    tenantId: string,
    userId: string,
    dto: {
      lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
      notes?: string;
    },
  ) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const buyerLegalEntityId = ctx.legalEntity?.id ?? ctx.employee.legalEntityId;
    if (!buyerLegalEntityId) {
      throw new BadRequestException('Employee must be linked to a child company legal entity');
    }
    if (ctx.legalEntity?.isPrimary) {
      throw new BadRequestException('Factory replenishment PO is for child trading companies only');
    }
    if (!dto.lines?.length) throw new BadRequestException('Add at least one line');

    const result = await this.interCompany.createPurchaseOrder(
      tenantId,
      {
        buyerLegalEntityId,
        deliverWarehouseId: ctx.warehouse.id,
        lines: dto.lines,
        notes: dto.notes?.trim() || 'Depot stock admin — factory replenishment',
        autoApprove: true,
      },
      userId,
    );

    return {
      purchaseOrder: result.purchaseOrder,
      deliverWarehouse: ctx.warehouse,
      ...(result.duplicate
        ? { duplicate: true as const, message: result.message ?? 'Duplicate factory PO — existing order reused' }
        : {}),
    };
  }

  async listInterCompanyOrders(tenantId: string, userId: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const buyerLegalEntityId = ctx.legalEntity?.id ?? ctx.employee.legalEntityId;
    if (!buyerLegalEntityId) return { orders: [] };
    const result = await this.interCompany.listPurchaseOrders(tenantId, {
      role: 'buyer',
      legalEntityId: buyerLegalEntityId,
    });
    const purchaseOrders =
      (result as { purchaseOrders?: unknown[] }).purchaseOrders ??
      (result as { orders?: unknown[] }).orders ??
      [];
    return { orders: purchaseOrders };
  }

  async purchasePayablesSummary(tenantId: string, userId: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const buyerLegalEntityId = ctx.legalEntity?.id ?? ctx.employee?.legalEntityId;
    if (buyerLegalEntityId) {
      await this.interCompany.reconcileOpenIcPosFromInternalBills(tenantId, buyerLegalEntityId);
      await this.interCompany.syncIcPosFromOrphanInternalBills(
        tenantId,
        buyerLegalEntityId,
        ctx.warehouse.id,
        userId,
      );
    }
    await this.interCompany.reconcileIcPosFromReceivedTransfers(tenantId, ctx.warehouse.id);

    const { orders } = await this.listInterCompanyOrders(tenantId, userId);
    const list = (orders as Array<{
      id: string;
      poNo: string;
      status: string;
      warehouseId: string;
      buyerLegalEntityId?: string | null;
      totalAmount: number;
      orderDate: string;
      notes?: string | null;
      lines?: Array<{
        variantId?: string;
        quantityOrdered: number;
        quantityReceived: number;
        rate: number;
      }>;
    }>) ?? [];

    for (const po of list) {
      await this.ensurePlantDeliveryTransferForIcPo(tenantId, userId, {
        id: po.id,
        poNo: po.poNo,
        warehouseId: po.warehouseId,
        orderDate: po.orderDate,
        notes: po.notes,
        lines: (po.lines ?? [])
          .map((l) => ({ variantId: l.variantId ?? '' }))
          .filter((l) => l.variantId),
      });
    }

    const transferMetaByPo = await this.interCompany.attachLinkedTransferMeta(
      tenantId,
      list.map((o) => ({
        poNo: o.poNo,
        warehouseId: o.warehouseId,
        orderDate: o.orderDate,
        lines: (o.lines ?? [])
          .map((l) => ({
            variantId: l.variantId ?? '',
            quantityOrdered: l.quantityOrdered,
          }))
          .filter((l) => l.variantId),
      })),
    );
    const billHints = await this.interCompany.attachPlantInternalBills(
      tenantId,
      list.map((o) => ({
        poNo: o.poNo,
        buyerLegalEntityId: o.buyerLegalEntityId,
        orderDate: o.orderDate,
        lines: (o.lines ?? [])
          .map((l) => ({
            variantId: l.variantId ?? '',
            quantityOrdered: l.quantityOrdered,
          }))
          .filter((l) => l.variantId),
      })),
    );
    for (const po of list) {
      const tm = transferMetaByPo.get(po.poNo);
      if (tm) {
        (po as { linkedTransferStatus?: string }).linkedTransferStatus = tm.status;
        (po as { linkedTransferId?: string }).linkedTransferId = tm.id;
        (po as { linkedTransferNo?: string }).linkedTransferNo = tm.transferNo;
      }
      const bill = billHints.get(po.poNo);
      if (bill?.plantBilled) {
        (po as { plantBilled?: boolean; plantBillNo?: string }).plantBilled = true;
        if (bill.plantBillNo) (po as { plantBillNo?: string }).plantBillNo = bill.plantBillNo;
      }
      if (!(po as { plantBillNo?: string }).plantBillNo && po.notes) {
        const m = po.notes.match(/Plant sale (SB-\d{4}-\d+)/i);
        if (m?.[1]) (po as { plantBillNo?: string }).plantBillNo = m[1];
      }
    }

    const plantBillNos = [
      ...new Set(
        list
          .map((po) => (po as { plantBillNo?: string }).plantBillNo)
          .filter((n): n is string => Boolean(n)),
      ),
    ];
    if (plantBillNos.length) {
      const payBills = await this.prisma.manufactureSupplyBill.findMany({
        where: { tenantId, billNo: { in: plantBillNos } },
        select: {
          id: true,
          billNo: true,
          billDate: true,
          grandTotal: true,
          amountPaid: true,
          balanceDue: true,
          dueDate: true,
          status: true,
          paymentMode: true,
          gatePass: { select: { passNo: true, status: true } },
        },
      });
      const byNo = new Map(payBills.map((b) => [b.billNo, b]));
      for (const b of payBills) {
        try {
          await this.warehouse.dispatchIcPoPlantDeliveryForBill(
            tenantId,
            b.id,
            userId,
            this.interCompany,
          );
        } catch {
          /* best-effort */
        }
      }
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (const po of list) {
        const no = (po as { plantBillNo?: string }).plantBillNo;
        if (!no) continue;
        const b = byNo.get(no);
        if (!b) continue;
        const due = b.dueDate ? new Date(b.dueDate) : null;
        if (due) due.setHours(0, 0, 0, 0);
        (po as Record<string, unknown>).plantBillDate = b.billDate.toISOString().slice(0, 10);
        (po as Record<string, unknown>).plantBillTotal = Number(b.grandTotal);
        (po as Record<string, unknown>).plantBillPaid = Number(b.amountPaid);
        (po as Record<string, unknown>).plantBillDue = Number(b.balanceDue);
        (po as Record<string, unknown>).plantBillStatus = b.status;
        (po as Record<string, unknown>).plantBillDueDate = due?.toISOString().slice(0, 10) ?? null;
        (po as Record<string, unknown>).plantBillPaymentMode = b.paymentMode;
        (po as Record<string, unknown>).plantBillDaysLeft =
          due != null ? Math.ceil((due.getTime() - today.getTime()) / 86400000) : null;
        const gp = (b as { gatePass?: { passNo: string; status: string } | null }).gatePass;
        if (gp?.passNo) {
          (po as Record<string, unknown>).plantGatePassNo = gp.passNo;
          (po as Record<string, unknown>).plantGatePassStatus = gp.status;
        }
      }
    }

    for (const po of list) {
      const billNo = (po as { plantBillNo?: string }).plantBillNo;
      if (billNo) {
        try {
          const repair = await this.interCompany.repairIcPoReceiptBeforeBillTransferReceived(
            tenantId,
            po.id,
            billNo,
            po.warehouseId,
          );
          if (repair.repaired) {
            po.status = 'APPROVED';
            for (const l of po.lines ?? []) {
              l.quantityReceived = 0;
            }
          }
        } catch {
          /* best-effort */
        }
        const billTransfer = await this.prisma.manufactureStockTransfer.findFirst({
          where: {
            tenantId,
            toWarehouseId: po.warehouseId,
            status: { not: ManufactureStockTransferStatus.CANCELLED },
            notes: { contains: billNo, mode: 'insensitive' },
          },
          select: { id: true, transferNo: true, status: true },
          orderBy: { updatedAt: 'desc' },
        });
        if (billTransfer) {
          (po as { linkedTransferStatus?: string }).linkedTransferStatus = billTransfer.status;
          (po as { linkedTransferId?: string }).linkedTransferId = billTransfer.id;
          (po as { linkedTransferNo?: string }).linkedTransferNo = billTransfer.transferNo;
        }
      }
      const st = (po as { linkedTransferStatus?: string }).linkedTransferStatus;
      (po as Record<string, unknown>).canConfirmInward = Boolean(
        st && ['DISPATCHED', 'IN_TRANSIT'].includes(st),
      );
    }

    let onOrderValue = 0;
    let receivedPayable = 0;
    let openPoCount = 0;

    for (const po of list) {
      const lines = po.lines ?? [];
      let poOrdered = 0;
      let poReceived = 0;
      for (const l of lines) {
        poOrdered += l.quantityOrdered * l.rate;
        poReceived += l.quantityReceived * l.rate;
      }
      if (!lines.length) {
        poOrdered = Number(po.totalAmount ?? 0);
      }
      const st = String(po.status ?? '');
      if (st === 'APPROVED' || st === 'PARTIAL' || st === 'DRAFT') {
        openPoCount += 1;
        onOrderValue += Math.max(poOrdered - poReceived, 0);
      }
      receivedPayable += poReceived;
    }

    return {
      currency: 'INR',
      openPurchaseOrders: openPoCount,
      onOrderValue: Math.round(onOrderValue * 100) / 100,
      receivedPayable: Math.round(receivedPayable * 100) / 100,
      orders: list,
    };
  }

  async listBranchStockOverview(tenantId: string, userId: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const depotBalances = await this.prisma.stockBalance.findMany({
      where: { tenantId, warehouseId: ctx.warehouse.id, quantityOnHand: { gt: 0 } },
      select: { quantityOnHand: true },
    });
    const depotSku = depotBalances.length;
    const depotQty = depotBalances.reduce((s, b) => s + Number(b.quantityOnHand), 0);

    const retailRows = await this.prisma.manufactureRetailBranch.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        id: { in: ctx.retailBranches.map((b) => b.id) },
      },
      select: { id: true, code: true, name: true, warehouseId: true },
    });

    const branches: Array<{
      branchId: string;
      code: string;
      name: string;
      skuCount: number;
      totalQty: number;
      hasGodown: boolean;
    }> = [];

    for (const rb of retailRows) {
      if (!rb.warehouseId) {
        branches.push({
          branchId: rb.id,
          code: rb.code,
          name: rb.name,
          skuCount: 0,
          totalQty: 0,
          hasGodown: false,
        });
        continue;
      }
      const balances = await this.prisma.stockBalance.findMany({
        where: { tenantId, warehouseId: rb.warehouseId, quantityOnHand: { gt: 0 } },
        select: { quantityOnHand: true },
      });
      branches.push({
        branchId: rb.id,
        code: rb.code,
        name: rb.name,
        skuCount: balances.length,
        totalQty: balances.reduce((s, b) => s + Number(b.quantityOnHand), 0),
        hasGodown: true,
      });
    }

    return {
      depot: {
        warehouseId: ctx.warehouse.id,
        code: ctx.warehouse.code,
        name: ctx.warehouse.name,
        skuCount: depotSku,
        totalQty: depotQty,
      },
      branches,
      totals: {
        outlets: branches.length,
        outletsWithStock: branches.filter((b) => b.totalQty > 0).length,
        combinedSku: depotSku + branches.reduce((s, b) => s + b.skuCount, 0),
      },
    };
  }

  private plantBillNoFromPo(po: { notes?: string | null; plantBillNo?: string }) {
    if (po.plantBillNo) return po.plantBillNo;
    const m = po.notes?.match(/Plant sale (SB-\d{4}-\d+)/gi);
    if (!m?.length) return null;
    return m[m.length - 1]!.replace(/^Plant sale\s+/i, '');
  }

  private plantBillNosFromPo(po: { notes?: string | null; plantBillNo?: string }) {
    const nos = new Set<string>();
    if (po.plantBillNo) nos.add(po.plantBillNo);
    const matches = po.notes?.match(/Plant sale (SB-\d{4}-\d+)/gi) ?? [];
    for (const hit of matches) {
      const no = hit.replace(/^Plant sale\s+/i, '').trim();
      if (no) nos.add(no);
    }
    return [...nos];
  }

  /** Outlet-request IC-POs deliver to branch godown; depot desk user must still confirm inward. */
  private async assertChildCanReceiveIcPo(
    tenantId: string,
    ctx: {
      warehouse: { id: string };
      legalEntity?: { id: string } | null;
      employee: { legalEntityId: string | null };
    },
    po: { warehouseId: string; buyerLegalEntityId?: string | null },
  ) {
    const buyerId = po.buyerLegalEntityId ?? ctx.legalEntity?.id ?? ctx.employee.legalEntityId;
    if (!buyerId) {
      throw new ForbiddenException('Child company login required to confirm inward');
    }
    if (po.warehouseId === ctx.warehouse.id) return;

    const deliverWh = await this.prisma.warehouse.findFirst({
      where: { id: po.warehouseId, tenantId, deletedAt: null },
      select: { legalEntityId: true, branch: { select: { legalEntityId: true } } },
    });
    if (!deliverWh) {
      throw new ForbiddenException('Delivery warehouse for this PO was not found');
    }
    if (warehouseLegalEntityId(deliverWh) !== buyerId) {
      throw new ForbiddenException('This PO is not for your company');
    }
  }

  private async icPoGateExitApprovedBills(
    tenantId: string,
    purchaseOrder: { poNo: string; notes?: string | null; plantBillNo?: string },
  ) {
    const billNos = this.plantBillNosFromPo(purchaseOrder);
    return this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        saleChannel: 'INTERNAL',
        gatePass: { status: 'EXIT_APPROVED' },
        OR: [
          { notes: { contains: purchaseOrder.poNo, mode: 'insensitive' } },
          ...(billNos.length ? [{ billNo: { in: billNos } }] : []),
        ],
      },
      select: { billNo: true, gatePass: { select: { status: true } } },
      orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
      take: 8,
    });
  }

  /**
   * Internal plant sale (SB-…) can exist without the hidden factory→depot transfer when the bill
   * was linked later via reconcile. Backfill transfer + dispatch after gate exit.
   */
  private async ensurePlantDeliveryTransferForIcPo(
    tenantId: string,
    userId: string | undefined,
    purchaseOrder: {
      id: string;
      poNo: string;
      warehouseId: string;
      orderDate?: string;
      notes?: string | null;
      lines?: Array<{ variantId: string }>;
    },
  ) {
    const plantBillNo = this.plantBillNoFromPo(purchaseOrder);
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        saleChannel: 'INTERNAL',
        OR: [
          ...(plantBillNo ? [{ billNo: plantBillNo }] : []),
          { notes: { contains: purchaseOrder.poNo, mode: 'insensitive' } },
        ],
      },
      include: { gatePass: true },
      orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
      take: 8,
    });

    if (!bills.length) return;

    for (const bill of bills) {
      try {
        await this.warehouse.ensureIcPoPlantDeliveryTransferForPo(
          tenantId,
          purchaseOrder.id,
          bill.id,
          userId,
        );
      } catch {
        /* best-effort — missing factory stock etc. */
      }
    }

    for (const bill of bills) {
      if (bill.gatePass?.status !== 'EXIT_APPROVED') continue;
      try {
        await this.warehouse.tryDispatchIcPoPlantDeliveryAfterGateExit(
          tenantId,
          { notes: bill.notes },
          userId,
          this.interCompany,
        );
      } catch {
        /* best-effort */
      }
    }
  }

  private async findIcPoDeliveryTransfer(
    tenantId: string,
    purchaseOrder: { id: string; poNo: string; warehouseId: string },
  ) {
    const open = await this.prisma.manufactureStockTransfer.findFirst({
      where: {
        tenantId,
        toWarehouseId: purchaseOrder.warehouseId,
        status: {
          in: [
            ManufactureStockTransferStatus.DISPATCHED,
            ManufactureStockTransferStatus.IN_TRANSIT,
          ],
        },
        notes: { contains: purchaseOrder.poNo, mode: 'insensitive' },
      },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, transferNo: true, status: true },
    });
    if (open) return open;
    return this.prisma.manufactureStockTransfer.findFirst({
      where: {
        tenantId,
        toWarehouseId: purchaseOrder.warehouseId,
        notes: { contains: purchaseOrder.poNo, mode: 'insensitive' },
        status: { not: ManufactureStockTransferStatus.CANCELLED },
      },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, transferNo: true, status: true },
    });
  }

  private plantDispatchedForInward(status: string) {
    return (
      status === ManufactureStockTransferStatus.DISPATCHED ||
      status === ManufactureStockTransferStatus.IN_TRANSIT
    );
  }

  private inwardStatusHint(status?: string | null) {
    if (!status) return 'Factory has not created a stock transfer yet.';
    if (status === ManufactureStockTransferStatus.DRAFT) {
      return 'Factory dispatch pending — transfer is still draft at plant.';
    }
    if (status === ManufactureStockTransferStatus.APPROVED) {
      return 'Factory dispatch pending — transfer approved but not dispatched.';
    }
    if (status === ManufactureStockTransferStatus.RECEIVED) {
      return 'Already received into depot.';
    }
    if (this.plantDispatchedForInward(status)) {
      return 'Goods dispatched — enter received qty in pieces (pcs).';
    }
    return `Transfer status: ${status}`;
  }

  private async loadPlantBillLines(tenantId: string, plantBillNo: string) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { tenantId, billNo: plantBillNo },
      include: {
        lines: {
          select: {
            id: true,
            tenantProductVariantId: true,
            productName: true,
            quantity: true,
            uom: true,
            sortOrder: true,
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return bill?.lines ?? [];
  }

  private async mapIcPoTransferReceiveContext(
    tenantId: string,
    transferId: string,
    plantBillNo?: string | null,
  ) {
    const { transfer } = await this.warehouse.getTransfer(tenantId, transferId);
    const fromWh = await this.prisma.warehouse.findFirst({
      where: { id: transfer.fromWarehouseId, tenantId },
      select: { name: true, code: true },
    });

    const billLines = plantBillNo ? await this.loadPlantBillLines(tenantId, plantBillNo) : [];
    const variantNames = new Map<string, string>();

    const merged = new Map<
      string,
      { variantId: string; productName: string; dispatchedQty: number; qtyHint: string }
    >();

    for (const l of transfer.lines ?? []) {
      const row = l as {
        tenantProductVariantId?: string;
        variantId?: string;
        productName?: string;
        variantName?: string;
        quantity?: unknown;
      };
      const variantId = row.tenantProductVariantId ?? row.variantId ?? '';
      if (!variantId) continue;
      const billingQty = Number(row.quantity ?? 0);
      /** Transfer lines for IC-PO plant delivery are already stock pcs (see createIcPoPlantDeliveryTransfer). */
      const stockQty = billingQty;
      const name = row.productName ?? row.variantName ?? 'Product';
      variantNames.set(variantId, name);
      const prev = merged.get(variantId);
      if (prev) {
        prev.dispatchedQty = Math.round((prev.dispatchedQty + stockQty) * 100) / 100;
      } else {
        merged.set(variantId, {
          variantId,
          productName: name,
          dispatchedQty: stockQty,
          qtyHint: '',
        });
      }
    }

    if (billLines.length) {
      for (const bl of billLines) {
        const vid = bl.tenantProductVariantId;
        const row = merged.get(vid);
        if (!row) continue;
        const part = `${bl.quantity} ${bl.uom ?? 'PCS'}`;
        row.qtyHint = row.qtyHint ? `${row.qtyHint} + ${part}` : part;
      }
    }

    const canConfirmInward = this.plantDispatchedForInward(transfer.status);

    return {
      id: transfer.id,
      transferNo: transfer.transferNo,
      status: transfer.status,
      canConfirmInward,
      statusHint: this.inwardStatusHint(transfer.status),
      fromWarehouse: fromWh,
      lines: [...merged.values()].map((r) => ({
        variantId: r.variantId,
        productName: r.productName,
        dispatchedQty: r.dispatchedQty,
        qtyHint: r.qtyHint || undefined,
      })),
    };
  }

  private linkedTransferForPo(
    purchaseOrder: {
      poNo: string;
      warehouseId: string;
      orderDate?: string;
      lines?: Array<{ variantId: string }>;
    },
    meta: Map<string, { id: string; transferNo: string; status: string }>,
  ) {
    return meta.get(purchaseOrder.poNo) ?? null;
  }

  async getIcPoReceiveContext(tenantId: string, userId: string, poId: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const { purchaseOrder } = await this.interCompany.getPurchaseOrder(tenantId, poId);
    await this.assertChildCanReceiveIcPo(tenantId, ctx, purchaseOrder);

    await this.ensurePlantDeliveryTransferForIcPo(tenantId, userId, {
      id: purchaseOrder.id,
      poNo: purchaseOrder.poNo,
      warehouseId: purchaseOrder.warehouseId,
      orderDate: purchaseOrder.orderDate,
      notes: purchaseOrder.notes,
      lines: (purchaseOrder.lines ?? []).map((l) => ({ variantId: l.variantId })),
    });

    const meta = await this.interCompany.attachLinkedTransferMeta(tenantId, [
      {
        poNo: purchaseOrder.poNo,
        warehouseId: purchaseOrder.warehouseId,
        orderDate: purchaseOrder.orderDate,
        lines: (purchaseOrder.lines ?? []).map((l) => ({ variantId: l.variantId })),
      },
    ]);
    let link = this.linkedTransferForPo(purchaseOrder, meta);
    if (!link) {
      const direct = await this.findIcPoDeliveryTransfer(tenantId, purchaseOrder);
      if (direct) {
        link = { id: direct.id, transferNo: direct.transferNo, status: direct.status };
      }
    }
    if (!link) {
      const gateBills = await this.icPoGateExitApprovedBills(tenantId, purchaseOrder);
      return {
        purchaseOrder,
        transfer: null,
        gateExitApproved: gateBills.length > 0,
        plantBillNos: gateBills.map((b) => b.billNo),
        message:
          gateBills.length > 0
            ? 'Gate exit is done — delivery to your depot is syncing. Wait a moment and tap Refresh, or contact plant if this persists.'
            : 'Waiting for factory bill and gate exit before you can confirm inward.',
      };
    }

    const plantBillNo =
      (purchaseOrder as { plantBillNo?: string }).plantBillNo ??
      this.plantBillNoFromPo(purchaseOrder);
    const transfer = await this.mapIcPoTransferReceiveContext(
      tenantId,
      link.id,
      plantBillNo,
    );
    return { purchaseOrder, transfer, gateExitApproved: true };
  }

  async receiveIcPoAtDepot(
    tenantId: string,
    userId: string,
    poId: string,
    body: {
      lines: Array<{
        variantId: string;
        receivedQty: number;
        damageQty?: number;
        damageNote?: string;
      }>;
      notes?: string;
    },
  ) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const { purchaseOrder } = await this.interCompany.getPurchaseOrder(tenantId, poId);
    await this.assertChildCanReceiveIcPo(tenantId, ctx, purchaseOrder);

    await this.ensurePlantDeliveryTransferForIcPo(tenantId, userId, {
      id: purchaseOrder.id,
      poNo: purchaseOrder.poNo,
      warehouseId: purchaseOrder.warehouseId,
      orderDate: purchaseOrder.orderDate,
      notes: purchaseOrder.notes,
      lines: (purchaseOrder.lines ?? []).map((l) => ({ variantId: l.variantId })),
    });

    const meta = await this.interCompany.attachLinkedTransferMeta(tenantId, [
      {
        poNo: purchaseOrder.poNo,
        warehouseId: purchaseOrder.warehouseId,
        orderDate: purchaseOrder.orderDate,
        lines: (purchaseOrder.lines ?? []).map((l) => ({ variantId: l.variantId })),
      },
    ]);
    let link = this.linkedTransferForPo(purchaseOrder, meta);
    if (!link) {
      const direct = await this.findIcPoDeliveryTransfer(tenantId, purchaseOrder);
      if (direct) {
        link = { id: direct.id, transferNo: direct.transferNo, status: direct.status };
      }
    }
    if (!link) {
      throw new BadRequestException(
        'No stock transfer from factory yet. Ask plant to dispatch (step 3) after internal sale.',
      );
    }

    const { transfer } = await this.warehouse.getTransfer(tenantId, link.id);
    if (transfer.status === ManufactureStockTransferStatus.RECEIVED) {
      throw new BadRequestException('This delivery is already received into depot stock');
    }
    if (!this.plantDispatchedForInward(transfer.status)) {
      const plantBillNoEarly =
        (purchaseOrder as { plantBillNo?: string }).plantBillNo ??
        this.plantBillNoFromPo(purchaseOrder);
      if (plantBillNoEarly) {
        const bill = await this.prisma.manufactureSupplyBill.findFirst({
          where: { tenantId, billNo: plantBillNoEarly },
          include: { gatePass: true },
        });
        if (bill?.gatePass?.status === 'EXIT_APPROVED') {
          await this.warehouse.tryDispatchIcPoPlantDeliveryAfterGateExit(
            tenantId,
            { notes: bill.notes },
            userId,
            this.interCompany,
          );
        }
      }
      const refreshed = await this.warehouse.getTransfer(tenantId, link.id);
      if (!this.plantDispatchedForInward(refreshed.transfer.status)) {
        throw new BadRequestException(this.inwardStatusHint(refreshed.transfer.status));
      }
    }

    const plantBillNo =
      (purchaseOrder as { plantBillNo?: string }).plantBillNo ??
      this.plantBillNoFromPo(purchaseOrder);

    await this.warehouse.receiveTransfer(tenantId, link.id, userId, {
      lines: body.lines,
      notes: body.notes?.trim() || `IC-PO ${purchaseOrder.poNo} — depot inward`,
      icPoPlantBillNo: plantBillNo ?? undefined,
    });

    const sourceRequestId = purchaseOrder.sourceStockRequestId;
    if (sourceRequestId) {
      try {
        await this.branchOps.tryFulfillApprovedStockRequestFromDepot(
          tenantId,
          sourceRequestId,
          userId,
        );
      } catch {
        /* inward ok — outlet dispatch may need manual retry */
      }
    }

    const updated = await this.interCompany.getPurchaseOrder(tenantId, poId);
    return {
      purchaseOrder: updated.purchaseOrder,
      message: 'Purchase inward recorded — depot stock updated',
    };
  }

  async listDepotTransfers(tenantId: string, userId: string, status?: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const rows = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        OR: [{ fromWarehouseId: ctx.warehouse.id }, { toWarehouseId: ctx.warehouse.id }],
        ...(status ? { status: status as ManufactureStockTransferStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const whIds = [...new Set(rows.flatMap((r) => [r.fromWarehouseId, r.toWarehouseId]))];
    const warehouses = whIds.length
      ? await this.prisma.warehouse.findMany({
          where: { tenantId, id: { in: whIds } },
          select: { id: true, name: true, code: true, warehouseKind: true },
        })
      : [];
    const whMap = new Map(warehouses.map((w) => [w.id, w]));
    const transfers = rows.map((r) => ({
      ...r,
      fromWarehouse: whMap.get(r.fromWarehouseId) ?? null,
      toWarehouse: whMap.get(r.toWarehouseId) ?? null,
    }));
    return { transfers };
  }

  private async scopedBranchIds(tenantId: string, userId: string) {
    const ctx = await this.getMyDeskContext(tenantId, userId);
    const ids = ctx.retailBranches.map((b) => b.id);
    const legalEntityId = ctx.legalEntity?.id ?? ctx.employee.legalEntityId ?? null;
    return { ctx, branchIds: ids, legalEntityId };
  }

  private async assertStockRequestInScope(tenantId: string, userId: string, requestId: string) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    const req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId },
    });
    if (!req) throw new NotFoundException('Stock request not found');
    if (!branchIds.includes(req.retailBranchId)) {
      throw new ForbiddenException('This stock request is outside your child company outlets');
    }
    return req;
  }

  async listBranchStockRequests(tenantId: string, userId: string, status?: string) {
    const { legalEntityId, branchIds } = await this.scopedBranchIds(tenantId, userId);
    if (!legalEntityId) return { requests: [] };
    if (branchIds.length) {
      await this.interCompany.syncBranchStockRequestsFromIcPoPlantTransfers(tenantId, {
        retailBranchIds: branchIds,
      });
    }
    return this.branchOps.listStockRequests(tenantId, undefined, status, legalEntityId);
  }

  async approveBranchStockRequest(
    tenantId: string,
    userId: string,
    requestId: string,
    dto?: ApproveMfgBranchStockRequestDto,
  ) {
    await this.assertStockRequestInScope(tenantId, userId, requestId);
    return this.branchOps.approveStockRequest(tenantId, requestId, userId, dto, 'child-depot');
  }

  /** Depot → outlet stock transfer + dispatch (same GST company; no factory leg). */
  async dispatchBranchRequestFromDepot(tenantId: string, userId: string, requestId: string) {
    await this.assertStockRequestInScope(tenantId, userId, requestId);
    const res = await this.branchOps.tryFulfillApprovedStockRequestFromDepot(
      tenantId,
      requestId,
      userId,
    );
    if (!res.fulfilled) {
      const reason = res.reason ?? 'unknown';
      if (reason === 'no_depot_stock') {
        throw new BadRequestException(
          'No matching stock at company depot for this request (check SKU mapping) — confirm inward on Factory purchases first, or raise inter-company PO for plant delivery to depot.',
        );
      }
      if (reason === 'dispatch_failed') {
        throw new BadRequestException(
          `Transfer created but dispatch failed${res.transferNo ? ` (${res.transferNo})` : ''} — open Stock transfers and dispatch manually.`,
        );
      }
      if (reason === 'transfer_in_progress') {
        throw new BadRequestException(
          'Previous delivery is still in transit. Receive it at the outlet (or wait), then dispatch the remaining balance from depot.',
        );
      }
      throw new BadRequestException('Request is not ready for depot dispatch');
    }
    const req = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
      where: { id: requestId, tenantId },
      include: { retailBranch: { select: { code: true, name: true } } },
    });
    const transfer = req?.stockTransferId
      ? await this.prisma.manufactureStockTransfer.findFirst({
          where: { id: req.stockTransferId, tenantId },
        })
      : null;
    return {
      fulfilled: true,
      transferNo: res.transferNo ?? transfer?.transferNo,
      message: 'Direct dispatch from depot — outlet will see stock in transit on mobile',
    };
  }

  async listBranchStockReturns(tenantId: string, userId: string, status?: string) {
    const { branchIds, legalEntityId } = await this.scopedBranchIds(tenantId, userId);
    if (branchIds.length) {
      return this.branchOps.listStockReturns(tenantId, undefined, status, undefined, branchIds);
    }
    if (!legalEntityId) return { returns: [] };
    return this.branchOps.listStockReturns(tenantId, undefined, status, legalEntityId);
  }

  private async assertStockReturnInScope(tenantId: string, userId: string, returnId: string) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    const row = await this.prisma.manufactureRetailBranchStockReturn.findFirst({
      where: { id: returnId, tenantId },
    });
    if (!row) throw new NotFoundException('Stock return not found');
    if (!branchIds.includes(row.retailBranchId)) {
      throw new ForbiddenException('This stock return is outside your child company outlets');
    }
    return row;
  }

  async approveBranchStockReturn(tenantId: string, userId: string, returnId: string) {
    await this.assertStockReturnInScope(tenantId, userId, returnId);
    return this.branchOps.approveStockReturn(tenantId, returnId, userId, 'child-depot');
  }

  async rejectBranchStockReturn(tenantId: string, userId: string, returnId: string, reason: string) {
    await this.assertStockReturnInScope(tenantId, userId, returnId);
    return this.branchOps.rejectStockReturn(tenantId, returnId, reason, userId, 'child-depot');
  }

  async listBranchSaleReturns(tenantId: string, userId: string, status?: string) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    if (!branchIds.length) return { returns: [] };
    const st =
      status === 'PENDING_REFUND' || status === 'REFUNDED' || status === 'REJECTED'
        ? status
        : 'PENDING_REFUND';
    return this.retailSaleReturns.listForChildDepot(tenantId, branchIds, st as never);
  }

  private async assertSaleReturnInScope(tenantId: string, userId: string, returnId: string) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    const row = await this.prisma.manufactureRetailSaleReturn.findFirst({
      where: { id: returnId, tenantId },
    });
    if (!row) throw new NotFoundException('Sale return not found');
    if (!branchIds.includes(row.retailBranchId)) {
      throw new ForbiddenException('This sale return is outside your child company outlets');
    }
    return row;
  }

  async approveBranchSaleReturn(
    tenantId: string,
    userId: string,
    returnId: string,
    dto: { refundMode: string; refundRef?: string; notes?: string },
  ) {
    await this.assertSaleReturnInScope(tenantId, userId, returnId);
    return this.retailSaleReturns.approveRefund(
      tenantId,
      returnId,
      dto,
      userId,
      'child-depot',
    );
  }

  async rejectBranchSaleReturn(
    tenantId: string,
    userId: string,
    returnId: string,
    reason: string,
  ) {
    await this.assertSaleReturnInScope(tenantId, userId, returnId);
    return this.retailSaleReturns.reject(
      tenantId,
      returnId,
      { rejectionReason: reason },
      userId,
      'child-depot',
    );
  }

  async rejectBranchStockRequest(
    tenantId: string,
    userId: string,
    requestId: string,
    reason: string,
  ) {
    await this.assertStockRequestInScope(tenantId, userId, requestId);
    return this.branchOps.rejectStockRequest(tenantId, requestId, reason, userId);
  }

  async listCompanyExpenses(
    tenantId: string,
    userId: string,
    opts: { from?: string; to?: string; status?: string },
    viewer: { userId: string; permissions: string[] },
  ) {
    const { branchIds, legalEntityId } = await this.scopedBranchIds(tenantId, userId);
    const all = await this.treasury.listExpenses(
      tenantId,
      {
        from: opts.from,
        to: opts.to,
        status: opts.status,
        legalEntityId: legalEntityId ?? undefined,
        retailBranchIds: branchIds.length ? branchIds : undefined,
      },
      viewer,
    );
    const rows = (all.expenses ?? []) as Array<Record<string, unknown> & { approvalStatus?: string }>;
    const pendingExpenses = rows.filter((e) => e.approvalStatus === 'PENDING_APPROVAL');
    const approvedExpenses = rows.filter((e) => e.approvalStatus === 'APPROVED');
    const rejectedExpenses = rows.filter((e) => e.approvalStatus === 'REJECTED');
    return {
      expenses: approvedExpenses,
      pendingExpenses,
      rejectedExpenses,
      summary: 'summary' in all ? all.summary : undefined,
      pendingCount: all.pendingCount,
    };
  }

  async opsMonitor(tenantId: string, userId: string) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    if (!branchIds.length) {
      return { pendingOdometerLogs: [], recentHygieneLogs: [] };
    }

    const pendingOdometerLogs = await this.prisma.manufactureFleetOdometerLog.findMany({
      where: {
        tenantId,
        retailBranchId: { in: branchIds },
        status: { in: ['PENDING', 'FLAGGED'] },
      },
      include: {
        vehicle: { select: { registrationNo: true, nickname: true } },
        retailBranch: { select: { code: true, name: true } },
      },
      orderBy: { logDate: 'desc' },
      take: 50,
    });

    const hygieneCatalog = await this.prisma.manufactureBranchOpsCatalogItem.findMany({
      where: { tenantId, kind: 'HYGIENE', active: true },
      select: { id: true },
    });
    const hygieneIds = hygieneCatalog.map((c) => c.id);

    const recentHygieneLogs = hygieneIds.length
      ? await this.prisma.manufactureBranchOpsLog.findMany({
          where: {
            tenantId,
            retailBranchId: { in: branchIds },
            catalogItemId: { in: hygieneIds },
          },
          include: {
            catalogItem: { select: { name: true, kind: true } },
            retailBranch: { select: { code: true, name: true } },
          },
          orderBy: { eventDate: 'desc' },
          take: 40,
        })
      : [];

    return {
      pendingOdometerLogs: pendingOdometerLogs.map((l) => ({
        id: l.id,
        logDate: l.logDate,
        odometerKm: l.odometerKm,
        readingType: l.readingType,
        status: l.status,
        photoUrl: l.photoUrl,
        vehicle: l.vehicle,
        retailBranch: l.retailBranch,
      })),
      recentHygieneLogs: recentHygieneLogs.map((l) => ({
        id: l.id,
        eventDate: l.eventDate,
        vendorName: l.vendorName,
        description: l.description,
        amountInr: l.amountInr != null ? Number(l.amountInr) : null,
        photoUrls: l.photoUrls,
        catalogItem: l.catalogItem,
        retailBranch: l.retailBranch,
      })),
    };
  }

  async reviewOdometerLog(
    tenantId: string,
    userId: string,
    logId: string,
    body: { action: 'approve' | 'reject'; reviewNote?: string; correctedOdometerKm?: number },
  ) {
    const { branchIds } = await this.scopedBranchIds(tenantId, userId);
    const log = await this.prisma.manufactureFleetOdometerLog.findFirst({
      where: { id: logId, tenantId },
    });
    if (!log) throw new NotFoundException('Odometer log not found');
    if (!branchIds.includes(log.retailBranchId)) {
      throw new ForbiddenException('Log is outside your child company outlets');
    }
    return this.fleet.reviewLog(tenantId, logId, userId, {
      action: body.action,
      reviewNote: body.reviewNote,
      correctedOdometerKm: body.correctedOdometerKm,
    });
  }
}
