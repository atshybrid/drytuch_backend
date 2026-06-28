import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { TenantContext } from '@gumasta/types';
import { PurchaseRepository } from './repositories/purchase.repository';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import { CreatePurchaseDto } from './dto/create-purchase.dto';

@Injectable()
export class PurchaseService {
  constructor(
    private readonly purchaseRepository: PurchaseRepository,
    private readonly inventoryRepository: InventoryRepository,
  ) {}

  async createPurchase(
    ctx: TenantContext,
    dto: CreatePurchaseDto,
    createdBy?: string,
  ) {
    let warehouseId = dto.warehouseId;
    let branchId = ctx.branchId;

    if (warehouseId) {
      const warehouse = await this.inventoryRepository.findWarehouse(ctx.tenantId, warehouseId);
      if (!warehouse) throw new NotFoundException('Warehouse not found');
      branchId = warehouse.branchId;
    } else {
      const defaultWh = await this.inventoryRepository.findDefaultWarehouse(ctx.tenantId);
      if (!defaultWh) {
        throw new BadRequestException('No warehouse configured — pass warehouseId');
      }
      warehouseId = defaultWh.id;
      branchId = defaultWh.branchId;
    }

    let supplierName = dto.supplierName ?? null;
    if (dto.supplierId) {
      const supplier = await this.purchaseRepository.findSupplier(ctx.tenantId, dto.supplierId);
      if (!supplier) throw new NotFoundException('Supplier not found');
      supplierName = supplier.displayName;
    }

    const invoiceDate = new Date(dto.invoiceDate);
    const resolvedLines: Array<{
      tenantProductVariantId?: string | null;
      productName: string;
      quantity: number;
      uom?: string;
      rate: number;
      amount: number;
      gstRateId?: string;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < dto.lines.length; i++) {
      const line = dto.lines[i];
      let productName = line.productName;

      if (line.tenantProductVariantId) {
        const variant = await this.purchaseRepository.findVariantWithProduct(
          ctx.tenantId,
          line.tenantProductVariantId,
        );
        if (!variant) {
          throw new NotFoundException(`Product variant ${line.tenantProductVariantId} not found`);
        }
        productName = `${variant.tenantProduct.name} ${variant.variantName}`.trim();
      }

      const amount = Math.round(line.quantity * line.rate * 100) / 100;
      resolvedLines.push({
        tenantProductVariantId: line.tenantProductVariantId ?? null,
        productName,
        quantity: line.quantity,
        uom: line.uom,
        rate: line.rate,
        amount,
        gstRateId: line.gstRateId,
        sortOrder: i,
      });
    }

    const subtotal = resolvedLines.reduce((sum, l) => sum + l.amount, 0);
    const taxAmount = 0;
    const grandTotal = subtotal + taxAmount;

    const count = await this.purchaseRepository.countPurchasesOnDate(ctx.tenantId, invoiceDate);
    const datePart = dto.invoiceDate.replace(/-/g, '');
    const purchaseNo = `PI-${datePart}-${String(count + 1).padStart(4, '0')}`;

    const purchase = await this.purchaseRepository.createPurchase({
      tenantId: ctx.tenantId,
      branchId: branchId ?? undefined,
      warehouseId,
      purchaseNo,
      supplierId: dto.supplierId ?? null,
      supplierName,
      externalInvoiceNo: dto.invoiceNo ?? null,
      invoiceDate,
      source: dto.source,
      subtotal,
      taxAmount,
      grandTotal,
      createdBy,
      lines: resolvedLines,
    });

    let stockPosted = false;
    for (const line of resolvedLines) {
      if (!line.tenantProductVariantId) continue;
      await this.inventoryRepository.postPurchaseIn({
        tenantId: ctx.tenantId,
        warehouseId: warehouseId!,
        variantId: line.tenantProductVariantId,
        quantityIn: line.quantity,
        entryDate: invoiceDate,
        unitCost: line.rate,
        notes: `Purchase ${purchaseNo}`,
        createdBy,
      });
      stockPosted = true;
    }

    return {
      purchaseId: purchase.id,
      purchaseNo: purchase.purchaseNo,
      grandTotal: Number(purchase.grandTotal),
      stockPosted,
      unmatchedLines: resolvedLines.filter((l) => !l.tenantProductVariantId).length,
    };
  }
}
