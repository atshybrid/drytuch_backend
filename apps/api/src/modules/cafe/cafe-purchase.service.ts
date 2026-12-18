import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CafePurchaseOrderStatus,
  CafePurchasePaymentStatus,
  CafePurchaseReceiptStatus,
  CafeStockMovementType,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CafePurchaseInvoiceDto,
  CafePurchasePaymentDto,
  CafeSupplierDto,
  CreateCafePurchaseOrderDto,
  CreateCafePurchaseReceiptDto,
  UpdateCafePurchaseOrderDto,
} from './dto/cafe-purchase.dto';
import { CafeTreasuryService } from './cafe-treasury.service';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function calcLine(qty: number, rate: number, discount: number, gstPercent: number) {
  const lineSubtotal = round2(Math.max(0, qty * rate - discount));
  const lineTax = round2(lineSubtotal * (gstPercent / 100));
  const lineTotal = round2(lineSubtotal + lineTax);
  return { lineSubtotal, lineTax, lineTotal };
}

@Injectable()
export class CafePurchaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treasury: CafeTreasuryService,
  ) {}

  // ── Suppliers ───────────────────────────────────────────────

  async listSuppliers(tenantId: string, includeInactive = false) {
    const suppliers = await this.prisma.cafeSupplier.findMany({
      where: { tenantId, deletedAt: null, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: { name: 'asc' },
    });
    return { suppliers };
  }

  async createSupplier(tenantId: string, dto: CafeSupplierDto) {
    const supplier = await this.prisma.cafeSupplier.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        gstin: dto.gstin?.trim() || null,
        phone: dto.phone?.trim() || null,
        email: dto.email?.trim() || null,
        address: dto.address?.trim() || null,
        paymentTerms: dto.paymentTerms?.trim() || null,
      },
    });
    return { supplier };
  }

  async updateSupplier(tenantId: string, id: string, dto: Partial<CafeSupplierDto>) {
    const existing = await this.prisma.cafeSupplier.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Supplier not found');
    const supplier = await this.prisma.cafeSupplier.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.gstin != null ? { gstin: dto.gstin.trim() || null } : {}),
        ...(dto.phone != null ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.email != null ? { email: dto.email.trim() || null } : {}),
        ...(dto.address != null ? { address: dto.address.trim() || null } : {}),
        ...(dto.paymentTerms != null ? { paymentTerms: dto.paymentTerms.trim() || null } : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });
    return { supplier };
  }

  // ── Purchase orders ─────────────────────────────────────────

  private async nextPoNo(tenantId: string) {
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    const last = await this.prisma.cafePurchaseOrder.findFirst({
      where: { tenantId, poNo: { startsWith: prefix } },
      orderBy: { poNo: 'desc' },
    });
    const n = last ? Number(last.poNo.replace(prefix, '')) + 1 : 1;
    return `${prefix}${String(n).padStart(4, '0')}`;
  }

  private async nextReceiptNo(tenantId: string) {
    const year = new Date().getFullYear();
    const prefix = `GRN-${year}-`;
    const last = await this.prisma.cafePurchaseReceipt.findFirst({
      where: { tenantId, receiptNo: { startsWith: prefix } },
      orderBy: { receiptNo: 'desc' },
    });
    const n = last ? Number(last.receiptNo.replace(prefix, '')) + 1 : 1;
    return `${prefix}${String(n).padStart(4, '0')}`;
  }

  private async resolveLines(tenantId: string, lines: CreateCafePurchaseOrderDto['lines']) {
    if (!lines?.length) throw new BadRequestException('At least one line is required');
    const resolved = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const material = await this.prisma.cafeRawMaterial.findFirst({
        where: { id: l.materialId, tenantId, isActive: true },
      });
      if (!material) throw new BadRequestException(`Material not found: ${l.materialId}`);
      const qty = Number(l.quantity);
      const rate = Number(l.rate);
      const discount = Number(l.discountAmount ?? 0);
      const gst = Number(l.gstPercent ?? 0);
      const { lineSubtotal, lineTax, lineTotal } = calcLine(qty, rate, discount, gst);
      resolved.push({
        materialId: material.id,
        materialName: material.name,
        unit: material.unit,
        quantityOrdered: qty,
        rate,
        gstPercent: gst,
        discountAmount: discount,
        lineSubtotal,
        lineTax,
        lineTotal,
        sortOrder: i,
      });
    }
    return resolved;
  }

  private totalsFromLines(
    lines: Array<{ lineSubtotal: number; lineTax: number; lineTotal: number }>,
    orderDiscount = 0,
  ) {
    const subtotal = round2(lines.reduce((s, l) => s + l.lineSubtotal, 0));
    const taxAmount = round2(lines.reduce((s, l) => s + l.lineTax, 0));
    const totalAmount = round2(subtotal + taxAmount - orderDiscount);
    return { subtotal, taxAmount, discountAmount: orderDiscount, totalAmount };
  }

  private async getOrder(tenantId: string, id: string) {
    const order = await this.prisma.cafePurchaseOrder.findFirst({
      where: { id, tenantId },
      include: {
        supplier: true,
        lines: { orderBy: { sortOrder: 'asc' } },
        receipts: { include: { lines: true }, orderBy: { createdAt: 'desc' } },
        invoices: true,
        payments: true,
      },
    });
    if (!order) throw new NotFoundException('Purchase order not found');
    return order;
  }

  async listOrders(tenantId: string, status?: CafePurchaseOrderStatus) {
    const orders = await this.prisma.cafePurchaseOrder.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        supplier: { select: { id: true, name: true } },
        lines: { select: { id: true, materialName: true, lineTotal: true } },
      },
    });
    return {
      orders: orders.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        taxAmount: Number(o.taxAmount),
        discountAmount: Number(o.discountAmount),
        totalAmount: Number(o.totalAmount),
      })),
    };
  }

  async getOrderDetail(tenantId: string, id: string) {
    const order = await this.getOrder(tenantId, id);
    return {
      order: {
        ...order,
        subtotal: Number(order.subtotal),
        taxAmount: Number(order.taxAmount),
        discountAmount: Number(order.discountAmount),
        totalAmount: Number(order.totalAmount),
        lines: order.lines.map((l) => ({
          ...l,
          quantityOrdered: Number(l.quantityOrdered),
          quantityReceived: Number(l.quantityReceived),
          rate: Number(l.rate),
          gstPercent: Number(l.gstPercent),
          discountAmount: Number(l.discountAmount),
          lineSubtotal: Number(l.lineSubtotal),
          lineTax: Number(l.lineTax),
          lineTotal: Number(l.lineTotal),
        })),
      },
    };
  }

  async createOrder(tenantId: string, dto: CreateCafePurchaseOrderDto, userId?: string) {
    const lineRows = await this.resolveLines(tenantId, dto.lines);
    const orderDiscount = Number(dto.discountAmount ?? 0);
    const totals = this.totalsFromLines(lineRows, orderDiscount);
    let supplierName = dto.supplierName?.trim() || null;
    if (dto.supplierId) {
      const sup = await this.prisma.cafeSupplier.findFirst({
        where: { id: dto.supplierId, tenantId, deletedAt: null },
      });
      if (!sup) throw new BadRequestException('Supplier not found');
      supplierName = sup.name;
    }
    const poNo = await this.nextPoNo(tenantId);
    const order = await this.prisma.cafePurchaseOrder.create({
      data: {
        tenantId,
        poNo,
        supplierId: dto.supplierId || null,
        supplierName,
        status: CafePurchaseOrderStatus.DRAFT,
        notes: dto.notes?.trim() || null,
        createdBy: userId ?? null,
        ...totals,
        lines: { create: lineRows },
      },
      include: { lines: true, supplier: true },
    });
    return this.getOrderDetail(tenantId, order.id);
  }

  async updateOrder(tenantId: string, id: string, dto: UpdateCafePurchaseOrderDto) {
    const existing = await this.getOrder(tenantId, id);
    if (existing.status !== CafePurchaseOrderStatus.DRAFT) {
      throw new BadRequestException('Only draft POs can be edited');
    }
    const lineRows = await this.resolveLines(tenantId, dto.lines);
    const orderDiscount = Number(dto.discountAmount ?? 0);
    const totals = this.totalsFromLines(lineRows, orderDiscount);
    let supplierName = dto.supplierName?.trim() || null;
    if (dto.supplierId) {
      const sup = await this.prisma.cafeSupplier.findFirst({
        where: { id: dto.supplierId, tenantId, deletedAt: null },
      });
      if (!sup) throw new BadRequestException('Supplier not found');
      supplierName = sup.name;
    }
    await this.prisma.$transaction([
      this.prisma.cafePurchaseOrderLine.deleteMany({ where: { purchaseOrderId: id } }),
      this.prisma.cafePurchaseOrder.update({
        where: { id },
        data: {
          supplierId: dto.supplierId || null,
          supplierName,
          notes: dto.notes?.trim() || null,
          ...totals,
          lines: { create: lineRows },
        },
      }),
    ]);
    return this.getOrderDetail(tenantId, id);
  }

  async submitOrder(tenantId: string, id: string) {
    const order = await this.getOrder(tenantId, id);
    if (order.status !== CafePurchaseOrderStatus.DRAFT) {
      throw new BadRequestException('Only draft POs can be submitted');
    }
    await this.prisma.cafePurchaseOrder.update({
      where: { id },
      data: {
        status: CafePurchaseOrderStatus.PENDING_APPROVAL,
        submittedAt: new Date(),
      },
    });
    return this.getOrderDetail(tenantId, id);
  }

  async approveOrder(tenantId: string, id: string, userId: string) {
    const order = await this.getOrder(tenantId, id);
    if (order.status !== CafePurchaseOrderStatus.PENDING_APPROVAL) {
      throw new BadRequestException('PO is not pending approval');
    }
    await this.prisma.cafePurchaseOrder.update({
      where: { id },
      data: {
        status: CafePurchaseOrderStatus.APPROVED,
        approvedAt: new Date(),
        approvedBy: userId,
      },
    });
    return this.getOrderDetail(tenantId, id);
  }

  async rejectOrder(tenantId: string, id: string, userId: string, reason: string) {
    const order = await this.getOrder(tenantId, id);
    if (order.status !== CafePurchaseOrderStatus.PENDING_APPROVAL) {
      throw new BadRequestException('PO is not pending approval');
    }
    await this.prisma.cafePurchaseOrder.update({
      where: { id },
      data: {
        status: CafePurchaseOrderStatus.REJECTED,
        rejectedAt: new Date(),
        rejectedBy: userId,
        rejectionReason: reason.trim(),
      },
    });
    return this.getOrderDetail(tenantId, id);
  }

  async reopenOrder(tenantId: string, id: string) {
    const order = await this.getOrder(tenantId, id);
    if (order.status !== CafePurchaseOrderStatus.REJECTED) {
      throw new BadRequestException('Only rejected POs can be reopened to draft');
    }
    await this.prisma.cafePurchaseOrder.update({
      where: { id },
      data: {
        status: CafePurchaseOrderStatus.DRAFT,
        rejectionReason: null,
        rejectedAt: null,
        rejectedBy: null,
        submittedAt: null,
      },
    });
    return this.getOrderDetail(tenantId, id);
  }

  async markOrdered(tenantId: string, id: string) {
    const order = await this.getOrder(tenantId, id);
    if (order.status !== CafePurchaseOrderStatus.APPROVED) {
      throw new BadRequestException('PO must be approved before ordering');
    }
    await this.prisma.cafePurchaseOrder.update({
      where: { id },
      data: { status: CafePurchaseOrderStatus.ORDERED, orderedAt: new Date() },
    });
    return this.getOrderDetail(tenantId, id);
  }

  // ── Receiving ───────────────────────────────────────────────

  async createReceipt(
    tenantId: string,
    purchaseOrderId: string,
    dto: CreateCafePurchaseReceiptDto,
    userId?: string,
  ) {
    if (dto.idempotencyKey) {
      const dup = await this.prisma.cafePurchaseReceipt.findFirst({
        where: { tenantId, idempotencyKey: dto.idempotencyKey },
        include: { lines: true },
      });
      if (dup) return { receipt: dup, duplicate: true };
    }
    const order = await this.getOrder(tenantId, purchaseOrderId);
    if (
      order.status !== CafePurchaseOrderStatus.ORDERED &&
      order.status !== CafePurchaseOrderStatus.PARTIALLY_RECEIVED
    ) {
      throw new BadRequestException('PO must be ordered before receiving');
    }
    if (!dto.lines?.length) throw new BadRequestException('Receipt lines required');

    const receiptNo = await this.nextReceiptNo(tenantId);
    const receivedAt = dto.receivedAt ? new Date(dto.receivedAt) : new Date();

    const receipt = await this.prisma.$transaction(async (tx) => {
      const created = await tx.cafePurchaseReceipt.create({
        data: {
          tenantId,
          purchaseOrderId,
          receiptNo,
          status: CafePurchaseReceiptStatus.DRAFT,
          receivedAt,
          invoiceRef: dto.invoiceRef?.trim() || null,
          notes: dto.notes?.trim() || null,
          idempotencyKey: dto.idempotencyKey?.trim() || null,
        },
      });

      for (const line of dto.lines) {
        const poLine = order.lines.find((l) => l.id === line.purchaseOrderLineId);
        if (!poLine) throw new BadRequestException('Invalid PO line');
        const received = Number(line.quantityReceived);
        const damaged = Number(line.quantityDamaged ?? 0);
        const short = Number(line.quantityShort ?? 0);
        if (received < 0 || damaged < 0 || short < 0) {
          throw new BadRequestException('Quantities must be non-negative');
        }
        const stockQty = round2(received - damaged);
        if (stockQty < 0) throw new BadRequestException('Damaged cannot exceed received');

        await tx.cafePurchaseReceiptLine.create({
          data: {
            receiptId: created.id,
            purchaseOrderLineId: poLine.id,
            materialId: poLine.materialId,
            quantityReceived: received,
            quantityDamaged: damaged,
            quantityShort: short,
            unitCost: Number(poLine.rate),
          },
        });

        if (stockQty > 0) {
          const material = await tx.cafeRawMaterial.findFirst({
            where: { id: poLine.materialId, tenantId },
          });
          if (!material) throw new NotFoundException('Material not found');
          const newStock = Number(material.currentStock) + stockQty;
          await tx.cafeStockMovement.create({
            data: {
              tenantId,
              materialId: poLine.materialId,
              movementType: CafeStockMovementType.PURCHASE,
              quantity: stockQty,
              unitCost: Number(poLine.rate),
              notes: `PO ${order.poNo} receipt ${receiptNo}`,
              movementDate: receivedAt,
              purchaseReceiptId: created.id,
            },
          });
          await tx.cafeRawMaterial.update({
            where: { id: poLine.materialId },
            data: { currentStock: newStock },
          });
        }

        const newReceived = Number(poLine.quantityReceived) + stockQty;
        await tx.cafePurchaseOrderLine.update({
          where: { id: poLine.id },
          data: { quantityReceived: newReceived },
        });
      }

      const refreshedLines = await tx.cafePurchaseOrderLine.findMany({
        where: { purchaseOrderId },
      });
      const allReceived = refreshedLines.every(
        (l) => Number(l.quantityReceived) >= Number(l.quantityOrdered),
      );
      const anyReceived = refreshedLines.some((l) => Number(l.quantityReceived) > 0);
      const nextStatus = allReceived
        ? CafePurchaseOrderStatus.RECEIVED
        : anyReceived
          ? CafePurchaseOrderStatus.PARTIALLY_RECEIVED
          : order.status;

      await tx.cafePurchaseReceipt.update({
        where: { id: created.id },
        data: {
          status: CafePurchaseReceiptStatus.CONFIRMED,
          confirmedAt: new Date(),
          confirmedBy: userId ?? null,
        },
      });

      await tx.cafePurchaseOrder.update({
        where: { id: purchaseOrderId },
        data: { status: nextStatus },
      });

      return tx.cafePurchaseReceipt.findUnique({
        where: { id: created.id },
        include: { lines: true },
      });
    });

    return { receipt, duplicate: false };
  }

  async recordInvoice(tenantId: string, purchaseOrderId: string, dto: CafePurchaseInvoiceDto) {
    const order = await this.getOrder(tenantId, purchaseOrderId);
    if (
      order.status !== CafePurchaseOrderStatus.RECEIVED &&
      order.status !== CafePurchaseOrderStatus.PARTIALLY_RECEIVED
    ) {
      throw new BadRequestException('Invoice requires received goods');
    }
    const invoice = await this.prisma.cafePurchaseInvoice.create({
      data: {
        tenantId,
        purchaseOrderId,
        invoiceNo: dto.invoiceNo.trim(),
        amount: dto.amount,
        invoiceDate: new Date(dto.invoiceDate),
        attachmentUrl: dto.attachmentUrl?.trim() || null,
        notes: dto.notes?.trim() || null,
      },
    });
    await this.prisma.cafePurchaseOrder.update({
      where: { id: purchaseOrderId },
      data: { status: CafePurchaseOrderStatus.INVOICED },
    });
    return { invoice, order: await this.getOrderDetail(tenantId, purchaseOrderId) };
  }

  async recordPayment(
    tenantId: string,
    purchaseOrderId: string,
    userId: string,
    dto: CafePurchasePaymentDto,
  ) {
    if (dto.idempotencyKey) {
      const dup = await this.prisma.cafePurchasePayment.findFirst({
        where: { tenantId, idempotencyKey: dto.idempotencyKey },
      });
      if (dup) return { payment: dup, duplicate: true };
    }
    const order = await this.getOrder(tenantId, purchaseOrderId);
    const allowed = new Set<CafePurchaseOrderStatus>([
      CafePurchaseOrderStatus.INVOICED,
      CafePurchaseOrderStatus.PAYMENT_PENDING,
      CafePurchaseOrderStatus.PAID,
    ]);
    if (!allowed.has(order.status)) {
      throw new BadRequestException('PO is not ready for payment');
    }
    const method = (dto.method?.trim() || 'CASH').toUpperCase();
    const isCash = method === 'CASH';
    const payment = await this.prisma.cafePurchasePayment.create({
      data: {
        tenantId,
        purchaseOrderId,
        amount: dto.amount,
        paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
        reference: dto.reference?.trim() || null,
        method,
        notes: dto.notes?.trim() || null,
        status: isCash ? CafePurchasePaymentStatus.PENDING : CafePurchasePaymentStatus.APPROVED,
        submittedBy: userId,
        idempotencyKey: dto.idempotencyKey?.trim() || null,
      },
    });
    const paidSum = await this.prisma.cafePurchasePayment.aggregate({
      where: {
        purchaseOrderId,
        tenantId,
        status: CafePurchasePaymentStatus.APPROVED,
      },
      _sum: { amount: true },
    });
    const totalPaid = Number(paidSum._sum.amount ?? 0);
    const poTotal = Number(order.totalAmount);
    const status =
      totalPaid >= poTotal
        ? CafePurchaseOrderStatus.COMPLETED
        : CafePurchaseOrderStatus.PAYMENT_PENDING;
    await this.prisma.cafePurchaseOrder.update({
      where: { id: purchaseOrderId },
      data: { status },
    });
    return {
      payment: { ...payment, amount: Number(payment.amount) },
      order: await this.getOrderDetail(tenantId, purchaseOrderId),
      duplicate: false,
      pendingApproval: isCash,
    };
  }

  async approvePurchasePayment(tenantId: string, paymentId: string, userId: string) {
    const row = await this.prisma.cafePurchasePayment.findFirst({
      where: { id: paymentId, tenantId },
    });
    if (!row) throw new NotFoundException('Payment not found');
    if (row.status !== CafePurchasePaymentStatus.PENDING) {
      throw new BadRequestException('Payment is not pending approval');
    }
    if ((row.method ?? '').toUpperCase() !== 'CASH') {
      throw new BadRequestException('Only cash payments require treasury approval');
    }
    await this.treasury.postPurchaseCashApproved(
      tenantId,
      paymentId,
      Number(row.amount),
      row.paidAt,
      userId,
    );
    const payment = await this.prisma.cafePurchasePayment.update({
      where: { id: paymentId },
      data: {
        status: CafePurchasePaymentStatus.APPROVED,
        reviewedBy: userId,
        reviewedAt: new Date(),
      },
    });
    const paidSum = await this.prisma.cafePurchasePayment.aggregate({
      where: {
        purchaseOrderId: row.purchaseOrderId,
        tenantId,
        status: CafePurchasePaymentStatus.APPROVED,
      },
      _sum: { amount: true },
    });
    const order = await this.getOrder(tenantId, row.purchaseOrderId);
    const totalPaid = Number(paidSum._sum.amount ?? 0);
    const poTotal = Number(order.totalAmount);
    const status =
      totalPaid >= poTotal
        ? CafePurchaseOrderStatus.COMPLETED
        : CafePurchaseOrderStatus.PAYMENT_PENDING;
    await this.prisma.cafePurchaseOrder.update({
      where: { id: row.purchaseOrderId },
      data: { status },
    });
    return {
      payment: { ...payment, amount: Number(payment.amount) },
      order: await this.getOrderDetail(tenantId, row.purchaseOrderId),
    };
  }

  async listPendingCashPayments(tenantId: string) {
    const payments = await this.prisma.cafePurchasePayment.findMany({
      where: { tenantId, status: CafePurchasePaymentStatus.PENDING },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { purchaseOrder: { select: { id: true, poNo: true, totalAmount: true } } },
    });
    return {
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        purchaseOrder: p.purchaseOrder
          ? {
              ...p.purchaseOrder,
              totalAmount: Number(p.purchaseOrder.totalAmount),
            }
          : null,
      })),
    };
  }
}
