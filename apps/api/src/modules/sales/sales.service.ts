import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantContext } from '@gumasta/types';
import { SalesRepository } from './repositories/sales.repository';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import { CreateSalesInvoiceDto } from './dto/create-sales-invoice.dto';

@Injectable()
export class SalesService {
  constructor(
    private readonly salesRepository: SalesRepository,
    private readonly inventoryRepository: InventoryRepository,
  ) {}

  async createInvoice(
    ctx: TenantContext,
    dto: CreateSalesInvoiceDto,
    createdBy?: string,
  ) {
    if (dto.draftRef) {
      const existing = await this.salesRepository.findByDraftRef(ctx.tenantId, dto.draftRef);
      if (existing) {
        return {
          invoiceId: existing.id,
          invoiceNo: existing.invoiceNo,
          grandTotal: Number(existing.grandTotal),
          stockPosted: true,
          idempotent: true,
        };
      }
    }

    const warehouse = await this.inventoryRepository.findWarehouse(ctx.tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    let customerName = dto.customerName ?? null;
    if (dto.customerId) {
      const customer = await this.salesRepository.findCustomer(ctx.tenantId, dto.customerId);
      if (!customer) throw new NotFoundException('Customer not found');
      customerName = customer.displayName;
    }

    const invoiceDate = new Date(dto.invoiceDate);
    const resolvedLines: Array<{
      tenantProductVariantId: string;
      productName: string;
      quantity: number;
      uom?: string;
      rate: number;
      amount: number;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < dto.lines.length; i++) {
      const line = dto.lines[i];
      const variant = await this.salesRepository.findVariantWithProduct(
        ctx.tenantId,
        line.tenantProductVariantId,
      );
      if (!variant) {
        throw new NotFoundException(`Product variant ${line.tenantProductVariantId} not found`);
      }

      const amount = Math.round(line.quantity * line.rate * 100) / 100;
      resolvedLines.push({
        tenantProductVariantId: line.tenantProductVariantId,
        productName: `${variant.tenantProduct.name} ${variant.variantName}`.trim(),
        quantity: line.quantity,
        uom: line.uom,
        rate: line.rate,
        amount,
        sortOrder: i,
      });
    }

    const subtotal = resolvedLines.reduce((sum, l) => sum + l.amount, 0);
    const taxAmount = 0;
    const grandTotal = subtotal + taxAmount;

    const count = await this.salesRepository.countInvoicesOnDate(ctx.tenantId, invoiceDate);
    const datePart = dto.invoiceDate.replace(/-/g, '');
    const invoiceNo = `SI-${datePart}-${String(count + 1).padStart(4, '0')}`;

    const invoice = await this.salesRepository.createInvoice({
      tenantId: ctx.tenantId,
      branchId: ctx.branchId ?? warehouse.branchId,
      warehouseId: dto.warehouseId,
      invoiceNo,
      invoiceDate,
      customerId: dto.customerId ?? null,
      customerName,
      source: dto.source,
      draftRef: dto.draftRef,
      subtotal,
      taxAmount,
      grandTotal,
      createdBy,
      lines: resolvedLines,
    });

    for (const line of resolvedLines) {
      await this.inventoryRepository.postSaleOut({
        tenantId: ctx.tenantId,
        warehouseId: dto.warehouseId,
        variantId: line.tenantProductVariantId,
        quantityOut: line.quantity,
        entryDate: invoiceDate,
        unitCost: line.rate,
        notes: `Sales ${invoiceNo}`,
        createdBy,
      });
    }

    if (dto.customerId && grandTotal > 0) {
      await this.salesRepository.incrementCustomerOutstanding(dto.customerId, grandTotal);
    }

    return {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      grandTotal: Number(invoice.grandTotal),
      stockPosted: true,
    };
  }

  async getFastMovers(ctx: TenantContext, limit = 20, days = 30) {
    const rows = await this.salesRepository.findFastMovers(ctx.tenantId, days, limit);
    return rows.map((row) => ({
      variantId: row.variant_id,
      productName: row.product_name,
      variantName: row.variant_name,
      displayName: `${row.product_name} ${row.variant_name}`.trim(),
      totalQty: Number(row.total_qty),
      invoiceCount: Number(row.invoice_count),
    }));
  }
}
