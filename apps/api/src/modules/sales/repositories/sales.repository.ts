import { Injectable } from '@nestjs/common';
import { Prisma, SalesInvoiceSource } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';

export type CreateSalesInvoiceData = {
  tenantId: string;
  branchId?: string;
  warehouseId: string;
  invoiceNo: string;
  invoiceDate: Date;
  customerId?: string | null;
  customerName?: string | null;
  source: SalesInvoiceSource;
  draftRef?: string;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  createdBy?: string;
  lines: Array<{
    tenantProductVariantId: string;
    productName: string;
    quantity: number;
    uom?: string;
    rate: number;
    amount: number;
    sortOrder: number;
  }>;
};

@Injectable()
export class SalesRepository {
  constructor(private readonly prisma: PrismaService) {}

  countInvoicesOnDate(tenantId: string, invoiceDate: Date) {
    return this.prisma.salesInvoice.count({
      where: { tenantId, invoiceDate },
    });
  }

  findByDraftRef(tenantId: string, draftRef: string) {
    return this.prisma.salesInvoice.findFirst({
      where: { tenantId, draftRef },
      include: { lines: true },
    });
  }

  createInvoice(data: CreateSalesInvoiceData) {
    return this.prisma.salesInvoice.create({
      data: {
        tenantId: data.tenantId,
        branchId: data.branchId,
        warehouseId: data.warehouseId,
        invoiceNo: data.invoiceNo,
        invoiceDate: data.invoiceDate,
        customerId: data.customerId,
        customerName: data.customerName,
        source: data.source,
        draftRef: data.draftRef,
        subtotal: data.subtotal,
        taxAmount: data.taxAmount,
        grandTotal: data.grandTotal,
        createdBy: data.createdBy,
        lines: {
          create: data.lines.map((line) => ({
            tenantProductVariantId: line.tenantProductVariantId,
            productName: line.productName,
            quantity: line.quantity,
            uom: line.uom,
            rate: line.rate,
            amount: line.amount,
            sortOrder: line.sortOrder,
          })),
        },
      },
      include: { lines: true },
    });
  }

  incrementCustomerOutstanding(customerId: string, amount: number) {
    return this.prisma.businessPartner.update({
      where: { id: customerId },
      data: { currentOutstanding: { increment: amount } },
    });
  }

  findVariantWithProduct(tenantId: string, variantId: string) {
    return this.prisma.tenantProductVariant.findFirst({
      where: { id: variantId, tenantId, deletedAt: null, isActive: true },
      include: { tenantProduct: { select: { name: true } } },
    });
  }

  findCustomer(tenantId: string, customerId: string) {
    return this.prisma.businessPartner.findFirst({
      where: {
        id: customerId,
        tenantId,
        deletedAt: null,
        roles: { some: { role: 'CUSTOMER' } },
      },
    });
  }

  findFastMovers(tenantId: string, days: number, limit: number) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return this.prisma.$queryRaw<
      Array<{
        variant_id: string;
        product_name: string;
        variant_name: string;
        total_qty: Prisma.Decimal;
        invoice_count: bigint;
      }>
    >`
      SELECT
        l.tenant_product_variant_id AS variant_id,
        tp.name AS product_name,
        v.variant_name,
        SUM(l.quantity) AS total_qty,
        COUNT(DISTINCT i.id) AS invoice_count
      FROM sales.sales_invoice_lines l
      JOIN sales.sales_invoices i ON i.id = l.sales_invoice_id
      JOIN catalog.tenant_product_variants v ON v.id = l.tenant_product_variant_id
      JOIN catalog.tenant_products tp ON tp.id = v.tenant_product_id
      WHERE i.tenant_id = ${tenantId}::uuid
        AND i.status = 'CONFIRMED'
        AND i.invoice_date >= ${since}::date
      GROUP BY l.tenant_product_variant_id, tp.name, v.variant_name
      ORDER BY total_qty DESC
      LIMIT ${limit}
    `;
  }
}
