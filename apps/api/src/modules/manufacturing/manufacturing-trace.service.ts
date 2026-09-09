import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  ManufactureBatchStatus,
  ManufactureGenealogySourceKind,
  ManufactureLotStatus,
  ManufactureWorkOrderStatus,
  StockReservationStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';

@Injectable()
export class ManufacturingTraceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly audit: AuditService,
  ) {}

  async listProductionBatches(
    tenantId: string,
    opts?: { status?: ManufactureBatchStatus; limit?: number },
  ) {
    const batches = await this.prisma.manufactureProductionBatch.findMany({
      where: {
        tenantId,
        ...(opts?.status ? { status: opts.status } : {}),
      },
      orderBy: { producedAt: 'desc' },
      take: opts?.limit ?? 200,
    });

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
          select: { id: true, code: true, name: true },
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

    const productMap = new Map(products.map((p) => [p.id, p]));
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
