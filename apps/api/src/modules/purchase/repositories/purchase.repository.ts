import { Injectable } from '@nestjs/common';
import { PurchaseSource } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';

export type CreatePurchaseInvoiceData = {
  tenantId: string;
  branchId?: string;
  warehouseId?: string;
  purchaseNo: string;
  supplierId?: string | null;
  supplierName?: string | null;
  externalInvoiceNo?: string | null;
  invoiceDate: Date;
  source: PurchaseSource;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  notes?: string | null;
  createdBy?: string;
  lines: Array<{
    tenantProductVariantId?: string | null;
    productName: string;
    quantity: number;
    uom?: string;
    rate: number;
    amount: number;
    gstRateId?: string;
    sortOrder: number;
  }>;
};

@Injectable()
export class PurchaseRepository {
  constructor(private readonly prisma: PrismaService) {}

  countPurchasesOnDate(tenantId: string, invoiceDate: Date) {
    return this.prisma.purchaseInvoice.count({
      where: { tenantId, invoiceDate },
    });
  }

  createPurchase(data: CreatePurchaseInvoiceData) {
    return this.prisma.purchaseInvoice.create({
      data: {
        tenantId: data.tenantId,
        branchId: data.branchId,
        warehouseId: data.warehouseId,
        purchaseNo: data.purchaseNo,
        supplierId: data.supplierId,
        supplierName: data.supplierName,
        externalInvoiceNo: data.externalInvoiceNo,
        invoiceDate: data.invoiceDate,
        source: data.source,
        subtotal: data.subtotal,
        taxAmount: data.taxAmount,
        grandTotal: data.grandTotal,
        notes: data.notes ?? null,
        createdBy: data.createdBy,
        lines: {
          create: data.lines.map((line) => ({
            tenantProductVariantId: line.tenantProductVariantId,
            productName: line.productName,
            quantity: line.quantity,
            uom: line.uom,
            rate: line.rate,
            amount: line.amount,
            gstRateId: line.gstRateId,
            sortOrder: line.sortOrder,
          })),
        },
      },
      include: { lines: true },
    });
  }

  findVariantWithProduct(tenantId: string, variantId: string) {
    return this.prisma.tenantProductVariant.findFirst({
      where: { id: variantId, tenantId, deletedAt: null, isActive: true },
      include: { tenantProduct: { select: { name: true } } },
    });
  }

  findSupplier(tenantId: string, supplierId: string) {
    return this.prisma.businessPartner.findFirst({
      where: {
        id: supplierId,
        tenantId,
        deletedAt: null,
        roles: { some: { role: { in: ['VENDOR', 'CUSTOMER_VENDOR'] } } },
      },
    });
  }
}
