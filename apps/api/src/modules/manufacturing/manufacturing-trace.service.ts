import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  ManufactureBatchStatus,
  ManufactureGenealogySourceKind,
  ManufactureLotStatus,
  ManufactureWorkOrderStatus,
  StockReservationStatus,
  WarehouseKind,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import type {
  GenealogyPath,
  GenealogyResult,
  GenealogyStep,
} from './manufacturing-genealogy.types';
import {
  fgBatchTagFromProduct,
  fgProductAlphaFromProduct,
  isCompactFgBatchNo,
  nextFgProductionBatchNo,
} from './manufacturing-fg-batch-no.util';

@Injectable()
export class ManufacturingTraceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly audit: AuditService,
  ) {}

  /**
   * IC inward creates depot FG mirrors (same work order, no packing run). Plant row keeps genealogy;
   * stock usually sits on the depot mirror after transfer. Hide empty plant register rows when a
   * depot mirror exists — do not hide the depot row (that had the on-hand qty).
   */
  private async filterPlantRegisterProductionBatches<
    T extends { id: string; workOrderId: string; warehouseId: string; quantityRemaining: unknown },
  >(tenantId: string, rows: T[]): Promise<T[]> {
    if (!rows.length) return rows;

    const warehouseIds = [...new Set(rows.map((b) => b.warehouseId))];
    const warehouses = await this.prisma.warehouse.findMany({
      where: { tenantId, id: { in: warehouseIds } },
      select: { id: true, warehouseKind: true },
    });
    const kindByWh = new Map(warehouses.map((w) => [w.id, w.warehouseKind]));

    const packingRuns = await this.prisma.manufacturePackingRun.findMany({
      where: { tenantId, productionBatchId: { in: rows.map((b) => b.id) } },
      select: { productionBatchId: true },
    });
    const batchIdsWithPacking = new Set(
      packingRuns.map((r) => r.productionBatchId).filter(Boolean) as string[],
    );

    const woWithPlantPacking = new Set<string>();
    for (const b of rows) {
      if (batchIdsWithPacking.has(b.id)) woWithPlantPacking.add(b.workOrderId);
    }

    const depotMirrorWorkOrders = new Set<string>();
    for (const b of rows) {
      if (
        kindByWh.get(b.warehouseId) === WarehouseKind.DEPOT &&
        !batchIdsWithPacking.has(b.id) &&
        woWithPlantPacking.has(b.workOrderId)
      ) {
        depotMirrorWorkOrders.add(b.workOrderId);
      }
    }

    return rows.filter((b) => {
      const kind = kindByWh.get(b.warehouseId);
      const hasPacking = batchIdsWithPacking.has(b.id);
      if (
        kind !== WarehouseKind.DEPOT &&
        hasPacking &&
        depotMirrorWorkOrders.has(b.workOrderId) &&
        Number(b.quantityRemaining) <= 0.0001
      ) {
        return false;
      }
      return true;
    });
  }

  /** One-time style migration: legacy PB-/FG- batch numbers → compact FG codes for genealogy & billing. */
  async backfillLegacyFgBatchNumbers(tenantId: string, limit = 40) {
    const candidates = await this.prisma.manufactureProductionBatch.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const registerOnly = await this.filterPlantRegisterProductionBatches(tenantId, candidates);
    const legacy = registerOnly.filter((b) => !isCompactFgBatchNo(b.batchNo)).slice(0, limit);
    if (!legacy.length) return { updated: 0 };

    let updated = 0;
    for (const batch of legacy) {
      const product = await this.prisma.tenantProduct.findFirst({
        where: { id: batch.productId, tenantId },
        select: {
          code: true,
          name: true,
          tenantBrand: { select: { code: true } },
        },
      });
      const batchNo = await nextFgProductionBatchNo(this.prisma, tenantId, {
        brandTag: fgBatchTagFromProduct(product ?? { code: 'FG' }),
        productAlpha: fgProductAlphaFromProduct(product ?? { name: 'FG' }),
      });
      const oldNo = batch.batchNo;
      await this.prisma.$transaction([
        this.prisma.manufactureProductionBatch.update({
          where: { id: batch.id },
          data: { batchNo },
        }),
        this.prisma.manufactureSupplyBillLine.updateMany({
          where: { productionBatchId: batch.id, lotNo: oldNo },
          data: { lotNo: batchNo },
        }),
      ]);
      updated += 1;
    }
    return { updated };
  }

  async listProductionBatches(
    tenantId: string,
    opts?: { status?: ManufactureBatchStatus; limit?: number },
  ) {
    await this.backfillLegacyFgBatchNumbers(tenantId, 25);
    const allRows = await this.prisma.manufactureProductionBatch.findMany({
      where: {
        tenantId,
        ...(opts?.status ? { status: opts.status } : {}),
      },
      orderBy: { producedAt: 'desc' },
      take: opts?.limit ?? 200,
    });
    const batches = await this.filterPlantRegisterProductionBatches(tenantId, allRows);

    if (batches.length === 0) {
      return {
        summary: {
          totalBatches: 0,
          totalProduced: 0,
          totalRemaining: 0,
          totalValue: 0,
          releasedCount: 0,
        },
        batches: [],
      };
    }

    const productIds = [...new Set(batches.map((b) => b.productId))];
    const variantIds = [...new Set(batches.map((b) => b.variantId))];
    const warehouseIds = [...new Set(batches.map((b) => b.warehouseId))];
    const workOrderIds = [...new Set(batches.map((b) => b.workOrderId))];
    const batchIds = batches.map((b) => b.id);

    const [products, variants, warehouses, workOrders, packingRuns, genealogyCounts, profiles] =
      await Promise.all([
        this.prisma.tenantProduct.findMany({
          where: { id: { in: productIds } },
          select: {
            id: true,
            code: true,
            name: true,
            tenantBrandId: true,
            tenantBrand: { select: { id: true, name: true, code: true } },
          },
        }),
        this.prisma.tenantProductVariant.findMany({
          where: { id: { in: variantIds } },
          select: { id: true, sku: true, variantName: true, netQuantity: true },
        }),
        this.prisma.warehouse.findMany({
          where: { id: { in: warehouseIds } },
          select: { id: true, name: true, code: true },
        }),
        this.prisma.manufactureWorkOrder.findMany({
          where: { id: { in: workOrderIds } },
          select: { id: true, woNo: true, status: true, completedAt: true },
        }),
        this.prisma.manufacturePackingRun.findMany({
          where: { tenantId, productionBatchId: { in: batchIds } },
          include: { tankLot: { select: { lotNo: true } } },
        }),
        this.prisma.manufactureBatchGenealogy.groupBy({
          by: ['targetBatchId'],
          where: { tenantId, targetBatchId: { in: batchIds } },
          _count: { _all: true },
        }),
        this.prisma.manufactureProductProfile.findMany({
          where: { tenantId, tenantProductId: { in: productIds } },
          select: { tenantProductId: true, finishType: true, hsnCode: true, mrp: true },
        }),
      ]);

    const productMap = new Map(
      products.map((p) => [
        p.id,
        {
          ...p,
          tenantBrandName: p.tenantBrand?.name ?? null,
        },
      ]),
    );
    const variantMap = new Map(variants.map((v) => [v.id, v]));
    const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));
    const woMap = new Map(workOrders.map((w) => [w.id, w]));
    const packingMap = new Map(
      packingRuns.map((r) => [r.productionBatchId!, r]),
    );
    const genealogyMap = new Map(
      genealogyCounts.map((g) => [g.targetBatchId, g._count._all]),
    );
    const profileMap = new Map(profiles.map((p) => [p.tenantProductId, p]));

    const enriched = batches.map((b) => {
      const qtyProduced = Number(b.quantityProduced);
      const qtyRemaining = Number(b.quantityRemaining);
      const unitCost = b.unitCost ? Number(b.unitCost) : null;
      const consumed = qtyProduced - qtyRemaining;
      const utilizationPct =
        qtyProduced > 0 ? Math.round((consumed / qtyProduced) * 1000) / 10 : 0;
      const packing = packingMap.get(b.id);
      const profile = profileMap.get(b.productId);

      return {
        id: b.id,
        batchNo: b.batchNo,
        status: b.status,
        producedAt: b.producedAt,
        releasedAt: b.releasedAt,
        workOrderId: b.workOrderId,
        productId: b.productId,
        variantId: b.variantId,
        warehouseId: b.warehouseId,
        quantityProduced: qtyProduced,
        quantityRemaining: qtyRemaining,
        quantityConsumed: consumed,
        utilizationPct,
        unitCost,
        totalValue: unitCost != null ? Math.round(qtyRemaining * unitCost * 100) / 100 : null,
        producedValue: unitCost != null ? Math.round(qtyProduced * unitCost * 100) / 100 : null,
        product: productMap.get(b.productId) ?? null,
        variant: variantMap.get(b.variantId)
          ? {
              ...variantMap.get(b.variantId)!,
              netQuantity: Number(variantMap.get(b.variantId)!.netQuantity),
            }
          : null,
        warehouse: warehouseMap.get(b.warehouseId) ?? null,
        workOrder: woMap.get(b.workOrderId) ?? null,
        finishType: profile?.finishType ?? null,
        hsnCode: profile?.hsnCode ?? null,
        mrp: profile?.mrp ? Number(profile.mrp) : null,
        genealogyLinks: genealogyMap.get(b.id) ?? 0,
        packingRun: packing
          ? {
              id: packing.id,
              runNo: packing.runNo,
              qtyBottles: packing.qtyBottles,
              honeyKgUsed: Number(packing.honeyKgUsed),
              unitCost: Number(packing.unitCost),
              costWithGst: Number(packing.costWithGst),
              suggestedSellPrice: packing.suggestedSellPrice
                ? Number(packing.suggestedSellPrice)
                : null,
              packedAt: packing.packedAt,
              tankLotNo: packing.tankLot?.lotNo ?? null,
            }
          : null,
        source: packing ? 'PACKING' : 'WORK_ORDER',
      };
    });

    const totalProduced = enriched.reduce((s, b) => s + b.quantityProduced, 0);
    const totalRemaining = enriched.reduce((s, b) => s + b.quantityRemaining, 0);
    const totalValue = enriched.reduce((s, b) => s + (b.totalValue ?? 0), 0);

    return {
      summary: {
        totalBatches: enriched.length,
        totalProduced,
        totalRemaining,
        totalValue: Math.round(totalValue * 100) / 100,
        releasedCount: enriched.filter((b) => b.status === ManufactureBatchStatus.RELEASED).length,
      },
      batches: enriched,
    };
  }

  private async nextBatchNo(tenantId: string) {
    const count = await this.prisma.manufactureProductionBatch.count({ where: { tenantId } });
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    return `PB-${ym}-${String(count + 1).padStart(4, '0')}`;
  }

  /** FIFO allocate available raw lots and create reservations for a work order */
  async reserveMaterialsForWorkOrder(tenantId: string, workOrderId: string, userId?: string) {
    const wo = await this.prisma.manufactureWorkOrder.findFirst({
      where: { id: workOrderId, tenantId },
    });
    if (!wo || !wo.bomId) throw new NotFoundException('Work order or BOM not found');

    const bom = await this.prisma.manufactureBom.findFirst({
      where: { id: wo.bomId, tenantId },
      include: { lines: true },
    });
    if (!bom) throw new NotFoundException('BOM not found');

    const planned = Number(wo.qtyPlanned);
    const reservations: Array<{ rawLotId: string; quantity: number; variantId: string }> = [];

    for (const line of bom.lines) {
      const scrapMult = 1 + Number(line.scrapPct) / 100;
      let needed = Number(line.qtyPerUnit) * planned * scrapMult;

      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: {
          tenantId,
          tenantProductId: line.componentProductId,
          deletedAt: null,
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!variant) {
        throw new BadRequestException(`No variant for component ${line.componentProductId}`);
      }

      const lots = await this.prisma.manufactureRawLot.findMany({
        where: {
          tenantId,
          variantId: variant.id,
          warehouseId: wo.warehouseId,
          status: ManufactureLotStatus.AVAILABLE,
          quantityRemaining: { gt: 0 },
        },
        orderBy: { receivedAt: 'asc' },
      });

      for (const lot of lots) {
        if (needed <= 0) break;
        const available = Number(lot.quantityRemaining);
        const take = Math.min(available, needed);

        await this.prisma.stockReservation.create({
          data: {
            tenantId,
            warehouseId: wo.warehouseId,
            tenantProductVariantId: variant.id,
            rawLotId: lot.id,
            workOrderId: wo.id,
            quantity: take,
            status: StockReservationStatus.ACTIVE,
            createdBy: userId,
          },
        });

        await this.prisma.manufactureRawLot.update({
          where: { id: lot.id },
          data: { quantityRemaining: available - take },
        });

        reservations.push({ rawLotId: lot.id, quantity: take, variantId: variant.id });
        needed -= take;
      }

      if (needed > 0.0001) {
        throw new BadRequestException(
          `Insufficient lot stock for ${line.componentProductId}: short ${needed}`,
        );
      }
    }

    return { workOrderId, reservations };
  }

  async completeWithTraceability(
    tenantId: string,
    workOrderId: string,
    qtyProduced?: number,
    userId?: string,
  ) {
    const wo = await this.prisma.manufactureWorkOrder.findFirst({
      where: { id: workOrderId, tenantId },
    });
    if (!wo) throw new NotFoundException('Work order not found');
    if (
      wo.status === ManufactureWorkOrderStatus.COMPLETED ||
      wo.status === ManufactureWorkOrderStatus.CANCELLED
    ) {
      throw new BadRequestException('Work order already closed');
    }

    const produceQty = qtyProduced ?? Number(wo.qtyPlanned);
    if (produceQty <= 0) throw new BadRequestException('Quantity must be positive');
    if (!wo.finishedVariantId) throw new BadRequestException('Finished variant not set');

    const activeReservations = await this.prisma.stockReservation.findMany({
      where: {
        tenantId,
        workOrderId: wo.id,
        status: StockReservationStatus.ACTIVE,
      },
    });

    if (activeReservations.length === 0) {
      await this.reserveMaterialsForWorkOrder(tenantId, workOrderId, userId);
    }

    const reservations = await this.prisma.stockReservation.findMany({
      where: {
        tenantId,
        workOrderId: wo.id,
        status: StockReservationStatus.ACTIVE,
      },
    });

    const entryDate = new Date();
    const notesBase = `WO ${wo.woNo}`;
    let materialCost = 0;

    for (const res of reservations) {
      const qty = Number(res.quantity);
      const lot = res.rawLotId
        ? await this.prisma.manufactureRawLot.findUnique({ where: { id: res.rawLotId } })
        : null;
      const unitCost = lot?.unitCost ? Number(lot.unitCost) : 0;
      materialCost += qty * unitCost;

      await this.inventory.postProductionOut({
        tenantId,
        warehouseId: wo.warehouseId,
        variantId: res.tenantProductVariantId,
        quantityOut: qty,
        entryDate,
        unitCost,
        rawLotId: res.rawLotId ?? undefined,
        notes: `${notesBase} · consume`,
        createdBy: userId,
      });

      await this.prisma.stockReservation.update({
        where: { id: res.id },
        data: { status: StockReservationStatus.CONSUMED },
      });
    }

    const batchNo = await this.nextBatchNo(tenantId);
    const fgUnitCost =
      produceQty > 0 ? Math.round((materialCost / produceQty) * 10000) / 10000 : 0;

    const batch = await this.prisma.manufactureProductionBatch.create({
      data: {
        tenantId,
        batchNo,
        workOrderId: wo.id,
        productId: wo.finishedProductId,
        variantId: wo.finishedVariantId,
        warehouseId: wo.warehouseId,
        quantityProduced: produceQty,
        quantityRemaining: produceQty,
        unitCost: fgUnitCost,
        status: ManufactureBatchStatus.RELEASED,
        releasedAt: new Date(),
        createdBy: userId,
      },
    });

    for (const res of reservations) {
      if (!res.rawLotId) continue;
      await this.prisma.manufactureBatchGenealogy.create({
        data: {
          tenantId,
          sourceKind: ManufactureGenealogySourceKind.RAW_LOT,
          sourceId: res.rawLotId,
          targetBatchId: batch.id,
          quantity: res.quantity,
          workOrderId: wo.id,
        },
      });
    }

    await this.inventory.postProductionIn({
      tenantId,
      warehouseId: wo.warehouseId,
      variantId: wo.finishedVariantId,
      quantityIn: produceQty,
      entryDate,
      unitCost: fgUnitCost,
      productionBatchId: batch.id,
      notes: `${notesBase} · receive FG batch ${batchNo}`,
      createdBy: userId,
    });

    const updated = await this.prisma.manufactureWorkOrder.update({
      where: { id: workOrderId },
      data: {
        status: ManufactureWorkOrderStatus.COMPLETED,
        qtyProduced: produceQty,
        materialCost: Math.round(materialCost * 100) / 100,
        fgUnitCost,
        completedAt: new Date(),
      },
    });

    await this.audit.log({
      tenantId,
      userId,
      action: AuditAction.UPDATE,
      entityType: 'manufacture_work_order',
      entityId: workOrderId,
      newValues: { status: 'COMPLETED', batchNo, materialCost },
    });

    return { workOrder: updated, productionBatch: batch };
  }

  async forwardTrace(tenantId: string, rawLotId: string) {
    const lot = await this.prisma.manufactureRawLot.findFirst({
      where: { id: rawLotId, tenantId },
    });
    if (!lot) throw new NotFoundException('Raw lot not found');

    const genealogy = await this.prisma.manufactureBatchGenealogy.findMany({
      where: {
        tenantId,
        sourceKind: ManufactureGenealogySourceKind.RAW_LOT,
        sourceId: rawLotId,
      },
    });

    const batchIds = genealogy.map((g) => g.targetBatchId);
    const batches = await this.prisma.manufactureProductionBatch.findMany({
      where: { tenantId, id: { in: batchIds } },
    });

    return {
      rawLot: {
        id: lot.id,
        lotNo: lot.lotNo,
        status: lot.status,
        quantityReceived: Number(lot.quantityReceived),
      },
      productionBatches: batches.map((b) => ({
        id: b.id,
        batchNo: b.batchNo,
        quantityProduced: Number(b.quantityProduced),
        quantityRemaining: Number(b.quantityRemaining),
        status: b.status,
        workOrderId: b.workOrderId,
      })),
      genealogy: genealogy.map((g) => ({
        targetBatchId: g.targetBatchId,
        quantity: Number(g.quantity),
        workOrderId: g.workOrderId,
      })),
    };
  }

  private fmtDate(d?: Date | string | null) {
    if (!d) return null;
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toISOString();
  }

  private fmtKg(n: unknown) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    return `${v.toLocaleString('en-IN', { maximumFractionDigits: 3 })} kg`;
  }

  private pushStep(
    steps: GenealogyStep[],
    partial: Omit<GenealogyStep, 'order'> & { order?: number },
  ) {
    steps.push({ ...partial, order: partial.order ?? steps.length + 1 });
  }

  async getGenealogy(
    tenantId: string,
    query: { batchId?: string; rawLotId?: string; tankLotId?: string },
  ): Promise<GenealogyResult> {
    if (query.batchId) return this.genealogyFromBatch(tenantId, query.batchId);
    if (query.rawLotId) return this.genealogyFromRawLot(tenantId, query.rawLotId);
    if (query.tankLotId) return this.genealogyFromTankLot(tenantId, query.tankLotId);
    throw new BadRequestException('Provide batchId, rawLotId, or tankLotId');
  }

  private async genealogyFromBatch(tenantId: string, batchId: string): Promise<GenealogyResult> {
    const batch = await this.prisma.manufactureProductionBatch.findFirst({
      where: { id: batchId, tenantId },
    });
    if (!batch) throw new NotFoundException('Production batch not found');

    const [product, variant, packingRun, workOrder, salesLines] = await Promise.all([
      this.prisma.tenantProduct.findFirst({
        where: { id: batch.productId },
        select: { name: true, code: true },
      }),
      this.prisma.tenantProductVariant.findFirst({
        where: { id: batch.variantId },
        select: { sku: true, variantName: true },
      }),
      this.prisma.manufacturePackingRun.findFirst({
        where: { tenantId, productionBatchId: batchId },
      }),
      this.prisma.manufactureWorkOrder.findFirst({
        where: { id: batch.workOrderId },
        select: { woNo: true, status: true, completedAt: true },
      }),
      this.prisma.manufactureSupplyBillLine.findMany({
        where: { productionBatchId: batchId },
        include: {
          supplyBill: {
            select: { id: true, billNo: true, billDate: true, partnerId: true },
          },
        },
        orderBy: { sortOrder: 'asc' },
        take: 20,
      }),
    ]);

    const steps: GenealogyStep[] = [];
    let path: GenealogyPath = 'UNKNOWN';
    let sourceCount = 0;

    if (packingRun) {
      path = 'HONEY';
      await this.appendHoneyUpstreamSteps(tenantId, steps, packingRun.tankLotId, packingRun);
      sourceCount = steps.filter((s) =>
        ['GRN', 'HONEY_CAN', 'RAW_LOT'].includes(s.kind),
      ).length;
    } else {
      path = 'WORK_ORDER';
      await this.appendWorkOrderUpstreamSteps(tenantId, steps, batchId, workOrder);
      sourceCount = steps.filter((s) => s.kind === 'RAW_LOT').length;
    }

    this.pushStep(steps, {
      kind: 'FG_BATCH',
      title: 'Finished goods batch',
      refNo: batch.batchNo,
      description: [product?.name, variant?.variantName].filter(Boolean).join(' · ') || undefined,
      date: this.fmtDate(batch.producedAt),
      status: batch.status,
      entityId: batch.id,
      metrics: [
        { label: 'Produced', value: `${Number(batch.quantityProduced)} units` },
        { label: 'In stock', value: `${Number(batch.quantityRemaining)} units` },
        ...(batch.unitCost
          ? [{ label: 'Unit cost', value: `₹${Number(batch.unitCost).toFixed(2)}` }]
          : []),
      ],
    });

    for (const line of salesLines) {
      const bill = line.supplyBill;
      if (!bill) continue;
      let partnerName: string | null = null;
      if (bill.partnerId) {
        const partner = await this.prisma.businessPartner.findFirst({
          where: { id: bill.partnerId },
          select: { displayName: true },
        });
        partnerName = partner?.displayName ?? null;
      }
      this.pushStep(steps, {
        kind: 'SALES_DISPATCH',
        title: 'Sales dispatch',
        refNo: bill.billNo,
        description: partnerName ? `Customer · ${partnerName}` : 'Supply bill',
        date: this.fmtDate(bill.billDate),
        entityId: bill.id,
        metrics: [
          { label: 'Qty shipped', value: `${Number(line.quantity)} ${line.uom ?? 'units'}` },
          ...(line.lotNo ? [{ label: 'Lot on bill', value: line.lotNo }] : []),
        ],
      });
    }

    const hopCount = steps.length;
    const salesDispatchCount = steps.filter((s) => s.kind === 'SALES_DISPATCH').length;
    const summary = this.buildSummary(path, sourceCount, hopCount, salesDispatchCount);

    return {
      anchor: {
        kind: 'FG_BATCH',
        id: batch.id,
        refNo: batch.batchNo,
        label: product?.name ?? batch.batchNo,
      },
      direction: 'BACKWARD',
      path,
      summary,
      steps,
      stats: { sourceCount, hopCount, salesDispatchCount },
    };
  }

  private async genealogyFromRawLot(tenantId: string, rawLotId: string): Promise<GenealogyResult> {
    const lot = await this.prisma.manufactureRawLot.findFirst({
      where: { id: rawLotId, tenantId },
    });
    if (!lot) throw new NotFoundException('Raw lot not found');

    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: lot.productId },
      select: { name: true },
    });

    const steps: GenealogyStep[] = [];
    await this.appendRawLotSourceSteps(tenantId, steps, lot);

    const cans = await this.prisma.manufactureHoneyCan.findMany({
      where: { tenantId, rawLotId },
    });
    const canIds = cans.map((c) => c.id);
    const fills = canIds.length
      ? await this.prisma.manufactureTankFillEntry.findMany({
          where: { tenantId, canId: { in: canIds } },
          orderBy: { pouredAt: 'asc' },
        })
      : [];

    const tankLotIds = [...new Set(fills.map((f) => f.tankLotId).filter(Boolean))] as string[];
    const tankLots = tankLotIds.length
      ? await this.prisma.manufactureTankLot.findMany({
          where: { tenantId, id: { in: tankLotIds } },
          include: { tank: { select: { name: true, tankCode: true } } },
        })
      : [];
    const tankLotMap = new Map(tankLots.map((t) => [t.id, t]));

    const poursByTank = new Map<string, typeof fills>();
    for (const fill of fills) {
      if (!fill.tankLotId) continue;
      const list = poursByTank.get(fill.tankLotId) ?? [];
      list.push(fill);
      poursByTank.set(fill.tankLotId, list);
    }

    for (const [tankLotId, tankFills] of poursByTank) {
      const tankLot = tankLotMap.get(tankLotId);
      const totalKg = tankFills.reduce((s, f) => s + Number(f.honeyKg), 0);
      this.pushStep(steps, {
        kind: 'TANK_POUR',
        title: 'Poured into processing tank',
        refNo: tankLot?.tank?.tankCode ?? 'Tank',
        description: tankLot?.tank?.name ?? undefined,
        date: this.fmtDate(tankFills[0]?.pouredAt),
        metrics: [
          { label: 'From this lot', value: this.fmtKg(totalKg) },
          { label: 'Pour events', value: String(tankFills.length) },
        ],
      });

      if (tankLot) {
        this.pushStep(steps, {
          kind: 'TANK_LOT',
          title: 'Sealed tank lot',
          refNo: tankLot.lotNo ?? tankLot.id.slice(0, 8),
          date: this.fmtDate(tankLot.sealedAt ?? tankLot.createdAt),
          status: tankLot.status,
          entityId: tankLot.id,
          metrics: [
            { label: 'Sealed honey', value: this.fmtKg(tankLot.totalKgSealed) },
            ...(tankLot.expiryDate
              ? [{ label: 'Expiry', value: this.fmtDate(tankLot.expiryDate) ?? '—' }]
              : []),
          ],
        });
      }

      const packingRuns = await this.prisma.manufacturePackingRun.findMany({
        where: { tenantId, tankLotId },
        orderBy: { packedAt: 'asc' },
      });

      for (const run of packingRuns) {
        this.pushStep(steps, {
          kind: 'PACKING_RUN',
          title: 'Bottle packing run',
          refNo: run.runNo,
          date: this.fmtDate(run.packedAt),
          status: run.status,
          entityId: run.id,
          metrics: [
            { label: 'Bottles packed', value: String(run.qtyBottles) },
            { label: 'Honey used', value: this.fmtKg(run.honeyKgUsed) },
          ],
        });

        if (run.productionBatchId) {
          const fg = await this.prisma.manufactureProductionBatch.findFirst({
            where: { id: run.productionBatchId },
          });
          if (fg) {
            this.pushStep(steps, {
              kind: 'FG_BATCH',
              title: 'Finished goods batch',
              refNo: fg.batchNo,
              date: this.fmtDate(fg.producedAt),
              status: fg.status,
              entityId: fg.id,
              metrics: [
                { label: 'Produced', value: `${Number(fg.quantityProduced)} units` },
                { label: 'Remaining', value: `${Number(fg.quantityRemaining)} units` },
              ],
            });
          }
        }
      }
    }

    const genealogy = await this.prisma.manufactureBatchGenealogy.findMany({
      where: {
        tenantId,
        sourceKind: ManufactureGenealogySourceKind.RAW_LOT,
        sourceId: rawLotId,
      },
    });
    if (genealogy.length > 0 && steps.length === 0) {
      for (const g of genealogy) {
        const fg = await this.prisma.manufactureProductionBatch.findFirst({
          where: { id: g.targetBatchId },
        });
        if (!fg) continue;
        this.pushStep(steps, {
          kind: 'FG_BATCH',
          title: 'Finished goods batch (work order)',
          refNo: fg.batchNo,
          date: this.fmtDate(fg.producedAt),
          status: fg.status,
          entityId: fg.id,
          metrics: [{ label: 'Consumed', value: this.fmtKg(g.quantity) }],
        });
      }
    }

    const path: GenealogyPath =
      fills.length > 0 ? 'HONEY' : genealogy.length > 0 ? 'WORK_ORDER' : 'UNKNOWN';
    const sourceCount = 1;
    const salesDispatchCount = 0;
    const hopCount = steps.length;

    return {
      anchor: {
        kind: 'RAW_LOT',
        id: lot.id,
        refNo: lot.lotNo,
        label: product?.name ?? lot.lotNo,
      },
      direction: 'FORWARD',
      path,
      summary: this.buildSummary(path, sourceCount, hopCount, salesDispatchCount),
      steps,
      stats: { sourceCount, hopCount, salesDispatchCount },
    };
  }

  private async genealogyFromTankLot(tenantId: string, tankLotId: string): Promise<GenealogyResult> {
    const tankLot = await this.prisma.manufactureTankLot.findFirst({
      where: { id: tankLotId, tenantId },
      include: { tank: { select: { name: true, tankCode: true } } },
    });
    if (!tankLot) throw new NotFoundException('Tank lot not found');

    const steps: GenealogyStep[] = [];
    const fills = await this.prisma.manufactureTankFillEntry.findMany({
      where: { tenantId, tankLotId },
      orderBy: { pouredAt: 'asc' },
    });
    const canIds = fills.map((f) => f.canId);
    const cans = canIds.length
      ? await this.prisma.manufactureHoneyCan.findMany({ where: { tenantId, id: { in: canIds } } })
      : [];
    const rawLotIds = [...new Set(cans.map((c) => c.rawLotId).filter(Boolean))] as string[];

    for (const rawLotId of rawLotIds) {
      const lot = await this.prisma.manufactureRawLot.findFirst({ where: { id: rawLotId } });
      if (lot) await this.appendRawLotSourceSteps(tenantId, steps, lot);
    }

    const totalPourKg = fills.reduce((s, f) => s + Number(f.honeyKg), 0);
    this.pushStep(steps, {
      kind: 'TANK_POUR',
      title: 'Can pours into tank',
      refNo: tankLot.tank?.tankCode ?? 'Tank',
      description: `${cans.length} can(s) poured`,
      metrics: [
        { label: 'Total poured', value: this.fmtKg(totalPourKg) },
        { label: 'Cans', value: String(cans.length) },
      ],
    });

    this.pushStep(steps, {
      kind: 'TANK_LOT',
      title: 'Sealed tank lot',
      refNo: tankLot.lotNo ?? tankLot.id.slice(0, 8),
      date: this.fmtDate(tankLot.sealedAt ?? tankLot.createdAt),
      status: tankLot.status,
      entityId: tankLot.id,
      metrics: [{ label: 'Sealed', value: this.fmtKg(tankLot.totalKgSealed) }],
    });

    const packingRuns = await this.prisma.manufacturePackingRun.findMany({
      where: { tenantId, tankLotId },
      orderBy: { packedAt: 'asc' },
    });
    for (const run of packingRuns) {
      this.pushStep(steps, {
        kind: 'PACKING_RUN',
        title: 'Bottle packing run',
        refNo: run.runNo,
        date: this.fmtDate(run.packedAt),
        entityId: run.id,
        metrics: [
          { label: 'Bottles', value: String(run.qtyBottles) },
          { label: 'Honey', value: this.fmtKg(run.honeyKgUsed) },
        ],
      });
      if (run.productionBatchId) {
        const fg = await this.prisma.manufactureProductionBatch.findFirst({
          where: { id: run.productionBatchId },
        });
        if (fg) {
          this.pushStep(steps, {
            kind: 'FG_BATCH',
            title: 'Finished goods batch',
            refNo: fg.batchNo,
            date: this.fmtDate(fg.producedAt),
            entityId: fg.id,
            metrics: [{ label: 'Produced', value: `${Number(fg.quantityProduced)} units` }],
          });
        }
      }
    }

    const hopCount = steps.length;
    return {
      anchor: {
        kind: 'TANK_LOT',
        id: tankLot.id,
        refNo: tankLot.lotNo ?? tankLot.id.slice(0, 8),
        label: tankLot.tank?.name ?? 'Tank lot',
      },
      direction: 'BACKWARD',
      path: 'HONEY',
      summary: this.buildSummary('HONEY', rawLotIds.length, hopCount, 0),
      steps,
      stats: { sourceCount: rawLotIds.length, hopCount, salesDispatchCount: 0 },
    };
  }

  private buildSummary(
    path: GenealogyPath,
    sourceCount: number,
    hopCount: number,
    salesCount: number,
  ) {
    const pathLabel =
      path === 'HONEY'
        ? 'Honey path (can → tank → pack → FG)'
        : path === 'WORK_ORDER'
          ? 'Work order path (raw lot → FG)'
          : 'Trace chain';
    const parts = [pathLabel, `${hopCount} step(s)`, `${sourceCount} source(s)`];
    if (salesCount > 0) parts.push(`${salesCount} dispatch(es)`);
    return parts.join(' · ');
  }

  private async appendHoneyUpstreamSteps(
    tenantId: string,
    steps: GenealogyStep[],
    tankLotId: string,
    packingRun: {
      id: string;
      runNo: string;
      packedAt: Date;
      status: string;
      qtyBottles: number;
      honeyKgUsed: unknown;
      bomId: string;
    },
  ) {
    const [tankLot, bom] = await Promise.all([
      this.prisma.manufactureTankLot.findFirst({
        where: { id: tankLotId, tenantId },
        include: { tank: { select: { name: true, tankCode: true } } },
      }),
      this.prisma.manufactureBom.findFirst({
        where: { id: packingRun.bomId },
        select: { name: true },
      }),
    ]);

    const fills = await this.prisma.manufactureTankFillEntry.findMany({
      where: { tenantId, tankLotId },
      orderBy: { pouredAt: 'asc' },
    });
    const canIds = fills.map((f) => f.canId);
    const cans = canIds.length
      ? await this.prisma.manufactureHoneyCan.findMany({
          where: { tenantId, id: { in: canIds } },
          orderBy: { canNo: 'asc' },
        })
      : [];

    const seenRawLots = new Set<string>();
    for (const can of cans) {
      if (can.rawLotId && !seenRawLots.has(can.rawLotId)) {
        seenRawLots.add(can.rawLotId);
        const lot = await this.prisma.manufactureRawLot.findFirst({
          where: { id: can.rawLotId },
        });
        if (lot) await this.appendRawLotSourceSteps(tenantId, steps, lot, can);
      } else if (!can.rawLotId) {
        await this.appendCanStep(steps, can);
      }
    }

    const totalPourKg = fills.reduce((s, f) => s + Number(f.honeyKg), 0);
    this.pushStep(steps, {
      kind: 'TANK_POUR',
      title: 'Honey poured into tank',
      refNo: tankLot?.tank?.tankCode ?? 'Tank',
      description: tankLot?.tank?.name ?? undefined,
      date: this.fmtDate(fills[0]?.pouredAt),
      metrics: [
        { label: 'Poured', value: this.fmtKg(totalPourKg) },
        { label: 'Cans used', value: String(cans.length) },
      ],
    });

    if (tankLot) {
      this.pushStep(steps, {
        kind: 'TANK_LOT',
        title: 'Sealed tank lot',
        refNo: tankLot.lotNo ?? '—',
        date: this.fmtDate(tankLot.sealedAt ?? tankLot.createdAt),
        status: tankLot.status,
        entityId: tankLot.id,
        metrics: [
          { label: 'Sealed qty', value: this.fmtKg(tankLot.totalKgSealed) },
          { label: 'Remaining', value: this.fmtKg(tankLot.qtyRemainingKg) },
          ...(tankLot.moisturePct != null
            ? [{ label: 'Moisture', value: `${Number(tankLot.moisturePct)}%` }]
            : []),
        ],
      });
    }

    this.pushStep(steps, {
      kind: 'PACKING_RUN',
      title: 'Bottle packing run',
      refNo: packingRun.runNo,
      description: bom?.name ?? undefined,
      date: this.fmtDate(packingRun.packedAt),
      status: packingRun.status,
      entityId: packingRun.id,
      metrics: [
        { label: 'Bottles packed', value: String(packingRun.qtyBottles) },
        { label: 'Honey used', value: this.fmtKg(packingRun.honeyKgUsed) },
      ],
    });
  }

  private async appendWorkOrderUpstreamSteps(
    tenantId: string,
    steps: GenealogyStep[],
    batchId: string,
    workOrder: { woNo: string; status: string; completedAt: Date | null } | null,
  ) {
    if (workOrder) {
      this.pushStep(steps, {
        kind: 'WORK_ORDER',
        title: 'Production work order',
        refNo: workOrder.woNo,
        date: this.fmtDate(workOrder.completedAt),
        status: workOrder.status,
        metrics: [],
      });
    }

    const genealogy = await this.prisma.manufactureBatchGenealogy.findMany({
      where: { tenantId, targetBatchId: batchId },
    });
    const rawLotIds = genealogy
      .filter((g) => g.sourceKind === ManufactureGenealogySourceKind.RAW_LOT)
      .map((g) => g.sourceId);
    const lots = rawLotIds.length
      ? await this.prisma.manufactureRawLot.findMany({ where: { tenantId, id: { in: rawLotIds } } })
      : [];
    const lotMap = new Map(lots.map((l) => [l.id, l]));
    const qtyMap = new Map(genealogy.map((g) => [g.sourceId, Number(g.quantity)]));

    for (const lotId of rawLotIds) {
      const lot = lotMap.get(lotId);
      if (!lot) continue;
      await this.appendRawLotSourceSteps(tenantId, steps, lot);
      const qty = qtyMap.get(lotId);
      if (qty != null) {
        const last = steps[steps.length - 1];
        if (last?.kind === 'RAW_LOT') {
          last.metrics = [
            ...(last.metrics ?? []),
            { label: 'Consumed in WO', value: this.fmtKg(qty) },
          ];
        }
      }
    }
  }

  private async appendRawLotSourceSteps(
    tenantId: string,
    steps: GenealogyStep[],
    lot: {
      id: string;
      lotNo: string;
      supplierLotNo: string | null;
      quantityReceived: unknown;
      quantityRemaining: unknown;
      status: string;
      receivedAt: Date;
      grnId: string | null;
    },
    linkedCan?: {
      id: string;
      canNo: string;
      barcode: string;
      netWeightKg: unknown;
      honeyTypeName: string | null;
      status: string;
      qcAt: Date | null;
      grnId: string | null;
    },
  ) {
    if (lot.grnId) {
      const grn = await this.prisma.manufactureGrn.findFirst({
        where: { id: lot.grnId, tenantId },
      });
      if (grn && !steps.some((s) => s.kind === 'GRN' && s.entityId === grn.id)) {
        this.pushStep(steps, {
          kind: 'GRN',
          title: 'Honey received (GRN)',
          refNo: grn.grnNo,
          description: grn.supplierName ?? (grn.isHoneyReceive ? 'Farmer / vendor honey' : undefined),
          date: this.fmtDate(grn.receivedDate),
          status: grn.status,
          entityId: grn.id,
          metrics: grn.isHoneyReceive ? [{ label: 'Type', value: 'Raw honey receive' }] : [],
        });
      }
    }

    if (linkedCan) {
      await this.appendCanStep(steps, linkedCan);
    } else {
      const can = await this.prisma.manufactureHoneyCan.findFirst({
        where: { tenantId, rawLotId: lot.id },
      });
      if (can) await this.appendCanStep(steps, can);
    }

    if (!steps.some((s) => s.kind === 'RAW_LOT' && s.entityId === lot.id)) {
      this.pushStep(steps, {
        kind: 'RAW_LOT',
        title: 'Raw material lot',
        refNo: lot.lotNo,
        description: lot.supplierLotNo ? `Supplier lot ${lot.supplierLotNo}` : undefined,
        date: this.fmtDate(lot.receivedAt),
        status: lot.status,
        entityId: lot.id,
        metrics: [
          { label: 'Received', value: this.fmtKg(lot.quantityReceived) },
          { label: 'Remaining', value: this.fmtKg(lot.quantityRemaining) },
        ],
      });
    }
  }

  private async appendCanStep(
    steps: GenealogyStep[],
    can: {
      id: string;
      canNo: string;
      barcode: string;
      netWeightKg: unknown;
      honeyTypeName: string | null;
      status: string;
      qcAt: Date | null;
    },
  ) {
    if (steps.some((s) => s.kind === 'HONEY_CAN' && s.entityId === can.id)) return;
    this.pushStep(steps, {
      kind: 'HONEY_CAN',
      title: 'Honey can (QC)',
      refNo: can.canNo,
      description: can.honeyTypeName ?? undefined,
      date: this.fmtDate(can.qcAt),
      status: can.status,
      entityId: can.id,
      metrics: [
        { label: 'Net weight', value: this.fmtKg(can.netWeightKg) },
        { label: 'Barcode', value: can.barcode },
      ],
    });
  }

  async backwardTrace(tenantId: string, productionBatchId: string) {
    const batch = await this.prisma.manufactureProductionBatch.findFirst({
      where: { id: productionBatchId, tenantId },
    });
    if (!batch) throw new NotFoundException('Production batch not found');

    const genealogy = await this.prisma.manufactureBatchGenealogy.findMany({
      where: { tenantId, targetBatchId: productionBatchId },
    });

    const rawLotIds = genealogy
      .filter((g) => g.sourceKind === ManufactureGenealogySourceKind.RAW_LOT)
      .map((g) => g.sourceId);

    const lots = await this.prisma.manufactureRawLot.findMany({
      where: { tenantId, id: { in: rawLotIds } },
    });

    return {
      productionBatch: {
        id: batch.id,
        batchNo: batch.batchNo,
        quantityProduced: Number(batch.quantityProduced),
        workOrderId: batch.workOrderId,
      },
      rawLots: lots.map((l) => ({
        id: l.id,
        lotNo: l.lotNo,
        supplierLotNo: l.supplierLotNo,
        quantityReceived: Number(l.quantityReceived),
        status: l.status,
        grnId: l.grnId,
      })),
      genealogy: genealogy.map((g) => ({
        sourceKind: g.sourceKind,
        sourceId: g.sourceId,
        quantity: Number(g.quantity),
      })),
    };
  }
}
