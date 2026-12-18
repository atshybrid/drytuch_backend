import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufactureBatchStatus,
  ManufactureCanProcessingStatus,
  ManufactureLotStatus,
  ManufacturePackingRunStatus,
  ManufactureTankLotStatus,
  ManufactureTankStatus,
  ManufactureTankWastageStatus,
  ManufactureWorkOrderStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  ApproveTankWastageDto,
  CreateHoneyBomSpecDto,
  CreatePackingRunDto,
  CreateProcessingTankDto,
  FinalizeTankLotDto,
  PourCanToTankDto,
  RequestTankWastageDto,
  EmptyTankDto,
} from './dto/manufacturing.dto';
import {
  canMatchesFinishedProduct,
  compatibleBomIdsForFinishedProduct,
  isBulkHoneyProductRef,
  loadHoneyLinkContext,
} from './manufacturing-honey-link.util';
import {
  fgBatchTagFromProduct,
  fgProductAlphaFromProduct,
  nextFgProductionBatchNo,
} from './manufacturing-fg-batch-no.util';

@Injectable()
export class ManufacturingProcessingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
  ) {}

  private capacityKg(tank: { capacityLiters: unknown; honeyDensityKgPerLiter: unknown }) {
    return Number(tank.capacityLiters) * Number(tank.honeyDensityKgPerLiter);
  }

  private levelPercent(currentKg: number, capacityKg: number) {
    if (capacityKg <= 0) return 0;
    return Math.min(100, Math.round((currentKg / capacityKg) * 1000) / 10);
  }

  private tankUiMeta(
    status: ManufactureTankStatus,
    levelPercent: number,
  ) {
    const canAcceptPour =
      status === ManufactureTankStatus.EMPTY || status === ManufactureTankStatus.FILLING;
    const canPack = status === ManufactureTankStatus.READY;
    const canEmpty =
      status === ManufactureTankStatus.READY || status === ManufactureTankStatus.WASTE_PENDING;

    let levelBand: 'empty' | 'low' | 'medium' | 'high' | 'full' = 'empty';
    if (levelPercent >= 90) levelBand = 'full';
    else if (levelPercent >= 50) levelBand = 'high';
    else if (levelPercent >= 15) levelBand = 'medium';
    else if (levelPercent > 0.5) levelBand = 'low';

    let displayStatus = 'EMPTY';
    let displayLabel = 'Empty — ready to fill from cans';

    if (status === ManufactureTankStatus.WASTE_PENDING) {
      displayStatus = 'WASTE_PENDING';
      displayLabel = 'Wastage pending — owner approval';
    } else if (status === ManufactureTankStatus.READY) {
      displayStatus = 'SEALED';
      displayLabel = 'Lot sealed — ready to pack';
    } else if (status === ManufactureTankStatus.FILLING) {
      displayStatus = 'FILLING';
      displayLabel = 'Filling — pour cans here';
    } else if (status === ManufactureTankStatus.EMPTY || levelPercent < 0.5) {
      displayStatus = 'EMPTY';
      displayLabel = 'Empty — select in processing to fill';
    } else if (levelPercent >= 90) {
      displayLabel = 'Nearly full';
    }

    const levelLabel =
      levelBand === 'empty'
        ? 'Empty (0%)'
        : levelBand === 'low'
          ? `Low (${levelPercent}%)`
          : levelBand === 'medium'
            ? `Medium (${levelPercent}%)`
            : levelBand === 'high'
              ? `High (${levelPercent}%)`
              : `Full (${levelPercent}%)`;

    return {
      levelBand,
      levelLabel,
      displayStatus,
      displayLabel,
      canAcceptPour,
      canPack,
      canEmpty,
    };
  }

  private async nextTankLotNo(tenantId: string) {
    const year = new Date().getFullYear();
    const count = await this.prisma.manufactureTankLot.count({ where: { tenantId } });
    return `TL-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  private async nextPackingRunNo(tenantId: string) {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const count = await this.prisma.manufacturePackingRun.count({ where: { tenantId } });
    return `PK-${ym}-${String(count + 1).padStart(4, '0')}`;
  }

  private async nextBatchNo(
    tenantId: string,
    product: { code?: string | null; name?: string | null; tenantBrand?: { code: string } | null },
  ) {
    return nextFgProductionBatchNo(this.prisma, tenantId, {
      brandTag: fgBatchTagFromProduct(product),
      productAlpha: fgProductAlphaFromProduct(product),
    });
  }

  private resolvePourLinkedFgIds(
    dto: PourCanToTankDto,
    existingLegacyId: string | null | undefined,
    existingJunctionIds: string[],
  ): string[] {
    const fromDto = [
      ...(dto.linkedFinishedProductIds ?? []),
      ...(dto.linkedFinishedProductId ? [dto.linkedFinishedProductId] : []),
    ].filter(Boolean);
    const unique = [...new Set(fromDto)];
    if (unique.length) return unique;
    if (existingJunctionIds.length) return existingJunctionIds;
    if (existingLegacyId) return [existingLegacyId];
    return [];
  }

  private async linkedFgIdsForLots(tenantId: string, lotIds: string[]) {
    const map = new Map<string, string[]>();
    if (!lotIds.length) return map;
    const rows = await this.prisma.manufactureTankLotLinkedFg.findMany({
      where: { tenantId, tankLotId: { in: lotIds } },
      select: { tankLotId: true, finishedProductId: true },
    });
    for (const r of rows) {
      const list = map.get(r.tankLotId) ?? [];
      list.push(r.finishedProductId);
      map.set(r.tankLotId, list);
    }
    return map;
  }

  private async syncTankLotLinkedFgs(tenantId: string, lotId: string, productIds: string[]) {
    const ids = [...new Set(productIds.filter(Boolean))];
    await this.prisma.manufactureTankLotLinkedFg.deleteMany({
      where: { tenantId, tankLotId: lotId },
    });
    if (ids.length) {
      await this.prisma.manufactureTankLotLinkedFg.createMany({
        data: ids.map((finishedProductId) => ({
          tenantId,
          tankLotId: lotId,
          finishedProductId,
        })),
      });
    }
    await this.prisma.manufactureTankLot.update({
      where: { id: lotId },
      data: { linkedFinishedProductId: ids.length === 1 ? ids[0] : null },
    });
  }

  private canMatchesAnyFinishedProduct(
    can: { productId: string; honeyTypeName?: string | null },
    fgIds: string[],
    ctx: Awaited<ReturnType<typeof loadHoneyLinkContext>>,
  ) {
    return fgIds.some((id) => canMatchesFinishedProduct(can, id, ctx));
  }

  private mapTank(tank: {
    id: string;
    name: string;
    tankCode: string;
    warehouseId: string;
    capacityLiters: unknown;
    honeyDensityKgPerLiter: unknown;
    currentHoneyKg: unknown;
    status: ManufactureTankStatus;
    activeLotId: string | null;
    notes: string | null;
  }) {
    const capKg = this.capacityKg(tank);
    const current = Number(tank.currentHoneyKg);
    const levelPercent = this.levelPercent(current, capKg);
    return {
      ...tank,
      capacityLiters: Number(tank.capacityLiters),
      honeyDensityKgPerLiter: Number(tank.honeyDensityKgPerLiter),
      capacityKg: Math.round(capKg * 100) / 100,
      currentHoneyKg: Math.round(current * 100) / 100,
      levelPercent,
      ...this.tankUiMeta(tank.status, levelPercent),
    };
  }

  /** Human label for which raw honey is in a tank lot (product + can honey types). */
  private async rawHoneyLabelsByLotId(
    tenantId: string,
    lots: Array<{ id: string; sourceProductId: string | null }>,
  ): Promise<Map<string, { label: string; names: string[] }>> {
    const out = new Map<string, { label: string; names: string[] }>();
    if (!lots.length) return out;

    const lotIds = lots.map((l) => l.id);
    const fills = await this.prisma.manufactureTankFillEntry.findMany({
      where: { tenantId, tankLotId: { in: lotIds } },
      select: { tankLotId: true, canId: true },
    });
    const canIds = [...new Set(fills.map((f) => f.canId))];
    const cans = canIds.length
      ? await this.prisma.manufactureHoneyCan.findMany({
          where: { tenantId, id: { in: canIds } },
          select: { id: true, honeyTypeName: true, productId: true },
        })
      : [];
    const canMap = new Map(cans.map((c) => [c.id, c]));

    const productIds = [
      ...new Set([
        ...lots.map((l) => l.sourceProductId).filter(Boolean),
        ...cans.map((c) => c.productId),
      ]),
    ] as string[];
    const products = productIds.length
      ? await this.prisma.tenantProduct.findMany({
          where: { tenantId, id: { in: productIds } },
          select: { id: true, name: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p.name]));

    for (const lot of lots) {
      const names = new Set<string>();
      if (lot.sourceProductId) {
        const n = productMap.get(lot.sourceProductId);
        if (n) names.add(n);
      }
      for (const f of fills.filter((x) => x.tankLotId === lot.id)) {
        const can = canMap.get(f.canId);
        if (!can) continue;
        if (can.honeyTypeName?.trim()) names.add(can.honeyTypeName.trim());
        else {
          const n = productMap.get(can.productId);
          if (n) names.add(n);
        }
      }
      const list = [...names];
      if (!list.length) continue;
      out.set(lot.id, {
        names: list,
        label: list.length === 1 ? list[0] : list.join(' + '),
      });
    }
    return out;
  }

  async listTanks(tenantId: string) {
    const tanks = await this.prisma.manufactureProcessingTank.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
    });
    const warehouseIds = [...new Set(tanks.map((t) => t.warehouseId))];
    const warehouses = await this.prisma.warehouse.findMany({
      where: { id: { in: warehouseIds } },
      select: { id: true, name: true },
    });
    const whMap = new Map(warehouses.map((w) => [w.id, w.name]));
    const lotIds = tanks.map((t) => t.activeLotId).filter(Boolean) as string[];
    const lots =
      lotIds.length > 0
        ? await this.prisma.manufactureTankLot.findMany({ where: { id: { in: lotIds } } })
        : [];
    const lotMap = new Map(lots.map((l) => [l.id, l]));
    const linkedByLot = await this.linkedFgIdsForLots(tenantId, lotIds);
    const honeyByLot = await this.rawHoneyLabelsByLotId(tenantId, lots);
    return {
      tanks: tanks.map((t) => {
        const honeyMeta = t.activeLotId ? honeyByLot.get(t.activeLotId) : undefined;
        return {
          ...this.mapTank(t),
          warehouseName: whMap.get(t.warehouseId) ?? null,
          remainingKg: Math.max(0, this.capacityKg(t) - Number(t.currentHoneyKg)),
          rawHoneyLabel: honeyMeta?.label ?? null,
          rawHoneyNames: honeyMeta?.names ?? [],
          activeLot: t.activeLotId
            ? (() => {
                const lot = lotMap.get(t.activeLotId!);
                if (!lot) return null;
                const hm = honeyByLot.get(lot.id);
                const junctionIds = linkedByLot.get(lot.id) ?? [];
                const linkedFinishedProductIds =
                  junctionIds.length > 0
                    ? junctionIds
                    : lot.linkedFinishedProductId
                      ? [lot.linkedFinishedProductId]
                      : [];
                return {
                  ...lot,
                  totalKgSealed: Number(lot.totalKgSealed),
                  qtyRemainingKg: Number(lot.qtyRemainingKg),
                  avgCostPerKg: Number(lot.avgCostPerKg),
                  rawHoneyLabel: hm?.label ?? null,
                  rawHoneyNames: hm?.names ?? [],
                  linkedFinishedProductIds,
                };
              })()
            : null,
        };
      }),
    };
  }

  async createTank(tenantId: string, dto: CreateProcessingTankDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    if (warehouse.warehouseKind !== 'FACTORY') {
      throw new BadRequestException(
        'Processing tanks must be on a factory godown (primary plant), not branch stores or depots.',
      );
    }

    const code = dto.tankCode.trim().toUpperCase();
    const existing = await this.prisma.manufactureProcessingTank.findFirst({
      where: { tenantId, tankCode: code },
    });
    if (existing) throw new BadRequestException('Tank code already exists');

    const tank = await this.prisma.manufactureProcessingTank.create({
      data: {
        tenantId,
        warehouseId: dto.warehouseId,
        name: dto.name.trim(),
        tankCode: code,
        capacityLiters: dto.capacityLiters,
        honeyDensityKgPerLiter: dto.honeyDensityKgPerLiter ?? 1.42,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
      },
    });
    return { tank: this.mapTank(tank) };
  }

  async listProcessableCans(tenantId: string, linkedFinishedProductIds?: string[]) {
    const fgIds = [...new Set((linkedFinishedProductIds ?? []).filter(Boolean))];
    const cans = await this.prisma.manufactureHoneyCan.findMany({
      where: {
        tenantId,
        status: ManufactureLotStatus.AVAILABLE,
        OR: [
          { processingStatus: ManufactureCanProcessingStatus.AVAILABLE },
          { processingStatus: null },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    const ctx = await loadHoneyLinkContext(this.prisma, tenantId);

    let filtered = cans;
    let matchMode: 'all' | 'fg_linked' | 'fg_linked_multi' | 'no_bom_fallback' = 'all';
    if (fgIds.length === 1) {
      const linkedFinishedProductId = fgIds[0];
      const bomIds = compatibleBomIdsForFinishedProduct(ctx, linkedFinishedProductId);
      filtered = cans.filter((c) =>
        canMatchesFinishedProduct(
          { productId: c.productId, honeyTypeName: c.honeyTypeName },
          linkedFinishedProductId,
          ctx,
        ),
      );
      if (filtered.length === 0 && cans.length > 0 && bomIds.length === 0) {
        const fgBrandId = ctx.brandIdByProductId.get(linkedFinishedProductId) ?? null;
        filtered = fgBrandId
          ? cans.filter((c) => {
              const canBrand = ctx.brandIdByProductId.get(c.productId) ?? null;
              return !canBrand || canBrand === fgBrandId;
            })
          : cans;
        matchMode = 'no_bom_fallback';
      } else {
        matchMode = 'fg_linked';
      }
    } else if (fgIds.length > 1) {
      filtered = cans.filter((c) =>
        this.canMatchesAnyFinishedProduct(
          { productId: c.productId, honeyTypeName: c.honeyTypeName },
          fgIds,
          ctx,
        ),
      );
      matchMode = 'fg_linked_multi';
    }

    return {
      cans: filtered.map((c) => ({
        ...c,
        netWeightKg: Number(c.netWeightKg),
        ratePerKg: c.ratePerKg ? Number(c.ratePerKg) : null,
        lineAmount: Number(c.lineAmount),
        tenantBrandId: ctx.brandIdByProductId.get(c.productId) ?? null,
        tenantBrandName: ctx.brandNameByProductId.get(c.productId) ?? null,
      })),
      linkedFinishedProductIds: fgIds,
      linkedFinishedProductId: fgIds.length === 1 ? fgIds[0] : null,
      totalAvailable: cans.length,
      matchedCount: filtered.length,
      matchMode,
    };
  }

  async listEmptiedCans(tenantId: string) {
    const cans = await this.prisma.manufactureHoneyCan.findMany({
      where: {
        tenantId,
        processingStatus: ManufactureCanProcessingStatus.EMPTIED,
      },
      orderBy: { emptiedAt: 'desc' },
      take: 100,
    });
    return {
      cans: cans.map((c) => ({
        ...c,
        netWeightKg: Number(c.netWeightKg),
        ratePerKg: c.ratePerKg ? Number(c.ratePerKg) : null,
      })),
    };
  }

  async findCanByBarcode(tenantId: string, barcode: string) {
    const norm = barcode.replace(/\s/g, '').trim();
    const digits = norm.replace(/\D/g, '');
    const can = await this.prisma.manufactureHoneyCan.findFirst({
      where: {
        tenantId,
        OR: [
          { barcode: norm },
          ...(digits ? [{ barcode: { contains: digits } }] : []),
          { canNo: norm },
        ],
      },
    });
    if (!can) throw new NotFoundException('Can not found');
    if (can.status !== ManufactureLotStatus.AVAILABLE) {
      throw new BadRequestException('Can must pass QC (AVAILABLE) before processing');
    }
    if (can.processingStatus === ManufactureCanProcessingStatus.EMPTIED) {
      throw new BadRequestException('Can already emptied — cannot process again');
    }
    return can;
  }

  async pourCanToTank(tenantId: string, dto: PourCanToTankDto, userId?: string) {
    const can = dto.canId
      ? await this.prisma.manufactureHoneyCan.findFirst({ where: { id: dto.canId, tenantId } })
      : await this.findCanByBarcode(tenantId, dto.barcode ?? '');
    if (!can) throw new NotFoundException('Can not found');
    if (can.status !== ManufactureLotStatus.AVAILABLE) {
      throw new BadRequestException('Can must be QC passed');
    }
    if (can.processingStatus === ManufactureCanProcessingStatus.EMPTIED) {
      throw new BadRequestException('Can already emptied');
    }

    const tank = await this.prisma.manufactureProcessingTank.findFirst({
      where: { id: dto.tankId, tenantId },
    });
    if (!tank) throw new NotFoundException('Tank not found');
    if (tank.status === ManufactureTankStatus.WASTE_PENDING) {
      throw new BadRequestException('Tank pending wastage approval — resolve first');
    }
    if (tank.status === ManufactureTankStatus.READY && !dto.allowReadyTank) {
      throw new BadRequestException('Tank lot is sealed (READY) — start new lot or use different tank');
    }

    const honeyKg = dto.honeyKg ?? Number(can.netWeightKg);
    if (honeyKg <= 0) throw new BadRequestException('Honey kg must be > 0');

    const existingLot = tank.activeLotId
      ? await this.prisma.manufactureTankLot.findFirst({
          where: { id: tank.activeLotId, tenantId },
        })
      : null;

    const existingJunction = existingLot
      ? (await this.linkedFgIdsForLots(tenantId, [existingLot.id])).get(existingLot.id) ?? []
      : [];

    const linkedFgIds = this.resolvePourLinkedFgIds(
      dto,
      existingLot?.linkedFinishedProductId,
      existingJunction,
    );

    if (linkedFgIds.length) {
      const ctx = await loadHoneyLinkContext(this.prisma, tenantId);
      const matches = this.canMatchesAnyFinishedProduct(can, linkedFgIds, ctx);
      const anyBom = linkedFgIds.some((id) => compatibleBomIdsForFinishedProduct(ctx, id).length > 0);
      if (!matches && anyBom) {
        const fgName =
          linkedFgIds.length > 1
            ? `${linkedFgIds.length} selected finished goods`
            : (
                await this.prisma.tenantProduct.findUnique({
                  where: { id: linkedFgIds[0] },
                  select: { name: true },
                })
              )?.name ?? 'selected finished goods';
        const canLabel = can.honeyTypeName ?? can.canNo;
        throw new BadRequestException(
          `${canLabel} does not match ${fgName}. Link the correct raw honey in BOM (Manufacturing → BOMs), or pour a compatible QC can.`,
        );
      }
    }

    const capKg = this.capacityKg(tank);
    const nextKg = Number(tank.currentHoneyKg) + honeyKg;
    if (nextKg > capKg + 0.01) {
      throw new BadRequestException(
        `Tank overflow — max ${capKg.toFixed(1)} kg, would be ${nextKg.toFixed(1)} kg`,
      );
    }

    let lotId = tank.activeLotId;
    if (!lotId || tank.status === ManufactureTankStatus.EMPTY || tank.status === ManufactureTankStatus.READY) {
      const lot = await this.prisma.manufactureTankLot.create({
        data: {
          tenantId,
          tankId: tank.id,
          lotNo: null,
          status: ManufactureTankLotStatus.FILLING,
          sourceProductId: can.productId,
          linkedFinishedProductId: linkedFgIds.length === 1 ? linkedFgIds[0] : null,
          createdBy: userId,
        },
      });
      lotId = lot.id;
      if (linkedFgIds.length) {
        await this.syncTankLotLinkedFgs(tenantId, lotId, linkedFgIds);
      }
    } else if (existingLot) {
      await this.prisma.manufactureTankLot.update({
        where: { id: existingLot.id },
        data: {
          sourceProductId: existingLot.sourceProductId ?? can.productId,
        },
      });
      const nextIds = linkedFgIds.length ? linkedFgIds : existingJunction;
      if (nextIds.length) {
        await this.syncTankLotLinkedFgs(tenantId, existingLot.id, nextIds);
      }
    }

    const costPerKg = can.ratePerKg ? Number(can.ratePerKg) : 0;

    const rawLot = can.rawLotId
      ? await this.prisma.manufactureRawLot.findFirst({
          where: { id: can.rawLotId, tenantId },
        })
      : null;
    const entryDate = new Date();

    await this.prisma.manufactureTankFillEntry.create({
      data: {
        tenantId,
        tankId: tank.id,
        tankLotId: lotId,
        canId: can.id,
        honeyKg,
        costPerKg,
        pouredBy: userId,
      },
    });

    await this.prisma.manufactureHoneyCan.update({
      where: { id: can.id },
      data: {
        processingStatus: ManufactureCanProcessingStatus.EMPTIED,
        emptiedAt: new Date(),
        emptiedBy: userId,
      },
    });

    if (rawLot?.warehouseId && can.variantId && honeyKg > 0) {
      try {
        await this.inventory.postProductionOut({
          tenantId,
          warehouseId: rawLot.warehouseId,
          variantId: can.variantId,
          quantityOut: honeyKg,
          entryDate,
          unitCost: costPerKg > 0 ? costPerKg : rawLot.unitCost ? Number(rawLot.unitCost) : undefined,
          rawLotId: rawLot.id,
          notes: `Can ${can.canNo} → tank ${tank.tankCode ?? tank.id} (processing)`,
          createdBy: userId,
        });
        const remaining = Math.max(0, Number(rawLot.quantityRemaining) - honeyKg);
        await this.prisma.manufactureRawLot.update({
          where: { id: rawLot.id },
          data: { quantityRemaining: remaining },
        });
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Could not post raw honey out of stock for this can',
        );
      }
    }

    const updatedTank = await this.prisma.manufactureProcessingTank.update({
      where: { id: tank.id },
      data: {
        currentHoneyKg: nextKg,
        status: ManufactureTankStatus.FILLING,
        activeLotId: lotId,
      },
    });

    const fillCount = await this.prisma.manufactureTankFillEntry.count({
      where: { tenantId, tankLotId: lotId },
    });

    return {
      tank: this.mapTank(updatedTank),
      can: { id: can.id, canNo: can.canNo, barcode: can.barcode, honeyKg },
      tankLotId: lotId,
      fillsInLot: fillCount,
    };
  }

  async finalizeTankLot(tenantId: string, dto: FinalizeTankLotDto, userId?: string) {
    const tank = await this.prisma.manufactureProcessingTank.findFirst({
      where: { id: dto.tankId, tenantId },
    });
    if (!tank) throw new NotFoundException('Tank not found');
    if (!tank.activeLotId) throw new BadRequestException('No active fill session on tank');

    const lot = await this.prisma.manufactureTankLot.findFirst({
      where: { id: tank.activeLotId, tenantId },
    });
    if (!lot) throw new NotFoundException('Tank lot not found');

    const fills = await this.prisma.manufactureTankFillEntry.findMany({
      where: { tenantId, tankLotId: lot.id },
    });
    if (fills.length === 0) {
      throw new BadRequestException('Pour at least one can before sealing the tank lot');
    }
    const totalKg = fills.reduce((s, f) => s + Number(f.honeyKg), 0);
    const totalCost = fills.reduce((s, f) => s + Number(f.honeyKg) * Number(f.costPerKg), 0);
    const avgCost = totalKg > 0 ? totalCost / totalKg : 0;
    const lotNo = lot.lotNo ?? (await this.nextTankLotNo(tenantId));

    const sealed = await this.prisma.manufactureTankLot.update({
      where: { id: lot.id },
      data: {
        lotNo,
        totalKgSealed: totalKg,
        qtyRemainingKg: totalKg,
        avgCostPerKg: avgCost,
        moisturePct: dto.moisturePct,
        sugarBrickValue: dto.sugarBrickValue,
        roomTempC: dto.roomTempC,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        status: ManufactureTankLotStatus.READY,
        sealedAt: new Date(),
      },
    });

    await this.prisma.manufactureProcessingTank.update({
      where: { id: tank.id },
      data: { status: ManufactureTankStatus.READY },
    });

    await this.prisma.manufactureQcRecord.create({
      data: {
        tenantId,
        entityType: 'TANK_LOT',
        entityId: lot.id,
        decision: 'PASS',
        moisturePct: dto.moisturePct,
        sugarBrickValue: dto.sugarBrickValue,
        roomTempC: dto.roomTempC,
        notes: dto.notes?.trim() || null,
        recordedBy: userId,
      },
    });

    return {
      tankLot: {
        ...sealed,
        totalKgSealed: Number(sealed.totalKgSealed),
        qtyRemainingKg: Number(sealed.qtyRemainingKg),
        avgCostPerKg: Number(sealed.avgCostPerKg),
        moisturePct: sealed.moisturePct ? Number(sealed.moisturePct) : null,
        sugarBrickValue: sealed.sugarBrickValue ? Number(sealed.sugarBrickValue) : null,
        roomTempC: sealed.roomTempC ? Number(sealed.roomTempC) : null,
        expiryDate: sealed.expiryDate,
      },
      tank: this.mapTank(
        await this.prisma.manufactureProcessingTank.findFirstOrThrow({
          where: { id: tank.id },
        }),
      ),
    };
  }

  async listTankLots(tenantId: string, status?: ManufactureTankLotStatus) {
    const lots = await this.prisma.manufactureTankLot.findMany({
      where: {
        tenantId,
        lotNo: { not: null },
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const tankIds = lots.map((l) => l.tankId);
    const tanks = await this.prisma.manufactureProcessingTank.findMany({
      where: { id: { in: tankIds } },
    });
    const tankMap = new Map(tanks.map((t) => [t.id, t]));

    const linkedByLot = await this.linkedFgIdsForLots(tenantId, lots.map((l) => l.id));
    const productIds = [
      ...new Set(
        lots.flatMap((l) => {
          const junction = linkedByLot.get(l.id) ?? [];
          const fgIds =
            junction.length > 0
              ? junction
              : l.linkedFinishedProductId
                ? [l.linkedFinishedProductId]
                : [];
          return [l.sourceProductId, ...fgIds].filter(Boolean) as string[];
        }),
      ),
    ];
    const products = productIds.length
      ? await this.prisma.tenantProduct.findMany({
          where: { id: { in: productIds } },
          select: {
            id: true,
            name: true,
            code: true,
            tenantBrandId: true,
            tenantBrand: { select: { id: true, name: true } },
          },
        })
      : [];
    const productMap = new Map(
      products.map((p) => [
        p.id,
        {
          ...p,
          tenantBrandName: p.tenantBrand?.name ?? null,
        },
      ]),
    );

    const ctx = await loadHoneyLinkContext(this.prisma, tenantId);

    return {
      lots: lots.map((l) => ({
        ...l,
        totalKgSealed: Number(l.totalKgSealed),
        qtyRemainingKg: Number(l.qtyRemainingKg),
        avgCostPerKg: Number(l.avgCostPerKg),
        moisturePct: l.moisturePct ? Number(l.moisturePct) : null,
        sugarBrickValue: l.sugarBrickValue ? Number(l.sugarBrickValue) : null,
        roomTempC: l.roomTempC ? Number(l.roomTempC) : null,
        expiryDate: l.expiryDate,
        tank: tankMap.get(l.tankId),
        sourceProduct: l.sourceProductId ? productMap.get(l.sourceProductId) : null,
        linkedFinishedProduct: l.linkedFinishedProductId
          ? productMap.get(l.linkedFinishedProductId)
          : null,
        linkedFinishedProductIds: (() => {
          const junction = linkedByLot.get(l.id) ?? [];
          if (junction.length) return junction;
          return l.linkedFinishedProductId ? [l.linkedFinishedProductId] : [];
        })(),
        linkedFinishedProducts: (() => {
          const junction = linkedByLot.get(l.id) ?? [];
          const ids =
            junction.length > 0
              ? junction
              : l.linkedFinishedProductId
                ? [l.linkedFinishedProductId]
                : [];
          return ids.map((id) => productMap.get(id)).filter(Boolean);
        })(),
        compatibleBomIds: (() => {
          const junction = linkedByLot.get(l.id) ?? [];
          const ids =
            junction.length > 0
              ? junction
              : l.linkedFinishedProductId
                ? [l.linkedFinishedProductId]
                : [];
          if (!ids.length) return [];
          const bomSet = new Set<string>();
          for (const id of ids) {
            for (const b of compatibleBomIdsForFinishedProduct(ctx, id)) bomSet.add(b);
          }
          return [...bomSet];
        })(),
      })),
    };
  }

  async upsertHoneyBomSpec(tenantId: string, bomId: string, dto: CreateHoneyBomSpecDto) {
    const bom = await this.prisma.manufactureBom.findFirst({ where: { id: bomId, tenantId } });
    if (!bom) throw new NotFoundException('BOM not found');

    const spec = await this.prisma.manufactureHoneyBomSpec.upsert({
      where: { bomId },
      create: {
        tenantId,
        bomId,
        rawHoneyName: dto.rawHoneyName?.trim() || null,
        honeyPerUnitKg: dto.honeyPerUnitKg,
        honeyUom: dto.honeyUom ?? 'KG',
        bottleProductId: dto.bottleProductId ?? null,
        capProductId: dto.capProductId ?? null,
        stickerProductId: dto.stickerProductId ?? null,
        bottlesPerUnit: dto.bottlesPerUnit ?? 1,
        capsPerUnit: dto.capsPerUnit ?? 1,
        stickersPerUnit: dto.stickersPerUnit ?? 1,
      },
      update: {
        rawHoneyName: dto.rawHoneyName?.trim() || null,
        honeyPerUnitKg: dto.honeyPerUnitKg,
        honeyUom: dto.honeyUom ?? 'KG',
        ...(dto.bottleProductId !== undefined ? { bottleProductId: dto.bottleProductId } : {}),
        ...(dto.capProductId !== undefined ? { capProductId: dto.capProductId } : {}),
        ...(dto.stickerProductId !== undefined ? { stickerProductId: dto.stickerProductId } : {}),
        ...(dto.bottlesPerUnit !== undefined ? { bottlesPerUnit: dto.bottlesPerUnit } : {}),
        ...(dto.capsPerUnit !== undefined ? { capsPerUnit: dto.capsPerUnit } : {}),
        ...(dto.stickersPerUnit !== undefined ? { stickersPerUnit: dto.stickersPerUnit } : {}),
      },
    });

    const lineCount = await this.prisma.manufactureBomLine.count({ where: { bomId } });
    if (lineCount > 0 && dto.bottleProductId === undefined) {
      await this.prisma.manufactureHoneyBomSpec.update({
        where: { bomId },
        data: {
          bottleProductId: null,
          capProductId: null,
          stickerProductId: null,
        },
      });
    }

    return { spec };
  }

  async getHoneyBomSpec(tenantId: string, bomId: string) {
    const spec = await this.prisma.manufactureHoneyBomSpec.findFirst({
      where: { bomId, tenantId },
    });
    return { spec };
  }

  async previewPacking(tenantId: string, bomId: string, tankLotId: string, qtyBottles: number) {
    const bom = await this.prisma.manufactureBom.findFirst({
      where: { id: bomId, tenantId },
      include: { lines: true },
    });
    if (!bom) throw new NotFoundException('BOM not found');

    const spec = await this.prisma.manufactureHoneyBomSpec.findFirst({
      where: { bomId, tenantId },
    });
    if (!spec) throw new BadRequestException('Packing recipe missing — set honey kg per bottle in BOM');
    if (bom.lines.length === 0 && !spec.bottleProductId && !spec.capProductId && !spec.stickerProductId) {
      throw new BadRequestException('Add at least one packaging material line in BOM');
    }

    const lot = await this.prisma.manufactureTankLot.findFirst({
      where: {
        id: tankLotId,
        tenantId,
        status: ManufactureTankLotStatus.READY,
        lotNo: { not: null },
        sealedAt: { not: null },
      },
    });
    if (!lot) throw new NotFoundException('Ready tank lot not found');

    if (lot.linkedFinishedProductId) {
      const ctx = await loadHoneyLinkContext(this.prisma, tenantId);
      const allowed = compatibleBomIdsForFinishedProduct(ctx, lot.linkedFinishedProductId);
      if (!allowed.includes(bomId)) {
        const fg = await this.prisma.tenantProduct.findUnique({
          where: { id: lot.linkedFinishedProductId },
          select: { name: true },
        });
        throw new BadRequestException(
          `This tank lot is for ${fg?.name ?? 'linked finished goods'} — choose a matching packing recipe only`,
        );
      }
    }

    const honeyPer = Number(spec.honeyPerUnitKg);
    const honeyKg = honeyPer * qtyBottles;
    const honeyCost = honeyKg * Number(lot.avgCostPerKg);

    let packagingCost = 0;
    const packagingLines: Array<{
      label: string;
      productId: string;
      productName?: string;
      qty: number;
      perUnit?: number;
      unitCost: number;
      lineCost: number;
    }> = [];
    const productIds = [
      ...bom.lines.map((l) => l.componentProductId),
      ...(bom.lines.length === 0
        ? [spec.bottleProductId, spec.capProductId, spec.stickerProductId]
        : []),
    ].filter(Boolean) as string[];

    const profiles = await this.prisma.manufactureProductProfile.findMany({
      where: { tenantId, tenantProductId: { in: productIds } },
    });
    const buyMap = new Map(profiles.map((p) => [p.tenantProductId, Number(p.buyPrice ?? 0)]));

    const productRows = await this.prisma.tenantProduct.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, code: true },
    });
    const productMap = new Map(productRows.map((p) => [p.id, p.name]));

    const addPack = (productId: string | null, qty: number, perUnit?: number) => {
      if (!productId || qty <= 0) return;
      const prod = productRows.find((p) => p.id === productId);
      if (prod && isBulkHoneyProductRef(prod.name, prod.code)) return;
      const unit = buyMap.get(productId) ?? 0;
      const lineCost = unit * qty;
      packagingCost += lineCost;
      const name = productMap.get(productId) ?? 'Material';
      packagingLines.push({
        label: name,
        productId,
        productName: name,
        qty,
        perUnit,
        unitCost: unit,
        lineCost,
      });
    };

    if (bom.lines.length > 0) {
      for (const line of bom.lines) {
        const per = Number(line.qtyPerUnit);
        addPack(line.componentProductId, per * qtyBottles, per);
      }
    } else {
      addPack(spec.bottleProductId, qtyBottles * spec.bottlesPerUnit, spec.bottlesPerUnit);
      addPack(spec.capProductId, qtyBottles * spec.capsPerUnit, spec.capsPerUnit);
      addPack(spec.stickerProductId, qtyBottles * spec.stickersPerUnit, spec.stickersPerUnit);
    }

    const totalCost = honeyCost + packagingCost;
    const fgProfile = await this.prisma.manufactureProductProfile.findUnique({
      where: {
        tenantId_tenantProductId: { tenantId, tenantProductId: bom.finishedProductId },
      },
    });
    const gstPercent = Number(fgProfile?.gstPercent ?? 5);
    const gstAmount = totalCost * (gstPercent / 100);
    const costWithGst = totalCost + gstAmount;
    const unitCost = qtyBottles > 0 ? costWithGst / qtyBottles : 0;
    const mrp = fgProfile?.mrp ? Number(fgProfile.mrp) : null;
    const sellPrice = fgProfile?.sellPrice ? Number(fgProfile.sellPrice) : null;
    const suggestedSell = sellPrice ?? (mrp ? mrp * 0.95 : unitCost * 1.35);

    return {
      honeyKg,
      honeyPerBottle: honeyPer,
      honeyCost,
      packagingCost,
      packagingLines,
      totalCost,
      gstPercent,
      gstAmount,
      costWithGst,
      unitCost,
      suggestedSellPrice: Math.round(suggestedSell * 100) / 100,
      mrp,
      sellPrice,
      tankLot: {
        lotNo: lot.lotNo,
        qtyRemainingKg: Number(lot.qtyRemainingKg),
        avgCostPerKg: Number(lot.avgCostPerKg),
      },
      sufficientHoney: Number(lot.qtyRemainingKg) >= honeyKg,
    };
  }

  async createPackingRun(tenantId: string, dto: CreatePackingRunDto, userId?: string) {
    const wh = await this.prisma.warehouse.findFirst({
      where: { id: dto.warehouseId, tenantId, deletedAt: null },
    });
    if (!wh) throw new NotFoundException('Warehouse not found');
    if (wh.warehouseKind === 'BRANCH_STORE') {
      throw new BadRequestException(
        'Post FG to factory or depot warehouse only — retail branch stores are not allowed for packing',
      );
    }

    const preview = await this.previewPacking(
      tenantId,
      dto.bomId,
      dto.tankLotId,
      dto.qtyBottles,
    );
    if (!preview.sufficientHoney) {
      throw new BadRequestException(
        `Tank lot has only ${preview.tankLot.qtyRemainingKg} kg — need ${preview.honeyKg} kg`,
      );
    }

    const bom = await this.prisma.manufactureBom.findFirstOrThrow({
      where: { id: dto.bomId, tenantId },
    });
    const lot = await this.prisma.manufactureTankLot.findFirstOrThrow({
      where: { id: dto.tankLotId, tenantId },
    });
    const tank = await this.prisma.manufactureProcessingTank.findFirstOrThrow({
      where: { id: lot.tankId, tenantId },
    });

    const variant = bom.finishedVariantId
      ? await this.prisma.tenantProductVariant.findFirst({
          where: {
            id: bom.finishedVariantId,
            tenantId,
            tenantProductId: bom.finishedProductId,
            deletedAt: null,
            isActive: true,
          },
        })
      : await this.prisma.tenantProductVariant.findFirst({
          where: { tenantId, tenantProductId: bom.finishedProductId, deletedAt: null, isActive: true },
          orderBy: { createdAt: 'asc' },
        });
    if (!variant) throw new BadRequestException('Finished good variant not found');

    const fgProduct = await this.prisma.tenantProduct.findFirst({
      where: { id: bom.finishedProductId, tenantId },
      select: {
        code: true,
        name: true,
        tenantBrand: { select: { code: true, name: true } },
      },
    });

    const woCount = await this.prisma.manufactureWorkOrder.count({ where: { tenantId } });
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const wo = await this.prisma.manufactureWorkOrder.create({
      data: {
        tenantId,
        woNo: `PK-WO-${ym}-${String(woCount + 1).padStart(4, '0')}`,
        finishedProductId: bom.finishedProductId,
        finishedVariantId: variant.id,
        bomId: bom.id,
        warehouseId: dto.warehouseId,
        qtyPlanned: dto.qtyBottles,
        qtyProduced: dto.qtyBottles,
        status: ManufactureWorkOrderStatus.COMPLETED,
        materialCost: preview.totalCost,
        fgUnitCost: preview.unitCost,
        completedAt: new Date(),
        createdBy: userId,
      },
    });

    const batch = await this.prisma.manufactureProductionBatch.create({
      data: {
        tenantId,
        batchNo: await this.nextBatchNo(tenantId, fgProduct ?? { code: 'FG' }),
        workOrderId: wo.id,
        productId: bom.finishedProductId,
        variantId: variant.id,
        warehouseId: dto.warehouseId,
        quantityProduced: dto.qtyBottles,
        quantityRemaining: dto.qtyBottles,
        unitCost: preview.unitCost,
        status: ManufactureBatchStatus.RELEASED,
        releasedAt: new Date(),
        createdBy: userId,
      },
    });

    const run = await this.prisma.manufacturePackingRun.create({
      data: {
        tenantId,
        runNo: await this.nextPackingRunNo(tenantId),
        bomId: dto.bomId,
        tankLotId: dto.tankLotId,
        warehouseId: dto.warehouseId,
        qtyBottles: dto.qtyBottles,
        honeyKgUsed: preview.honeyKg,
        honeyCost: preview.honeyCost,
        packagingCost: preview.packagingCost,
        totalCost: preview.totalCost,
        gstPercent: preview.gstPercent,
        gstAmount: preview.gstAmount,
        costWithGst: preview.costWithGst,
        unitCost: preview.unitCost,
        suggestedSellPrice: preview.suggestedSellPrice,
        productionBatchId: batch.id,
        status: ManufacturePackingRunStatus.COMPLETED,
        createdBy: userId,
      },
    });

    const newLotRemaining = Number(lot.qtyRemainingKg) - preview.honeyKg;
    const newTankKg = Math.max(0, Number(tank.currentHoneyKg) - preview.honeyKg);

    await this.prisma.manufactureTankLot.update({
      where: { id: lot.id },
      data: {
        qtyRemainingKg: newLotRemaining,
        status:
          newLotRemaining <= 0.01
            ? ManufactureTankLotStatus.DEPLETED
            : ManufactureTankLotStatus.READY,
      },
    });

    let tankStatus: ManufactureTankStatus = ManufactureTankStatus.READY;

    await this.prisma.manufactureProcessingTank.update({
      where: { id: tank.id },
      data: {
        currentHoneyKg: newTankKg,
        status: tankStatus,
      },
    });

    const entryDate = new Date();
    await this.inventory.postProductionIn({
      tenantId,
      warehouseId: dto.warehouseId,
      variantId: variant.id,
      quantityIn: dto.qtyBottles,
      entryDate,
      unitCost: preview.unitCost,
      productionBatchId: batch.id,
      notes: `Packing ${run.runNo} · FG inward`,
      createdBy: userId,
    });

    for (const line of preview.packagingLines) {
      const packVariant = await this.prisma.tenantProductVariant.findFirst({
        where: {
          tenantId,
          tenantProductId: line.productId,
          deletedAt: null,
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!packVariant || line.qty <= 0) continue;
      try {
        await this.inventory.postProductionOut({
          tenantId,
          warehouseId: dto.warehouseId,
          variantId: packVariant.id,
          quantityOut: line.qty,
          entryDate,
          unitCost: line.unitCost,
          notes: `Packing ${run.runNo} · ${line.productName ?? line.label}`,
          createdBy: userId,
        });
      } catch {
        // Packaging SKU may have no ledger balance yet — FG still posted
      }
    }

    return {
      packingRun: run,
      productionBatch: batch,
      preview,
      batchNo: batch.batchNo,
      tankLotNo: lot.lotNo,
      runNo: run.runNo,
    };
  }

  /** Pack multiple FG recipes from the same sealed tank lot (multi-brand / multi-SKU in one session). */
  async createPackingRunsBulk(
    tenantId: string,
    dto: { tankLotId: string; warehouseId: string; lines: Array<{ bomId: string; qtyBottles: number }> },
    userId?: string,
  ) {
    if (!dto.lines.length) {
      throw new BadRequestException('Add at least one packing line');
    }
    const results: Array<{
      batchNo: string;
      tankLotNo: string | null;
      runNo: string;
    }> = [];
    for (const line of dto.lines) {
      const row = await this.createPackingRun(
        tenantId,
        {
          bomId: line.bomId,
          tankLotId: dto.tankLotId,
          warehouseId: dto.warehouseId,
          qtyBottles: line.qtyBottles,
        },
        userId,
      );
      results.push({
        batchNo: row.batchNo,
        tankLotNo: row.tankLotNo,
        runNo: row.runNo,
      });
    }
    return {
      tankLotId: dto.tankLotId,
      lineCount: results.length,
      runs: results,
    };
  }

  async listPackingRuns(tenantId: string) {
    const runs = await this.prisma.manufacturePackingRun.findMany({
      where: { tenantId },
      orderBy: { packedAt: 'desc' },
      take: 50,
      include: {
        tankLot: { select: { lotNo: true } },
      },
    });

    const bomIds = [...new Set(runs.map((r) => r.bomId))];
    const warehouseIds = [...new Set(runs.map((r) => r.warehouseId))];
    const batchIds = runs.map((r) => r.productionBatchId).filter(Boolean) as string[];

    const boms = await this.prisma.manufactureBom.findMany({
      where: { id: { in: bomIds } },
      select: { id: true, finishedProductId: true, name: true },
    });
    const productIds = boms.map((b) => b.finishedProductId);
    const products = await this.prisma.tenantProduct.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        code: true,
        name: true,
        tenantBrandId: true,
        tenantBrand: { select: { id: true, name: true } },
      },
    });
    const productMap = new Map(
      products.map((p) => [
        p.id,
        {
          ...p,
          tenantBrandName: p.tenantBrand?.name ?? null,
        },
      ]),
    );
    const bomMap = new Map(
      boms.map((b) => [
        b.id,
        {
          ...b,
          finishedProduct: productMap.get(b.finishedProductId),
        },
      ]),
    );

    const warehouses = await this.prisma.warehouse.findMany({
      where: { id: { in: warehouseIds } },
      select: { id: true, name: true },
    });
    const whMap = new Map(warehouses.map((w) => [w.id, w.name]));

    const batches =
      batchIds.length > 0
        ? await this.prisma.manufactureProductionBatch.findMany({
            where: { id: { in: batchIds } },
            select: { id: true, batchNo: true },
          })
        : [];
    const batchMap = new Map(batches.map((b) => [b.id, b.batchNo]));

    const lotIds = [...new Set(runs.map((r) => r.tankLotId))];
    const wastageRows = await this.prisma.manufactureTankWastageRequest.findMany({
      where: {
        tenantId,
        tankLotId: { in: lotIds },
        status: ManufactureTankWastageStatus.APPROVED,
      },
    });
    const wastageByLot = new Map(
      wastageRows.map((w) => [
        w.tankLotId,
        {
          wastageKg: Number(w.wastageKg),
          wastageCost: Math.round(Number(w.wastageKg) * 0 * 100) / 100,
        },
      ]),
    );
    const lotCosts = await this.prisma.manufactureTankLot.findMany({
      where: { id: { in: lotIds } },
      select: { id: true, avgCostPerKg: true },
    });
    const lotCostMap = new Map(lotCosts.map((l) => [l.id, Number(l.avgCostPerKg)]));
    for (const w of wastageRows) {
      if (!w.tankLotId) continue;
      const avg = lotCostMap.get(w.tankLotId) ?? 0;
      wastageByLot.set(w.tankLotId, {
        wastageKg: Number(w.wastageKg),
        wastageCost: Math.round(Number(w.wastageKg) * avg * 100) / 100,
      });
    }

    const runsByLot = new Map<string, typeof runs>();
    for (const r of runs) {
      const arr = runsByLot.get(r.tankLotId) ?? [];
      arr.push(r);
      runsByLot.set(r.tankLotId, arr);
    }

    return {
      runs: runs.map((r) => {
        const lotWastage = wastageByLot.get(r.tankLotId);
        const lotRuns = runsByLot.get(r.tankLotId) ?? [];
        const totalHoneyPacked = lotRuns.reduce((s, x) => s + Number(x.honeyKgUsed), 0);
        const wastageAllocated =
          lotWastage && totalHoneyPacked > 0
            ? Math.round(
                (Number(r.honeyKgUsed) / totalHoneyPacked) * lotWastage.wastageCost * 100,
              ) / 100
            : 0;
        const trueTotalCost = Number(r.totalCost) + wastageAllocated;
        const trueUnitCost =
          r.qtyBottles > 0
            ? Math.round((trueTotalCost / r.qtyBottles) * 10000) / 10000
            : Number(r.unitCost);

        return {
          ...r,
          honeyKgUsed: Number(r.honeyKgUsed),
          honeyCost: Number(r.honeyCost),
          packagingCost: Number(r.packagingCost),
          totalCost: Number(r.totalCost),
          unitCost: Number(r.unitCost),
          trueUnitCost: lotWastage ? trueUnitCost : Number(r.unitCost),
          wastageAllocated,
          lotWastageClosed: Boolean(lotWastage),
          costWithGst: Number(r.costWithGst),
          gstAmount: Number(r.gstAmount),
          gstPercent: Number(r.gstPercent),
          tankLotNo: r.tankLot?.lotNo ?? null,
          warehouseName: whMap.get(r.warehouseId) ?? null,
          batchNo: r.productionBatchId ? batchMap.get(r.productionBatchId) ?? null : null,
          bom: bomMap.get(r.bomId) ?? null,
          productName: bomMap.get(r.bomId)?.finishedProduct?.name ?? null,
          productCode: bomMap.get(r.bomId)?.finishedProduct?.code ?? null,
          tenantBrandName: bomMap.get(r.bomId)?.finishedProduct?.tenantBrandName ?? null,
        };
      }),
    };
  }

  async requestTankWastage(tenantId: string, dto: RequestTankWastageDto, userId?: string) {
    const tank = await this.prisma.manufactureProcessingTank.findFirst({
      where: { id: dto.tankId, tenantId },
    });
    if (!tank) throw new NotFoundException('Tank not found');

    const remainingKg = Number(tank.currentHoneyKg);
    const lot = tank.activeLotId
      ? await this.prisma.manufactureTankLot.findFirst({
          where: { id: tank.activeLotId, tenantId },
        })
      : null;

    const packedKg =
      dto.packedKg ??
      (lot ? Math.max(0, Number(lot.totalKgSealed) - remainingKg) : 0);
    const wastageKg = dto.wastageKg ?? remainingKg;

    const req = await this.prisma.manufactureTankWastageRequest.create({
      data: {
        tenantId,
        tankId: tank.id,
        tankLotId: tank.activeLotId,
        capacityKg: this.capacityKg(tank),
        filledKg: lot ? Number(lot.totalKgSealed) : remainingKg,
        packedKg,
        wastageKg,
        reason: dto.reason?.trim() || null,
        status: ManufactureTankWastageStatus.PENDING_L2,
        createdBy: userId,
      },
    });

    await this.prisma.manufactureProcessingTank.update({
      where: { id: tank.id },
      data: { status: ManufactureTankStatus.WASTE_PENDING },
    });

    return { request: req };
  }

  private async allocateLotWastageToPackingRuns(
    tenantId: string,
    tankLotId: string,
    wastageCost: number,
  ) {
    if (wastageCost <= 0) return [];

    const runs = await this.prisma.manufacturePackingRun.findMany({
      where: { tenantId, tankLotId },
      orderBy: { packedAt: 'asc' },
    });
    const totalHoney = runs.reduce((s, r) => s + Number(r.honeyKgUsed), 0);
    if (totalHoney <= 0) return [];

    const updates: Array<{
      runNo: string;
      wastageAllocated: number;
      trueUnitCost: number;
    }> = [];

    for (const run of runs) {
      const share =
        Math.round((Number(run.honeyKgUsed) / totalHoney) * wastageCost * 100) / 100;
      const trueTotal = Number(run.totalCost) + share;
      const trueUnit = Math.round((trueTotal / run.qtyBottles) * 10000) / 10000;

      await this.prisma.manufacturePackingRun.update({
        where: { id: run.id },
        data: { unitCost: trueUnit },
      });

      if (run.productionBatchId) {
        await this.prisma.manufactureProductionBatch.update({
          where: { id: run.productionBatchId },
          data: { unitCost: trueUnit },
        });
        const batch = await this.prisma.manufactureProductionBatch.findUnique({
          where: { id: run.productionBatchId },
          select: { workOrderId: true },
        });
        if (batch?.workOrderId) {
          await this.prisma.manufactureWorkOrder.update({
            where: { id: batch.workOrderId },
            data: { fgUnitCost: trueUnit },
          });
        }
      }

      updates.push({
        runNo: run.runNo,
        wastageAllocated: share,
        trueUnitCost: trueUnit,
      });
    }

    return updates;
  }

  async emptyTank(tenantId: string, tankId: string, dto: EmptyTankDto, userId?: string) {
    const tank = await this.prisma.manufactureProcessingTank.findFirst({
      where: { id: tankId, tenantId },
    });
    if (!tank) throw new NotFoundException('Tank not found');

    if (
      tank.status !== ManufactureTankStatus.READY &&
      tank.status !== ManufactureTankStatus.WASTE_PENDING
    ) {
      throw new BadRequestException(
        'Tank must be sealed (ready to pack) before emptying — finish pouring & seal first',
      );
    }

    const lot = tank.activeLotId
      ? await this.prisma.manufactureTankLot.findFirst({
          where: { id: tank.activeLotId, tenantId },
        })
      : null;

    const remainingKg = Number(tank.currentHoneyKg);
    const avgCost = lot ? Number(lot.avgCostPerKg) : 0;
    const wastageKg = remainingKg;
    const wastageCost = Math.round(wastageKg * avgCost * 100) / 100;

    const packingRuns = lot
      ? await this.prisma.manufacturePackingRun.findMany({
          where: { tenantId, tankLotId: lot.id },
        })
      : [];
    const packedKgFromRuns = packingRuns.reduce((s, r) => s + Number(r.honeyKgUsed), 0);
    const packedKg = lot
      ? Math.max(0, Number(lot.totalKgSealed) - wastageKg)
      : packedKgFromRuns;

    const req = await this.prisma.manufactureTankWastageRequest.create({
      data: {
        tenantId,
        tankId: tank.id,
        tankLotId: tank.activeLotId,
        capacityKg: this.capacityKg(tank),
        filledKg: lot ? Number(lot.totalKgSealed) : remainingKg,
        packedKg,
        wastageKg,
        reason:
          dto.reason?.trim() ||
          (wastageKg > 0
            ? `Tank emptied — ${wastageKg} kg honey remaining recorded as wastage`
            : 'Tank emptied — lot closed'),
        status: ManufactureTankWastageStatus.APPROVED,
        approvedBy: userId,
        approvedAt: new Date(),
        createdBy: userId,
      },
    });

    const costUpdates = lot
      ? await this.allocateLotWastageToPackingRuns(tenantId, lot.id, wastageCost)
      : [];

    if (lot) {
      await this.prisma.manufactureTankLot.update({
        where: { id: lot.id },
        data: {
          qtyRemainingKg: 0,
          status: ManufactureTankLotStatus.CLOSED,
        },
      });
    }

    const updatedTank = await this.prisma.manufactureProcessingTank.update({
      where: { id: tank.id },
      data: {
        currentHoneyKg: 0,
        status: ManufactureTankStatus.EMPTY,
        activeLotId: null,
      },
    });

    return {
      tank: this.mapTank(updatedTank),
      wastage: {
        requestId: req.id,
        lotNo: lot?.lotNo ?? null,
        totalKgSealed: lot ? Number(lot.totalKgSealed) : 0,
        packedKg,
        wastageKg,
        wastageCost,
        avgCostPerKg: avgCost,
      },
      trueCostUpdates: costUpdates,
    };
  }

  async approveTankWastage(
    tenantId: string,
    requestId: string,
    dto: ApproveTankWastageDto,
    userId?: string,
  ) {
    const req = await this.prisma.manufactureTankWastageRequest.findFirst({
      where: { id: requestId, tenantId },
    });
    if (!req) throw new NotFoundException('Wastage request not found');
    if (req.status !== ManufactureTankWastageStatus.PENDING_L2) {
      throw new BadRequestException('Request already processed');
    }

    if (dto.approve) {
      const wastageCost =
        req.tankLotId
          ? await this.prisma.manufactureTankLot
              .findUnique({ where: { id: req.tankLotId } })
              .then((l) =>
                l
                  ? Math.round(Number(req.wastageKg) * Number(l.avgCostPerKg) * 100) / 100
                  : 0,
              )
          : 0;

      await this.prisma.manufactureTankWastageRequest.update({
        where: { id: req.id },
        data: {
          status: ManufactureTankWastageStatus.APPROVED,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });

      if (req.tankLotId && wastageCost > 0) {
        await this.allocateLotWastageToPackingRuns(tenantId, req.tankLotId, wastageCost);
      }

      await this.prisma.manufactureProcessingTank.update({
        where: { id: req.tankId },
        data: {
          currentHoneyKg: 0,
          status: ManufactureTankStatus.EMPTY,
          activeLotId: null,
        },
      });
      if (req.tankLotId) {
        await this.prisma.manufactureTankLot.update({
          where: { id: req.tankLotId },
          data: { status: ManufactureTankLotStatus.CLOSED, qtyRemainingKg: 0 },
        });
      }
    } else {
      await this.prisma.manufactureTankWastageRequest.update({
        where: { id: req.id },
        data: {
          status: ManufactureTankWastageStatus.REJECTED,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
    }

    return { ok: true };
  }

  async listWastageRequests(tenantId: string) {
    const rows = await this.prisma.manufactureTankWastageRequest.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { requests: rows };
  }
}
