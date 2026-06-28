import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { TenantContext } from '@gumasta/types';
import { InventoryRepository } from './repositories/inventory.repository';
import {
  CreateOpeningStockDto,
  StockQueryDto,
  StockRegisterQueryDto,
  StockLedgerQueryDto,
  StockQuantityUom,
} from '../catalog/tenant-product/dto/tenant-product.dto';

type WarehouseInfo = {
  id: string;
  name: string;
  code: string;
  branchId: string;
  branch: { id: string; name: string; code: string };
};

@Injectable()
export class InventoryService {
  constructor(private readonly inventoryRepository: InventoryRepository) {}

  private async getWarehouseMap(tenantId: string, branchId?: string) {
    const warehouses = await this.inventoryRepository.findWarehouses(tenantId, branchId);
    return new Map(warehouses.map((w) => [w.id, w as WarehouseInfo]));
  }

  private resolveWarehouseIds(
    warehouseMap: Map<string, WarehouseInfo>,
    warehouseId?: string,
    branchId?: string,
  ) {
    if (warehouseId) return [warehouseId];
    if (branchId) return Array.from(warehouseMap.keys());
    return undefined;
  }

  private mapBalanceRow(
    row: {
      warehouseId: string;
      quantityOnHand: unknown;
      tenantProductVariant: {
        unitsPerCarton: unknown;
        mrp: unknown;
        sellingPrice: unknown;
        [key: string]: unknown;
      };
      [key: string]: unknown;
    },
    warehouseMap: Map<string, WarehouseInfo>,
  ) {
    const warehouse = warehouseMap.get(row.warehouseId);
    const unitsPerCarton = row.tenantProductVariant.unitsPerCarton;
    const qty = Number(row.quantityOnHand);

    return {
      ...row,
      quantityOnHand: qty,
      cartonQuantity:
        unitsPerCarton && Number(unitsPerCarton) > 0 ? qty / Number(unitsPerCarton) : null,
      warehouse: warehouse
        ? {
            id: warehouse.id,
            name: warehouse.name,
            code: warehouse.code,
            branchId: warehouse.branchId,
            branchName: warehouse.branch.name,
            branchCode: warehouse.branch.code,
          }
        : { id: row.warehouseId },
      tenantProductVariant: {
        ...row.tenantProductVariant,
        mrp: row.tenantProductVariant.mrp ? Number(row.tenantProductVariant.mrp) : null,
        sellingPrice: row.tenantProductVariant.sellingPrice
          ? Number(row.tenantProductVariant.sellingPrice)
          : null,
        unitsPerCarton: unitsPerCarton ? Number(unitsPerCarton) : null,
      },
    };
  }

  private mapRegisterVariant(
    variant: {
      id: string;
      variantName: string;
      sku: string | null;
      barcode: string | null;
      cartonBarcode: string | null;
      mrp: unknown;
      sellingPrice: unknown;
      unitsPerCarton: unknown;
      baseUom: unknown;
      cartonUom: unknown;
      tenantProduct: { id: string; code: string; name: string };
      stockBalances: Array<{ warehouseId: string; quantityOnHand: unknown }>;
    },
    warehouseMap: Map<string, WarehouseInfo>,
  ) {
    const unitsPerCarton = variant.unitsPerCarton ? Number(variant.unitsPerCarton) : null;

    const warehouses = variant.stockBalances.map((bal) => {
      const wh = warehouseMap.get(bal.warehouseId);
      const qty = Number(bal.quantityOnHand);
      return {
        warehouseId: bal.warehouseId,
        warehouseName: wh?.name ?? null,
        warehouseCode: wh?.code ?? null,
        branchId: wh?.branchId ?? null,
        branchName: wh?.branch.name ?? null,
        quantityOnHand: qty,
        cartonQuantity: unitsPerCarton && unitsPerCarton > 0 ? qty / unitsPerCarton : null,
      };
    });

    const totalQuantityOnHand = warehouses.reduce((sum, w) => sum + w.quantityOnHand, 0);

    return {
      tenantProductVariantId: variant.id,
      product: variant.tenantProduct,
      variant: {
        variantName: variant.variantName,
        sku: variant.sku,
        barcode: variant.barcode,
        cartonBarcode: variant.cartonBarcode,
        mrp: variant.mrp ? Number(variant.mrp) : null,
        sellingPrice: variant.sellingPrice ? Number(variant.sellingPrice) : null,
        unitsPerCarton,
        baseUom: variant.baseUom,
        cartonUom: variant.cartonUom,
      },
      totalQuantityOnHand,
      totalCartonQuantity:
        unitsPerCarton && unitsPerCarton > 0 ? totalQuantityOnHand / unitsPerCarton : null,
      warehouses,
    };
  }

