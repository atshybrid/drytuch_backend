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
  loadHoneyLinkContext,
} from './manufacturing-honey-link.util';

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

  private async nextBatchNo(tenantId: string) {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const count = await this.prisma.manufactureProductionBatch.count({ where: { tenantId } });
    return `FG-${ym}-${String(count + 1).padStart(4, '0')}`;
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
    return {
      tanks: tanks.map((t) => ({
        ...this.mapTank(t),
        warehouseName: whMap.get(t.warehouseId) ?? null,
        remainingKg: Math.max(0, this.capacityKg(t) - Number(t.currentHoneyKg)),
        activeLot: t.activeLotId
          ? (() => {
              const lot = lotMap.get(t.activeLotId!);
              if (!lot) return null;
              return {
                ...lot,
                totalKgSealed: Number(lot.totalKgSealed),
                qtyRemainingKg: Number(lot.qtyRemainingKg),
                avgCostPerKg: Number(lot.avgCostPerKg),
              };
            })()
          : null,
      })),
    };
  }

  async createTank(tenantId: string, dto: CreateProcessingTankDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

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

  async listProcessableCans(tenantId: string, linkedFinishedProductId?: string) {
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

    let filtered = cans;
    if (linkedFinishedProductId) {
      const ctx = await loadHoneyLinkContext(this.prisma, tenantId);
      filtered = cans.filter((c) =>
        canMatchesFinishedProduct(
          { productId: c.productId, honeyTypeName: c.honeyTypeName },
          linkedFinishedProductId,
          ctx,
        ),
      );
    }

    return {
      cans: filtered.map((c) => ({
        ...c,
        netWeightKg: Number(c.netWeightKg),
        ratePerKg: c.ratePerKg ? Number(c.ratePerKg) : null,
        lineAmount: Number(c.lineAmount),
      })),
      linkedFinishedProductId: linkedFinishedProductId ?? null,
      totalAvailable: cans.length,
      matchedCount: filtered.length,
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

    const linkedFgId =
      dto.linkedFinishedProductId ??
      existingLot?.linkedFinishedProductId ??
      null;

    if (!linkedFgId && !existingLot) {
      throw new BadRequestException(
        'Select finished goods product for this tank fill — rose petal tank cannot take ginger honey cans',
      );
    }

    if (linkedFgId) {
      const ctx = await loadHoneyLinkContext(this.prisma, tenantId);
      if (!canMatchesFinishedProduct(can, linkedFgId, ctx)) {
        const fgName =
          (await this.prisma.tenantProduct.findUnique({
            where: { id: linkedFgId },
            select: { name: true },
          }))?.name ?? 'selected finished goods';
        throw new BadRequestException(
          `This can does not match ${fgName} — pour only compatible raw honey cans`,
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
          linkedFinishedProductId: linkedFgId,
          createdBy: userId,
        },
      });
      lotId = lot.id;
    } else if (existingLot) {
      await this.prisma.manufactureTankLot.update({
        where: { id: existingLot.id },
        data: {
          sourceProductId: existingLot.sourceProductId ?? can.productId,
          linkedFinishedProductId:
            existingLot.linkedFinishedProductId ?? linkedFgId,
        },
      });
    }

    const costPerKg = can.ratePerKg ? Number(can.ratePerKg) : 0;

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

    const productIds = [
      ...new Set(
        lots.flatMap((l) => [l.sourceProductId, l.linkedFinishedProductId].filter(Boolean) as string[]),
      ),
    ];
    const products = productIds.length
      ? await this.prisma.tenantProduct.findMany({
          where: { id: { in: productIds } },
          select: { id: true, name: true, code: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p]));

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
        compatibleBomIds: l.linkedFinishedProductId
          ? compatibleBomIdsForFinishedProduct(ctx, l.linkedFinishedProductId)
          : [],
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

    const productMap = new Map(
      (
        await this.prisma.tenantProduct.findMany({
          where: { id: { in: productIds } },
          select: { id: true, name: true },
        })
      ).map((p) => [p.id, p.name]),
    );

    const addPack = (productId: string | null, qty: number, perUnit?: number) => {
      if (!productId || qty <= 0) return;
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

    const variant = await this.prisma.tenantProductVariant.findFirst({
      where: { tenantId, tenantProductId: bom.finishedProductId, deletedAt: null, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!variant) throw new BadRequestException('Finished good variant not found');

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
        batchNo: await this.nextBatchNo(tenantId),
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
      select: { id: true, code: true, name: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));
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
