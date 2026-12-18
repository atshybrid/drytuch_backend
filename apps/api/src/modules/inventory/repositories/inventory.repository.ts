import { Injectable } from '@nestjs/common';
import { Prisma, StockEntryType } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';

@Injectable()
export class InventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  findWarehouse(tenantId: string, warehouseId: string) {
    return this.prisma.warehouse.findFirst({
      where: { id: warehouseId, tenantId, deletedAt: null },
      include: { branch: { select: { id: true, name: true, code: true } } },
    });
  }

  findWarehouses(tenantId: string, branchId?: string) {
    return this.prisma.warehouse.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(branchId && { branchId }),
      },
      select: {
        id: true,
        name: true,
        code: true,
        branchId: true,
        branch: { select: { id: true, name: true, code: true } },
      },
    });
  }

  findVariant(tenantId: string, variantId: string) {
    return this.prisma.tenantProductVariant.findFirst({
      where: { id: variantId, tenantId, deletedAt: null, isActive: true },
    });
  }

  findStockBalance(tenantId: string, warehouseId: string, variantId: string) {
    return this.prisma.stockBalance.findUnique({
      where: {
        tenantId_warehouseId_tenantProductVariantId: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
        },
      },
    });
  }

  async upsertOpeningStock(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    entryDate: Date;
    quantityInBase: number;
    unitCost?: number;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityInBase, entryDate, unitCost, notes, createdBy } =
      params;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const newQty = Number(existing?.quantityOnHand ?? 0) + quantityInBase;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: quantityInBase,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.OPENING,
          entryDate,
          quantityIn: quantityInBase,
          quantityOut: 0,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postSaleOut(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityOut: number;
    entryDate: Date;
    unitCost?: number;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityOut, entryDate, unitCost, notes, createdBy } =
      params;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const currentQty = Number(existing?.quantityOnHand ?? 0);
      const newQty = currentQty - quantityOut;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: -quantityOut,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.SALE,
          entryDate,
          quantityIn: 0,
          quantityOut,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postAdjustment(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityDelta: number;
    entryDate: Date;
    unitCost?: number;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityDelta, entryDate, unitCost, notes, createdBy } =
      params;
    if (quantityDelta === 0) return null;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const currentQty = Number(existing?.quantityOnHand ?? 0);
      const newQty = currentQty + quantityDelta;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: quantityDelta,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.ADJUSTMENT,
          entryDate,
          quantityIn: quantityDelta > 0 ? quantityDelta : 0,
          quantityOut: quantityDelta < 0 ? Math.abs(quantityDelta) : 0,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postProductionOut(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityOut: number;
    entryDate: Date;
    unitCost?: number;
    rawLotId?: string;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityOut, entryDate, unitCost, rawLotId, notes, createdBy } =
      params;

    return this.prisma.$transaction(async (tx) => {
      await this.lockStockBalance(tx, tenantId, warehouseId, variantId);

      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const currentQty = Number(existing?.quantityOnHand ?? 0);
      if (currentQty < quantityOut) {
        throw new Error(`Insufficient stock: need ${quantityOut}, have ${currentQty}`);
      }
      const newQty = currentQty - quantityOut;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: -quantityOut,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.PRODUCTION_OUT,
          entryDate,
          quantityIn: 0,
          quantityOut,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          rawLotId,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postProductionIn(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityIn: number;
    entryDate: Date;
    unitCost?: number;
    productionBatchId?: string;
    notes?: string;
    createdBy?: string;
  }) {
    const {
      tenantId,
      warehouseId,
      variantId,
      quantityIn,
      entryDate,
      unitCost,
      productionBatchId,
      notes,
      createdBy,
    } = params;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const newQty = Number(existing?.quantityOnHand ?? 0) + quantityIn;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: quantityIn,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.PRODUCTION_IN,
          entryDate,
          quantityIn,
          quantityOut: 0,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          productionBatchId,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postWasteOut(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityOut: number;
    entryDate: Date;
    unitCost?: number;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityOut, entryDate, unitCost, notes, createdBy } =
      params;

    return this.prisma.$transaction(async (tx) => {
      await this.lockStockBalance(tx, tenantId, warehouseId, variantId);

      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const currentQty = Number(existing?.quantityOnHand ?? 0);
      if (currentQty < quantityOut) {
        throw new Error(`Insufficient stock: need ${quantityOut}, have ${currentQty}`);
      }
      const newQty = currentQty - quantityOut;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: -quantityOut,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.WASTE,
          entryDate,
          quantityIn: 0,
          quantityOut,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postPurchaseIn(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityIn: number;
    entryDate: Date;
    unitCost?: number;
    rawLotId?: string;
    notes?: string;
    createdBy?: string;
  }) {
    const {
      tenantId,
      warehouseId,
      variantId,
      quantityIn,
      entryDate,
      unitCost,
      rawLotId,
      notes,
      createdBy,
    } = params;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const newQty = Number(existing?.quantityOnHand ?? 0) + quantityIn;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: quantityIn,
        },
        update: {
          quantityOnHand: newQty,
        },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.PURCHASE,
          entryDate,
          quantityIn,
          quantityOut: 0,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          rawLotId,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  findDefaultWarehouse(tenantId: string) {
    return this.prisma.warehouse.findFirst({
      where: { tenantId, deletedAt: null, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
  }

  private resolveWarehouseIds(
    warehouseId?: string,
    branchId?: string,
    branchWarehouseIds?: string[],
  ): string[] | undefined {
    if (warehouseId) return [warehouseId];
    if (branchId && branchWarehouseIds?.length) return branchWarehouseIds;
    return undefined;
  }

  private buildStockBalanceWhere(
    tenantId: string,
    opts: {
      warehouseId?: string;
      branchId?: string;
      warehouseIds?: string[];
      variantId?: string;
      tenantProductId?: string;
      search?: string;
    },
  ): Prisma.StockBalanceWhereInput {
    const ids = opts.warehouseIds ?? this.resolveWarehouseIds(opts.warehouseId, opts.branchId);
    const where: Prisma.StockBalanceWhereInput = { tenantId };

    if (ids?.length === 1) where.warehouseId = ids[0];
    else if (ids && ids.length > 1) where.warehouseId = { in: ids };

    if (opts.variantId) where.tenantProductVariantId = opts.variantId;

    const variantFilter: Prisma.TenantProductVariantWhereInput = { deletedAt: null };
    if (opts.tenantProductId) variantFilter.tenantProductId = opts.tenantProductId;

    if (opts.search) {
      variantFilter.OR = [
        { variantName: { contains: opts.search, mode: 'insensitive' } },
        { sku: { contains: opts.search, mode: 'insensitive' } },
        { barcode: { contains: opts.search, mode: 'insensitive' } },
        { cartonBarcode: { contains: opts.search, mode: 'insensitive' } },
        { tenantProduct: { name: { contains: opts.search, mode: 'insensitive' } } },
        { tenantProduct: { code: { contains: opts.search, mode: 'insensitive' } } },
      ];
    }

    if (opts.tenantProductId || opts.search) {
      where.tenantProductVariant = variantFilter;
    }

    return where;
  }

  findStock(
    tenantId: string,
    skip: number,
    limit: number,
    opts: {
      warehouseId?: string;
      branchId?: string;
      warehouseIds?: string[];
      variantId?: string;
      tenantProductId?: string;
      search?: string;
    },
  ) {
    return this.prisma.stockBalance.findMany({
      where: this.buildStockBalanceWhere(tenantId, opts),
      include: {
        tenantProductVariant: {
          include: {
            baseUom: { select: { id: true, code: true, symbol: true } },
            cartonUom: { select: { id: true, code: true, symbol: true } },
            tenantProduct: { select: { id: true, code: true, name: true } },
          },
        },
      },
      skip,
      take: limit,
      orderBy: [
        { tenantProductVariant: { tenantProduct: { name: 'asc' } } },
        { tenantProductVariant: { variantName: 'asc' } },
      ],
    });
  }

  countStock(
    tenantId: string,
    opts: {
      warehouseId?: string;
      branchId?: string;
      warehouseIds?: string[];
      variantId?: string;
      tenantProductId?: string;
      search?: string;
    },
  ) {
    return this.prisma.stockBalance.count({
      where: this.buildStockBalanceWhere(tenantId, opts),
    });
  }

  findStockRegisterVariants(
    tenantId: string,
    skip: number,
    limit: number,
    opts: {
      search?: string;
      tenantProductId?: string;
      onlyInStock?: boolean;
      warehouseIds?: string[];
    },
  ) {
    const onlyInStock = opts.onlyInStock ?? true;
    const balanceSome: Prisma.StockBalanceWhereInput = { tenantId };
    if (opts.warehouseIds?.length) balanceSome.warehouseId = { in: opts.warehouseIds };
    if (onlyInStock) balanceSome.quantityOnHand = { gt: 0 };

    const where: Prisma.TenantProductVariantWhereInput = {
      tenantId,
      deletedAt: null,
      isActive: true,
      ...(opts.tenantProductId && { tenantProductId: opts.tenantProductId }),
      ...(onlyInStock && { stockBalances: { some: balanceSome } }),
      ...(opts.search && {
        OR: [
          { variantName: { contains: opts.search, mode: 'insensitive' } },
          { sku: { contains: opts.search, mode: 'insensitive' } },
          { barcode: { contains: opts.search, mode: 'insensitive' } },
          { cartonBarcode: { contains: opts.search, mode: 'insensitive' } },
          { tenantProduct: { name: { contains: opts.search, mode: 'insensitive' } } },
          { tenantProduct: { code: { contains: opts.search, mode: 'insensitive' } } },
        ],
      }),
    };

    return this.prisma.tenantProductVariant.findMany({
      where,
      include: {
        baseUom: { select: { id: true, code: true, name: true, symbol: true } },
        cartonUom: { select: { id: true, code: true, name: true, symbol: true } },
        tenantProduct: { select: { id: true, code: true, name: true } },
        stockBalances: {
          where: {
            tenantId,
            ...(opts.warehouseIds?.length && { warehouseId: { in: opts.warehouseIds } }),
          },
        },
      },
      skip,
      take: limit,
      orderBy: [{ tenantProduct: { name: 'asc' } }, { variantName: 'asc' }],
    });
  }

  countStockRegisterVariants(
    tenantId: string,
    opts: {
      search?: string;
      tenantProductId?: string;
      onlyInStock?: boolean;
      warehouseIds?: string[];
    },
  ) {
    const onlyInStock = opts.onlyInStock ?? true;
    const balanceSome: Prisma.StockBalanceWhereInput = { tenantId };
    if (opts.warehouseIds?.length) balanceSome.warehouseId = { in: opts.warehouseIds };
    if (onlyInStock) balanceSome.quantityOnHand = { gt: 0 };

    const where: Prisma.TenantProductVariantWhereInput = {
      tenantId,
      deletedAt: null,
      isActive: true,
      ...(opts.tenantProductId && { tenantProductId: opts.tenantProductId }),
      ...(onlyInStock && { stockBalances: { some: balanceSome } }),
      ...(opts.search && {
        OR: [
          { variantName: { contains: opts.search, mode: 'insensitive' } },
          { sku: { contains: opts.search, mode: 'insensitive' } },
          { barcode: { contains: opts.search, mode: 'insensitive' } },
          { tenantProduct: { name: { contains: opts.search, mode: 'insensitive' } } },
        ],
      }),
    };

    return this.prisma.tenantProductVariant.count({ where });
  }

  findVariantRegister(tenantId: string, variantId: string, warehouseIds?: string[]) {
    return this.prisma.tenantProductVariant.findFirst({
      where: { id: variantId, tenantId, deletedAt: null },
      include: {
        baseUom: { select: { id: true, code: true, name: true, symbol: true } },
        cartonUom: { select: { id: true, code: true, name: true, symbol: true } },
        tenantProduct: { select: { id: true, code: true, name: true } },
        stockBalances: {
          where: {
            tenantId,
            ...(warehouseIds?.length && { warehouseId: { in: warehouseIds } }),
          },
        },
      },
    });
  }

  findLedger(
    tenantId: string,
    skip: number,
    limit: number,
    warehouseId?: string,
    variantId?: string,
    fromDate?: Date,
    toDate?: Date,
  ) {
    const where: Prisma.StockLedgerEntryWhereInput = { tenantId };
    if (warehouseId) where.warehouseId = warehouseId;
    if (variantId) where.tenantProductVariantId = variantId;
    if (fromDate || toDate) {
      where.entryDate = {
        ...(fromDate && { gte: fromDate }),
        ...(toDate && { lte: toDate }),
      };
    }

    return this.prisma.stockLedgerEntry.findMany({
      where,
      include: {
        tenantProductVariant: {
          select: {
            id: true,
            variantName: true,
            sku: true,
            barcode: true,
            unitsPerCarton: true,
            mrp: true,
            sellingPrice: true,
            tenantProduct: { select: { id: true, code: true, name: true } },
          },
        },
      },
      skip,
      take: limit,
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  countLedger(
    tenantId: string,
    warehouseId?: string,
    variantId?: string,
    fromDate?: Date,
    toDate?: Date,
  ) {
    const where: Prisma.StockLedgerEntryWhereInput = { tenantId };
    if (warehouseId) where.warehouseId = warehouseId;
    if (variantId) where.tenantProductVariantId = variantId;
    if (fromDate || toDate) {
      where.entryDate = {
        ...(fromDate && { gte: fromDate }),
        ...(toDate && { lte: toDate }),
      };
    }
    return this.prisma.stockLedgerEntry.count({ where });
  }

  async getStockSummaryByBranch(tenantId: string) {
    const [warehouses, balances] = await Promise.all([
      this.prisma.warehouse.findMany({
        where: { tenantId, deletedAt: null },
        select: {
          id: true,
          name: true,
          code: true,
          branchId: true,
          branch: { select: { id: true, name: true, code: true } },
        },
      }),
      this.prisma.stockBalance.findMany({
        where: { tenantId },
        select: { warehouseId: true, quantityOnHand: true },
      }),
    ]);

    const whStats = new Map<string, { stockLines: number; totalQuantity: number }>();
    const branchAgg = new Map<
      string,
      {
        branchId: string;
        branchName: string;
        branchCode: string;
        warehouseCount: number;
        stockLineCount: number;
        totalQuantity: number;
        warehouses: Array<{ id: string; name: string; code: string; stockLines: number; totalQuantity: number }>;
      }
    >();

    for (const row of balances) {
      const qty = Number(row.quantityOnHand);
      const existing = whStats.get(row.warehouseId) ?? { stockLines: 0, totalQuantity: 0 };
      whStats.set(row.warehouseId, {
        stockLines: existing.stockLines + 1,
        totalQuantity: existing.totalQuantity + qty,
      });
    }

    for (const wh of warehouses) {
      const stats = whStats.get(wh.id) ?? { stockLines: 0, totalQuantity: 0 };
      const key = wh.branchId;
      const current = branchAgg.get(key) ?? {
        branchId: wh.branch.id,
        branchName: wh.branch.name,
        branchCode: wh.branch.code,
        warehouseCount: 0,
        stockLineCount: 0,
        totalQuantity: 0,
        warehouses: [],
      };
      current.warehouseCount += 1;
      current.stockLineCount += stats.stockLines;
      current.totalQuantity += stats.totalQuantity;
      current.warehouses.push({
        id: wh.id,
        name: wh.name,
        code: wh.code,
        stockLines: stats.stockLines,
        totalQuantity: stats.totalQuantity,
      });
      branchAgg.set(key, current);
    }

    return Array.from(branchAgg.values()).sort((a, b) => a.branchName.localeCompare(b.branchName));
  }

  async postTransferOut(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityOut: number;
    entryDate: Date;
    unitCost?: number;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityOut, entryDate, unitCost, notes, createdBy } =
      params;

    return this.prisma.$transaction(async (tx) => {
      await this.lockStockBalance(tx, tenantId, warehouseId, variantId);

      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const currentQty = Number(existing?.quantityOnHand ?? 0);
      if (currentQty < quantityOut) {
        throw new Error(`Insufficient stock: need ${quantityOut}, have ${currentQty}`);
      }
      const newQty = currentQty - quantityOut;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: -quantityOut,
        },
        update: { quantityOnHand: newQty },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.TRANSFER_OUT,
          entryDate,
          quantityIn: 0,
          quantityOut,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  async postTransferIn(params: {
    tenantId: string;
    warehouseId: string;
    variantId: string;
    quantityIn: number;
    entryDate: Date;
    unitCost?: number;
    notes?: string;
    createdBy?: string;
  }) {
    const { tenantId, warehouseId, variantId, quantityIn, entryDate, unitCost, notes, createdBy } =
      params;

    return this.prisma.$transaction(async (tx) => {
      await this.lockStockBalance(tx, tenantId, warehouseId, variantId);

      const existing = await tx.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
      });

      const newQty = Number(existing?.quantityOnHand ?? 0) + quantityIn;

      const balance = await tx.stockBalance.upsert({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: variantId,
          },
        },
        create: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          quantityOnHand: quantityIn,
        },
        update: { quantityOnHand: newQty },
      });

      await tx.stockLedgerEntry.create({
        data: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
          entryType: StockEntryType.TRANSFER_IN,
          entryDate,
          quantityIn,
          quantityOut: 0,
          balanceAfter: Number(balance.quantityOnHand),
          unitCost,
          notes,
          createdBy,
        },
      });

      return balance;
    });
  }

  private async lockStockBalance(
    tx: Prisma.TransactionClient,
    tenantId: string,
    warehouseId: string,
    variantId: string,
  ) {
    await tx.$executeRaw`
      SELECT id FROM inventory.stock_balances
      WHERE tenant_id = ${tenantId}::uuid
        AND warehouse_id = ${warehouseId}::uuid
        AND tenant_product_variant_id = ${variantId}::uuid
      FOR UPDATE
    `;
  }
}