  async createOpeningStock(
    ctx: TenantContext,
    dto: CreateOpeningStockDto,
    createdBy?: string,
  ) {
    const warehouse = await this.inventoryRepository.findWarehouse(ctx.tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    const entryDate = new Date(dto.entryDate);
    const results = [];

    for (const line of dto.lines) {
      const variant = await this.inventoryRepository.findVariant(
        ctx.tenantId,
        line.tenantProductVariantId,
      );
      if (!variant) {
        throw new NotFoundException(`Variant ${line.tenantProductVariantId} not found`);
      }

      const quantityUom = line.quantityUom ?? StockQuantityUom.BASE;
      let quantityInBase = line.quantity;

      if (quantityUom === StockQuantityUom.CARTON) {
        if (!variant.unitsPerCarton) {
          throw new BadRequestException(
            `Variant ${variant.variantName} has no carton packing (unitsPerCarton)`,
          );
        }
        quantityInBase = line.quantity * Number(variant.unitsPerCarton);
      }

      const balance = await this.inventoryRepository.upsertOpeningStock({
        tenantId: ctx.tenantId,
        warehouseId: dto.warehouseId,
        variantId: line.tenantProductVariantId,
        entryDate,
        quantityInBase,
        unitCost: line.unitCost,
        notes: dto.notes,
        createdBy,
      });

      results.push({
        tenantProductVariantId: line.tenantProductVariantId,
        inputQuantity: line.quantity,
        quantityUom,
        quantityInBase,
        balance: Number(balance.quantityOnHand),
      });
    }

    return {
      warehouseId: dto.warehouseId,
      entryDate: dto.entryDate,
      lines: results,
    };
  }

  async getStock(ctx: TenantContext, query: StockQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const warehouseMap = await this.getWarehouseMap(ctx.tenantId, query.branchId);
    const warehouseIds = this.resolveWarehouseIds(
      warehouseMap,
      query.warehouseId,
      query.branchId,
    );

    const stockOpts = {
      warehouseId: query.warehouseId,
      branchId: query.branchId,
      warehouseIds,
      variantId: query.tenantProductVariantId,
      tenantProductId: query.tenantProductId,
      search: query.search,
    };

    const [data, total] = await Promise.all([
      this.inventoryRepository.findStock(ctx.tenantId, skip, limit, stockOpts),
      this.inventoryRepository.countStock(ctx.tenantId, stockOpts),
    ]);

    return {
      data: data.map((row) => this.mapBalanceRow(row, warehouseMap)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getStockRegister(ctx: TenantContext, query: StockRegisterQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const warehouseMap = await this.getWarehouseMap(ctx.tenantId, query.branchId);
    const warehouseIds = this.resolveWarehouseIds(
      warehouseMap,
      query.warehouseId,
      query.branchId,
    );

    const registerOpts = {
      search: query.search,
      tenantProductId: query.tenantProductId,
      onlyInStock: query.onlyInStock ?? true,
      warehouseIds,
    };

    const [variants, total] = await Promise.all([
      this.inventoryRepository.findStockRegisterVariants(ctx.tenantId, skip, limit, registerOpts),
      this.inventoryRepository.countStockRegisterVariants(ctx.tenantId, registerOpts),
    ]);

    return {
      data: variants.map((v) => this.mapRegisterVariant(v, warehouseMap)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getVariantStockRegister(
    ctx: TenantContext,
    variantId: string,
    query: StockRegisterQueryDto,
  ) {
    const warehouseMap = await this.getWarehouseMap(ctx.tenantId, query.branchId);
    const warehouseIds = this.resolveWarehouseIds(
      warehouseMap,
      query.warehouseId,
      query.branchId,
    );

    const variant = await this.inventoryRepository.findVariantRegister(
      ctx.tenantId,
      variantId,
      warehouseIds,
    );
    if (!variant) throw new NotFoundException('Variant not found');

    return this.mapRegisterVariant(variant, warehouseMap);
  }

  getStockSummary(ctx: TenantContext) {
    return this.inventoryRepository.getStockSummaryByBranch(ctx.tenantId);
  }

  async getStockLedger(ctx: TenantContext, query: StockLedgerQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const fromDate = query.fromDate ? new Date(query.fromDate) : undefined;
    const toDate = query.toDate ? new Date(query.toDate) : undefined;
    const warehouseMap = await this.getWarehouseMap(ctx.tenantId);

    const [data, total] = await Promise.all([
      this.inventoryRepository.findLedger(
        ctx.tenantId,
        skip,
        limit,
        query.warehouseId,
        query.tenantProductVariantId,
        fromDate,
        toDate,
      ),
      this.inventoryRepository.countLedger(
        ctx.tenantId,
        query.warehouseId,
        query.tenantProductVariantId,
        fromDate,
        toDate,
      ),
    ]);

    return {
      data: data.map((row) => {
        const warehouse = warehouseMap.get(row.warehouseId);
        return {
          ...row,
          quantityIn: Number(row.quantityIn),
          quantityOut: Number(row.quantityOut),
          balanceAfter: Number(row.balanceAfter),
          unitCost: row.unitCost ? Number(row.unitCost) : null,
          warehouse: warehouse
            ? {
                id: warehouse.id,
                name: warehouse.name,
                code: warehouse.code,
                branchName: warehouse.branch.name,
              }
            : { id: row.warehouseId },
        };
      }),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
