import { randomBytes } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ManufactureGatePassStatus,
  ManufactureLedgerEntryType,
  ManufacturePaymentApprovalStatus,
  ManufactureSalePaymentMode,
  ManufactureSupplyBillStatus,
  PartnerRole,
  Prisma,
  SalesInvoiceSource,
  TradeDocumentStatus,
} from '@gumasta/database';
import { TenantContext } from '@gumasta/types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  CreateMfgSupplyBillDto,
  RecordMfgSupplyBillPaymentDto,
  RecordPartnerReceiptDto,
  ScanMfgGatePassDto,
} from './dto/manufacturing.dto';
import { ManufacturingFinanceService } from './manufacturing-finance.service';
import {
  brandingForPrint,
  parseInvoiceConfig,
  parsePrintLayout,
} from './manufacturing-invoice-config.util';
import { embedBrandingMedia } from './manufacturing-print-media.util';
import {
  renderGatePassHtml,
  renderGstInvoiceHtml,
  renderSupplyBillHtml,
} from './manufacturing-sales-print.util';

@Injectable()
export class ManufacturingSalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    @Optional() @Inject(ManufacturingFinanceService)
    private readonly finance?: ManufacturingFinanceService,
  ) {}

  async salesDashboard(tenantId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { tenantId, billDate: { gte: today } },
    });
    const overdue = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        status: { in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID] },
        dueDate: { lt: today },
      },
    });
    const gatePending = await this.prisma.manufactureGatePass.count({
      where: { tenantId, status: ManufactureGatePassStatus.PENDING },
    });
    const todaySales = bills.reduce((s, b) => s + Number(b.grandTotal), 0);
    const overdueAmount = overdue.reduce((s, b) => s + Number(b.balanceDue), 0);
    return {
      todayBills: bills.length,
      todaySales,
      overdueBills: overdue.length,
      overdueAmount,
      gatePassesPending: gatePending,
      cashToday: bills.filter((b) => b.paymentMode === ManufactureSalePaymentMode.CASH).length,
      creditOpen: bills.filter((b) => b.paymentMode === ManufactureSalePaymentMode.CREDIT && Number(b.balanceDue) > 0).length,
    };
  }

  async listSupplyBills(
    tenantId: string,
    opts: { status?: string; overdue?: boolean; partnerId?: string },
  ) {
    const where: Prisma.ManufactureSupplyBillWhereInput = { tenantId };
    if (opts.status) where.status = opts.status as ManufactureSupplyBillStatus;
    if (opts.partnerId) where.partnerId = opts.partnerId;
    if (opts.overdue) {
      where.status = { in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID] };
      where.dueDate = { lt: new Date() };
    }
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where,
      include: { lines: true, gatePass: true, payments: true },
      orderBy: { billDate: 'desc' },
      take: 200,
    });
    return { bills: bills.map((b) => this.formatBill(b)) };
  }

  async getSupplyBill(tenantId: string, id: string) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id, tenantId },
      include: { lines: true, gatePass: true, payments: true },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    return { bill: this.formatBill(bill) };
  }

  async createSupplyBill(ctx: TenantContext, dto: CreateMfgSupplyBillDto, userId?: string) {
    if (!dto.lines?.length) throw new BadRequestException('Add at least one product line');

    const warehouse = await this.resolveWarehouse(ctx.tenantId, dto.warehouseId);
    let partner: {
      id: string;
      displayName: string;
      creditLimit: Prisma.Decimal;
      currentOutstanding: Prisma.Decimal;
      paymentTermsDays: number;
      gstin: string | null;
      roles: { role: PartnerRole }[];
    } | null = null;

    if (dto.partnerId) {
      partner = await this.prisma.businessPartner.findFirst({
        where: { id: dto.partnerId, tenantId: ctx.tenantId, deletedAt: null },
        include: { roles: true },
      });
      if (!partner) throw new NotFoundException('Customer not found');
    }

    const paymentMode = dto.paymentMode as ManufactureSalePaymentMode;
    const isCredit = paymentMode === ManufactureSalePaymentMode.CREDIT;

    const gstTreatment = dto.gstTreatment === 'INCLUSIVE' ? 'INCLUSIVE' : 'EXCLUSIVE';
    let billLines: CreateMfgSupplyBillDto['lines'] = dto.lines;
    if (this.finance) {
      const withSchemes = await this.finance.applyFreeItemSchemes(
        ctx.tenantId,
        dto.lines,
        dto.partnerId,
      );
      billLines = withSchemes.map((line) => ({
        tenantProductVariantId: line.tenantProductVariantId,
        productName: line.productName,
        quantity: line.quantity,
        uom: line.uom,
        rate: line.rate,
        billingUnit: line.billingUnit,
        unitsPerCase: line.unitsPerCase,
        isFree: line.isFree,
        schemeId: line.schemeId ?? undefined,
        freeItemSchemeId: line.freeItemSchemeId ?? undefined,
      }));
    }
    const resolvedLines = await this.resolveLines(ctx.tenantId, billLines, gstTreatment);
    const subtotal = resolvedLines.reduce((s, l) => s + l.taxableAmount, 0);
    const taxAmount = resolvedLines.reduce((s, l) => s + l.taxAmount, 0);
    const grandTotal = subtotal + taxAmount;

    if (isCredit && partner) {
      const creditLimit = Number(partner.creditLimit);
      const outstanding = Number(partner.currentOutstanding);
      if (creditLimit > 0 && outstanding + grandTotal > creditLimit) {
        throw new BadRequestException(
          `Credit limit exceeded · available ${Math.max(0, creditLimit - outstanding).toFixed(2)}`,
        );
      }
    }

    const billNo = await this.nextBillNo(ctx.tenantId);
    const billDate = dto.billDate ? new Date(dto.billDate) : new Date();
    const dueDate = isCredit
      ? this.addDays(billDate, partner?.paymentTermsDays ?? dto.paymentTermsDays ?? 30)
      : null;

    const initialPaid = !isCredit ? grandTotal : Number(dto.advanceAmount ?? 0);
    const balanceDue = Math.max(0, grandTotal - initialPaid);

    const bill = await this.prisma.$transaction(async (tx) => {
      const created = await tx.manufactureSupplyBill.create({
        data: {
          tenantId: ctx.tenantId,
          billNo,
          billDate,
          partnerId: dto.partnerId,
          customerName: dto.customerName?.trim() || partner?.displayName,
          saleChannel: dto.saleChannel ?? 'WHOLESALE',
          paymentMode,
          gstTreatment,
          status:
            balanceDue <= 0
              ? ManufactureSupplyBillStatus.PAID
              : initialPaid > 0
                ? ManufactureSupplyBillStatus.PARTIALLY_PAID
                : ManufactureSupplyBillStatus.OPEN,
          subtotal,
          taxAmount,
          grandTotal,
          amountPaid: initialPaid,
          balanceDue,
          dueDate,
          notes: dto.notes?.trim(),
          createdBy: userId,
          lines: {
            create: resolvedLines.map((l, i) => ({
              tenantProductVariantId: l.variantId,
              productName: l.productName,
              hsnCode: l.hsnCode,
              gstPercent: l.gstPercent,
              quantity: l.quantity,
              uom: l.uom,
              rate: l.rate,
              taxableAmount: l.taxableAmount,
              taxAmount: l.taxAmount,
              lineTotal: l.lineTotal,
              freeQty: l.freeQty ?? 0,
              isFree: l.isFree === true,
              schemeId: l.schemeId ?? undefined,
              freeItemSchemeId: l.freeItemSchemeId ?? undefined,
              sortOrder: i,
            })),
          },
        },
        include: { lines: true },
      });

      for (const line of resolvedLines) {
        await this.inventory.postSaleOut({
          tenantId: ctx.tenantId,
          warehouseId: warehouse.id,
          variantId: line.variantId,
          quantityOut: line.stockQuantity,
          entryDate: billDate,
          notes: `Supply bill ${billNo}`,
          createdBy: userId,
        });
      }

      if (partner && grandTotal > 0) {
        await this.postLedger(tx, ctx.tenantId, partner.id, {
          entryType: ManufactureLedgerEntryType.SALE_RECEIVABLE,
          refType: 'SUPPLY_BILL',
          refId: created.id,
          refNo: billNo,
          debit: grandTotal,
          credit: 0,
          notes: 'Supply bill — goods dispatched',
          entryDate: billDate,
          createdBy: userId,
        });
        await tx.businessPartner.update({
          where: { id: partner.id },
          data: { currentOutstanding: { increment: grandTotal } },
        });
      }

      if (initialPaid > 0 && partner) {
        await tx.manufactureSupplyBillPayment.create({
          data: {
            tenantId: ctx.tenantId,
            supplyBillId: created.id,
            receiptNo: `RCP-${billNo}`,
            amount: initialPaid,
            paymentMode: dto.paymentMode,
            status: ManufacturePaymentApprovalStatus.APPROVED,
            notes: isCredit ? 'Advance on supply bill' : 'Full payment on delivery',
            createdBy: userId,
            approvedBy: userId,
            approvedAt: new Date(),
          },
        });
        await this.postLedger(tx, ctx.tenantId, partner.id, {
          entryType: ManufactureLedgerEntryType.RECEIPT,
          refType: 'SUPPLY_BILL_PAYMENT',
          refId: created.id,
          refNo: billNo,
          debit: 0,
          credit: initialPaid,
          notes: 'Payment against supply bill',
          entryDate: billDate,
          createdBy: userId,
        });
        await tx.businessPartner.update({
          where: { id: partner.id },
          data: { currentOutstanding: { decrement: initialPaid } },
        });
      }

      const passNo = await this.nextPassNo(ctx.tenantId, tx);
      const qrToken = randomBytes(24).toString('hex');
      const itemsSummary = resolvedLines.map((l) => `${l.productName} x${l.quantity}`).join(', ').slice(0, 500);

      await tx.manufactureGatePass.create({
        data: {
          tenantId: ctx.tenantId,
          passNo,
          qrToken,
          supplyBillId: created.id,
          vehicleNo: dto.vehicleNo?.trim(),
          driverName: dto.driverName?.trim(),
          driverMobile: dto.driverMobile?.trim(),
          itemsSummary,
          status: ManufactureGatePassStatus.PENDING,
          createdBy: userId,
        },
      });

      return created;
    });

    if (partner && dto.partnerId && this.finance) {
      await this.finance.recordSchemeProgressFromBill(ctx.tenantId, dto.partnerId, {
        id: bill.id,
        billNo: bill.billNo,
        billDate,
        subtotal: bill.subtotal,
        grandTotal: bill.grandTotal,
        lines: bill.lines.map((l) => ({
          tenantProductVariantId: l.tenantProductVariantId,
          quantity: l.quantity,
          lineTotal: l.lineTotal,
          taxableAmount: l.taxableAmount,
          uom: l.uom,
        })),
      }, userId);
    }

    let gstInvoice: { id: string; invoiceNo: string } | null = null;
    if (balanceDue <= 0) {
      gstInvoice = await this.convertToGstInvoice(ctx, bill.id, userId);
    }

    const full = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: bill.id },
      include: { lines: true, gatePass: true, payments: true },
    });

    return {
      bill: this.formatBill(full!),
      gstInvoice,
    };
  }

  async recordPayment(
    ctx: TenantContext,
    billId: string,
    dto: RecordMfgSupplyBillPaymentDto,
    userId?: string,
    permissions?: string[],
  ) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId: ctx.tenantId },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    if (bill.status === ManufactureSupplyBillStatus.INVOICED) {
      throw new BadRequestException('Bill already converted to GST invoice');
    }
    if (bill.status === ManufactureSupplyBillStatus.CANCELLED) {
      throw new BadRequestException('Bill is cancelled');
    }

    const amount = dto.amount;
    if (amount <= 0) throw new BadRequestException('Invalid amount');
    if (amount > Number(bill.balanceDue)) {
      throw new BadRequestException('Amount exceeds balance due');
    }

    const mode = (dto.paymentMode ?? 'CASH').toUpperCase();
    this.assertPaymentRef(mode, dto.transactionRef);

    const canApprove = this.hasPermission(permissions, 'manufacture.sales.collect.approve');
    const receiptNo = canApprove
      ? dto.receiptNo?.trim() || (await this.nextReceiptNo(ctx.tenantId))
      : null;

    if (!canApprove) {
      const payment = await this.prisma.manufactureSupplyBillPayment.create({
        data: {
          tenantId: ctx.tenantId,
          supplyBillId: billId,
          amount,
          paymentMode: mode,
          transactionRef: dto.transactionRef?.trim(),
          documentUrl: dto.documentUrl?.trim(),
          documentName: dto.documentName?.trim(),
          notes: dto.notes?.trim(),
          status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
          createdBy: userId,
        },
      });
      return {
        pendingApproval: true,
        message: 'Payment submitted for accounts team approval',
        payment: this.formatPayment(payment, bill),
      };
    }

    let gstInvoice: { id: string; invoiceNo: string } | null = null;
    const newBalance = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.manufactureSupplyBillPayment.create({
        data: {
          tenantId: ctx.tenantId,
          supplyBillId: billId,
          receiptNo,
          amount,
          paymentMode: mode,
          transactionRef: dto.transactionRef?.trim(),
          documentUrl: dto.documentUrl?.trim(),
          documentName: dto.documentName?.trim(),
          notes: dto.notes?.trim(),
          status: ManufacturePaymentApprovalStatus.APPROVED,
          createdBy: userId,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      return this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
    });

    if (newBalance <= 0) {
      gstInvoice = await this.convertToGstInvoice(ctx, billId, userId);
    }

    const result = await this.getSupplyBill(ctx.tenantId, billId);
    return { ...result, gstInvoice, pendingApproval: false };
  }

  async listPendingPayments(tenantId: string) {
    const rows = await this.prisma.manufactureSupplyBillPayment.findMany({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
      },
      include: {
        supplyBill: {
          select: {
            id: true,
            billNo: true,
            customerName: true,
            grandTotal: true,
            balanceDue: true,
            partnerId: true,
          },
        },
      },
      orderBy: { paidAt: 'asc' },
    });
    return {
      payments: rows.map((p) => ({
        ...this.formatPayment(p, p.supplyBill),
        billNo: p.supplyBill.billNo,
        customerName: p.supplyBill.customerName,
        billBalanceDue: Number(p.supplyBill.balanceDue),
      })),
    };
  }

  async approvePayment(ctx: TenantContext, paymentId: string, userId?: string) {
    const payment = await this.prisma.manufactureSupplyBillPayment.findFirst({
      where: { id: paymentId, tenantId: ctx.tenantId },
      include: { supplyBill: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Payment is not pending approval');
    }

    const bill = payment.supplyBill;
    if (bill.status === ManufactureSupplyBillStatus.INVOICED) {
      throw new BadRequestException('Bill already invoiced');
    }
    if (Number(payment.amount) > Number(bill.balanceDue)) {
      throw new BadRequestException('Approved amount exceeds balance due');
    }

    const receiptNo = payment.receiptNo ?? (await this.nextReceiptNo(ctx.tenantId));
    let gstInvoice: { id: string; invoiceNo: string } | null = null;

    const newBalance = await this.prisma.$transaction(async (tx) => {
      await tx.manufactureSupplyBillPayment.update({
        where: { id: paymentId },
        data: {
          status: ManufacturePaymentApprovalStatus.APPROVED,
          receiptNo,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      return this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
    });

    if (newBalance <= 0) {
      gstInvoice = await this.convertToGstInvoice(ctx, bill.id, userId);
    }

    const result = await this.getSupplyBill(ctx.tenantId, bill.id);
    return { ...result, gstInvoice };
  }

  async allocatePartnerReceipt(ctx: TenantContext, dto: RecordPartnerReceiptDto, userId?: string) {
    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: dto.partnerId, tenantId: ctx.tenantId, deletedAt: null },
      include: { roles: true },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const isCustomer = partner.roles.some(
      (r) => r.role === PartnerRole.CUSTOMER || r.role === PartnerRole.CUSTOMER_VENDOR,
    );
    if (!isCustomer) {
      throw new BadRequestException('Receipts apply to customer accounts only');
    }

    const amount = dto.amount;
    if (amount <= 0) throw new BadRequestException('Invalid amount');

    const openBills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId: ctx.tenantId,
        partnerId: dto.partnerId,
        status: {
          in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID],
        },
        balanceDue: { gt: 0 },
      },
      orderBy: [{ billDate: 'asc' }, { dueDate: 'asc' }],
    });

    const receiptNo = dto.refNo?.trim() || (await this.nextReceiptNo(ctx.tenantId));
    const entryDate = dto.entryDate ? new Date(dto.entryDate) : new Date();
    const paymentMode = (dto.paymentMode ?? 'CASH').toUpperCase();
    this.assertPaymentRef(paymentMode, dto.transactionRef);

    let remaining = amount;
    const allocations: Array<{ billId: string; billNo: string; amount: number }> = [];
    const fullyPaidBillIds: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      for (const bill of openBills) {
        if (remaining <= 0) break;
        const applyAmount = Math.min(remaining, Number(bill.balanceDue));
        if (applyAmount <= 0) continue;

        const payment = await tx.manufactureSupplyBillPayment.create({
          data: {
            tenantId: ctx.tenantId,
            supplyBillId: bill.id,
            receiptNo: allocations.length === 0 ? receiptNo : `${receiptNo}-${allocations.length + 1}`,
            amount: applyAmount,
            paymentMode,
            transactionRef: dto.transactionRef?.trim(),
            notes: dto.notes?.trim() || 'Partner receipt — FIFO allocation',
            status: ManufacturePaymentApprovalStatus.APPROVED,
            createdBy: userId,
            approvedBy: userId,
            approvedAt: new Date(),
          },
        });

        const newBalance = await this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
        allocations.push({ billId: bill.id, billNo: bill.billNo, amount: applyAmount });
        remaining -= applyAmount;
        if (newBalance <= 0) fullyPaidBillIds.push(bill.id);

        bill.amountPaid = new Prisma.Decimal(Number(bill.amountPaid) + applyAmount);
        bill.balanceDue = new Prisma.Decimal(newBalance);
      }

      if (remaining > 0) {
        await this.postLedger(tx, ctx.tenantId, dto.partnerId, {
          entryType: ManufactureLedgerEntryType.RECEIPT,
          refType: 'RECEIPT',
          refNo: receiptNo,
          debit: 0,
          credit: remaining,
          notes: dto.notes?.trim() || 'Unallocated receipt — on account',
          entryDate,
          createdBy: userId,
        });
        await tx.businessPartner.update({
          where: { id: dto.partnerId },
          data: { currentOutstanding: { decrement: remaining } },
        });
      }
    });

    const gstInvoices: Array<{ billId: string; id: string; invoiceNo: string }> = [];
    for (const billId of fullyPaidBillIds) {
      const inv = await this.convertToGstInvoice(ctx, billId, userId);
      gstInvoices.push({ billId, ...inv });
    }

    const refreshedPartner = await this.prisma.businessPartner.findFirst({
      where: { id: dto.partnerId },
      select: { currentOutstanding: true },
    });

    return {
      allocations,
      allocated: amount - remaining,
      unallocated: remaining,
      currentOutstanding: refreshedPartner ? Number(refreshedPartner.currentOutstanding) : 0,
      gstInvoices,
    };
  }

  async rejectPayment(
    ctx: TenantContext,
    paymentId: string,
    userId?: string,
    reason?: string,
  ) {
    const payment = await this.prisma.manufactureSupplyBillPayment.findFirst({
      where: { id: paymentId, tenantId: ctx.tenantId },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Payment is not pending approval');
    }

    await this.prisma.manufactureSupplyBillPayment.update({
      where: { id: paymentId },
      data: {
        status: ManufacturePaymentApprovalStatus.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason?.trim() || 'Rejected by accounts',
      },
    });
    return { ok: true };
  }

  async convertToGstInvoice(
    ctx: TenantContext,
    billId: string,
    userId?: string,
    opts?: { forceOnCredit?: boolean },
  ) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId: ctx.tenantId },
      include: { lines: true },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    if (bill.gstInvoiceId) {
      return { id: bill.gstInvoiceId, invoiceNo: bill.gstInvoiceNo! };
    }

    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    const invoiceConfig = parseInvoiceConfig(settings?.invoiceConfig);
    const onCredit = Number(bill.balanceDue) > 0;
    if (onCredit && !opts?.forceOnCredit && !invoiceConfig.allowGstInvoiceOnCredit) {
      throw new BadRequestException(
        'Collect full payment first, or enable "GST invoice on credit" in Invoice settings',
      );
    }

    const warehouse = await this.resolveWarehouse(ctx.tenantId);
    const prefix = settings?.invoicePrefix ?? 'INV';
    const invoiceNo = await this.nextInvoiceNo(ctx.tenantId, prefix);

    const invoice = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.salesInvoice.create({
        data: {
          tenantId: ctx.tenantId,
          warehouseId: warehouse.id,
          invoiceNo,
          invoiceDate: new Date(),
          customerId: bill.partnerId,
          customerName: bill.customerName,
          source: SalesInvoiceSource.MANUAL,
          draftRef: `SB:${bill.id}`,
          subtotal: bill.subtotal,
          taxAmount: bill.taxAmount,
          grandTotal: bill.grandTotal,
          status: TradeDocumentStatus.CONFIRMED,
          notes: `Converted from supply bill ${bill.billNo}`,
          createdBy: userId,
          lines: {
            create: bill.lines.map((l, i) => ({
              tenantProductVariantId: l.tenantProductVariantId,
              productName: l.productName,
              quantity: l.quantity,
              uom: l.uom,
              rate: l.rate,
              amount: l.lineTotal,
              sortOrder: i,
            })),
          },
        },
      });
      await tx.manufactureSupplyBill.update({
        where: { id: billId },
        data: {
          status: ManufactureSupplyBillStatus.INVOICED,
          gstInvoiceId: inv.id,
          gstInvoiceNo: invoiceNo,
        },
      });
      return inv;
    });

    return { id: invoice.id, invoiceNo: invoice.invoiceNo };
  }

  async listGatePasses(tenantId: string, status?: string) {
    const where: Prisma.ManufactureGatePassWhereInput = { tenantId };
    if (status) where.status = status as ManufactureGatePassStatus;
    const passes = await this.prisma.manufactureGatePass.findMany({
      where,
      include: { supplyBill: { select: { billNo: true, customerName: true, grandTotal: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { passes };
  }

  async scanGatePass(ctx: TenantContext, dto: ScanMfgGatePassDto, userId?: string) {
    const pass = await this.prisma.manufactureGatePass.findFirst({
      where: { tenantId: ctx.tenantId, qrToken: dto.qrToken },
      include: { supplyBill: true },
    });
    if (!pass) throw new NotFoundException('Invalid gate pass QR');
    if (pass.status === ManufactureGatePassStatus.EXIT_APPROVED) {
      return { pass, message: 'Already approved', alreadyScanned: true };
    }
    if (pass.status === ManufactureGatePassStatus.CANCELLED) {
      throw new BadRequestException('Gate pass cancelled');
    }

    const updated = await this.prisma.manufactureGatePass.update({
      where: { id: pass.id },
      data: {
        status: ManufactureGatePassStatus.EXIT_APPROVED,
        exitAt: new Date(),
        exitScannedAt: new Date(),
        exitApprovedBy: userId,
        notes: dto.notes?.trim() || pass.notes,
      },
      include: { supplyBill: true },
    });

    return {
      pass: updated,
      message: 'Exit approved — goods cleared at gate',
      alreadyScanned: false,
    };
  }

  async getSupplyBillPrint(
    tenantId: string,
    billId: string,
    format?: string,
    orientation?: string,
  ) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
      include: { lines: true, gatePass: true, payments: true },
    });
    if (!bill) throw new NotFoundException('Bill not found');
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const branding = embedBrandingMedia(brandingForPrint(settings));
    const layout = parsePrintLayout(format, orientation, branding.invoiceConfig.supplyBillLayout);
    let partner = null;
    if (bill.partnerId) {
      partner = await this.prisma.businessPartner.findFirst({
        where: { id: bill.partnerId },
        include: { addresses: { where: { isDefault: true }, take: 1 } },
      });
    }
    const html = renderSupplyBillHtml({
      layout,
      branding,
      bill: this.formatBill(bill),
      partner,
    });
    return { html, billNo: bill.billNo, layout };
  }

  async getGstInvoicePrint(
    tenantId: string,
    billId: string,
    format?: string,
    orientation?: string,
  ) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
      include: { lines: true },
    });
    if (!bill?.gstInvoiceId) throw new BadRequestException('GST Tax Invoice not generated yet');
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const branding = embedBrandingMedia(brandingForPrint(settings));
    const layout = parsePrintLayout(format, orientation, branding.invoiceConfig.gstInvoiceLayout);
    let partner = null;
    if (bill.partnerId) {
      partner = await this.prisma.businessPartner.findFirst({
        where: { id: bill.partnerId },
        include: { addresses: { where: { isDefault: true }, take: 1 } },
      });
    }
    const html = renderGstInvoiceHtml({
      layout,
      branding,
      bill: this.formatBill(bill),
      partner,
      invoiceNo: bill.gstInvoiceNo!,
      invoiceDate: new Date().toISOString().slice(0, 10),
      onCredit: Number(bill.balanceDue) > 0,
    });
    return { html, invoiceNo: bill.gstInvoiceNo, layout };
  }

  async getGatePassPrint(
    tenantId: string,
    passId: string,
    format?: string,
    orientation?: string,
  ) {
    const pass = await this.prisma.manufactureGatePass.findFirst({
      where: { id: passId, tenantId },
      include: { supplyBill: { include: { lines: true } } },
    });
    if (!pass) throw new NotFoundException('Gate pass not found');
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const branding = embedBrandingMedia(brandingForPrint(settings));
    const layout = parsePrintLayout(format, orientation, branding.invoiceConfig.gatePassLayout);
    const html = renderGatePassHtml({
      layout,
      branding,
      pass: pass as unknown as Record<string, unknown>,
      bill: pass.supplyBill ? this.formatBill(pass.supplyBill) : null,
    });
    return { html, passNo: pass.passNo, layout };
  }

  async getGatePassPrintByBill(
    tenantId: string,
    billId: string,
    format?: string,
    orientation?: string,
  ) {
    const pass = await this.prisma.manufactureGatePass.findFirst({
      where: { tenantId, supplyBillId: billId },
    });
    if (!pass) throw new NotFoundException('Gate pass not found for this bill');
    return this.getGatePassPrint(tenantId, pass.id, format, orientation);
  }

  private hasPermission(permissions?: string[], code?: string) {
    if (!code) return false;
    if (!permissions?.length) return false;
    if (permissions.includes('*')) return true;
    return permissions.includes(code);
  }

  private assertPaymentRef(mode: string, transactionRef?: string) {
    if ((mode === 'UPI' || mode === 'BANK') && !transactionRef?.trim()) {
      throw new BadRequestException('UTR / transaction reference is required for UPI and Bank payments');
    }
  }

  private formatPayment(
    payment: {
      id: string;
      receiptNo: string | null;
      amount: Prisma.Decimal;
      paymentMode: string | null;
      transactionRef?: string | null;
      documentUrl?: string | null;
      documentName?: string | null;
      status?: ManufacturePaymentApprovalStatus;
      notes: string | null;
      paidAt: Date;
      createdBy: string | null;
      approvedBy?: string | null;
      approvedAt?: Date | null;
      rejectionReason?: string | null;
    },
    bill: { id: string; billNo: string; customerName?: string | null },
  ) {
    return {
      id: payment.id,
      supplyBillId: bill.id,
      billNo: bill.billNo,
      customerName: bill.customerName,
      receiptNo: payment.receiptNo,
      amount: Number(payment.amount),
      paymentMode: payment.paymentMode,
      transactionRef: payment.transactionRef ?? null,
      documentUrl: payment.documentUrl ?? null,
      documentName: payment.documentName ?? null,
      status: payment.status ?? ManufacturePaymentApprovalStatus.APPROVED,
      notes: payment.notes,
      paidAt: payment.paidAt,
      createdBy: payment.createdBy,
      approvedBy: payment.approvedBy ?? null,
      approvedAt: payment.approvedAt ?? null,
      rejectionReason: payment.rejectionReason ?? null,
    };
  }

  private async applyPaymentToBill(
    tx: Prisma.TransactionClient,
    tenantId: string,
    bill: {
      id: string;
      billNo: string;
      partnerId: string | null;
      grandTotal: Prisma.Decimal;
      amountPaid: Prisma.Decimal;
    },
    payment: { amount: Prisma.Decimal; notes: string | null; paymentMode: string | null; transactionRef?: string | null },
    userId?: string,
  ) {
    const amount = Number(payment.amount);
    const newPaid = Number(bill.amountPaid) + amount;
    const newBalance = Number(bill.grandTotal) - newPaid;
    const newStatus =
      newBalance <= 0
        ? ManufactureSupplyBillStatus.PAID
        : ManufactureSupplyBillStatus.PARTIALLY_PAID;

    await tx.manufactureSupplyBill.update({
      where: { id: bill.id },
      data: { amountPaid: newPaid, balanceDue: newBalance, status: newStatus },
    });

    if (bill.partnerId) {
      const refNote = payment.transactionRef?.trim()
        ? `Ref: ${payment.transactionRef.trim()}`
        : payment.notes?.trim() || 'Partial/full payment';
      await this.postLedger(tx, tenantId, bill.partnerId, {
        entryType: ManufactureLedgerEntryType.RECEIPT,
        refType: 'SUPPLY_BILL_PAYMENT',
        refId: bill.id,
        refNo: bill.billNo,
        debit: 0,
        credit: amount,
        notes: refNote,
        createdBy: userId,
      });
      await tx.businessPartner.update({
        where: { id: bill.partnerId },
        data: { currentOutstanding: { decrement: amount } },
      });
    }

    return newBalance;
  }

  private async nextReceiptNo(tenantId: string) {
    const y = new Date().getFullYear();
    const count = await this.prisma.manufactureSupplyBillPayment.count({
      where: { tenantId, receiptNo: { startsWith: `RCP-${y}-` } },
    });
    return `RCP-${y}-${String(count + 1).padStart(5, '0')}`;
  }

  private formatBill(bill: {
    id: string;
    billNo: string;
    billDate: Date;
    partnerId: string | null;
    customerName: string | null;
    saleChannel: string;
    paymentMode: ManufactureSalePaymentMode;
    status: ManufactureSupplyBillStatus;
    subtotal: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    grandTotal: Prisma.Decimal;
    amountPaid: Prisma.Decimal;
    balanceDue: Prisma.Decimal;
    dueDate: Date | null;
    gstInvoiceId: string | null;
    gstInvoiceNo: string | null;
    notes: string | null;
    lines?: unknown[];
    gatePass?: { passNo: string; qrToken: string; status: string } | null;
    payments?: Array<{ amount: Prisma.Decimal; status?: string; paidAt?: Date }>;
    gstTreatment?: string;
  }) {
    const grandTotal = Number(bill.grandTotal);
    const amountPaid = Number(bill.amountPaid);
    const paymentMeta = this.finance
      ? this.finance.computeBillPaymentMeta({
          status: bill.status,
          grandTotal: bill.grandTotal,
          amountPaid: bill.amountPaid,
          balanceDue: bill.balanceDue,
          payments: bill.payments?.map((p) => ({
            amount: p.amount,
            status: p.status as ManufacturePaymentApprovalStatus | undefined,
          })),
        })
      : this.computeBillPaymentMetaFallback(bill);
    return {
      ...bill,
      subtotal: Number(bill.subtotal),
      taxAmount: Number(bill.taxAmount),
      grandTotal,
      amountPaid,
      balanceDue: Number(bill.balanceDue),
      gstTreatment: bill.gstTreatment ?? 'EXCLUSIVE',
      paidPercent: grandTotal > 0 ? Math.min(100, Math.round((amountPaid / grandTotal) * 100)) : 100,
      pendingPaymentAmount: paymentMeta.pendingPaymentAmount,
      pendingPercent: paymentMeta.pendingPercent,
      paymentStatus: paymentMeta.paymentStatus,
      paymentCount: bill.payments?.length ?? 0,
      isOverdue: Boolean(
        bill.dueDate &&
        Number(bill.balanceDue) > 0 &&
        new Date(bill.dueDate) < new Date() &&
        bill.status !== ManufactureSupplyBillStatus.INVOICED,
      ),
    };
  }

  private computeBillPaymentMetaFallback(bill: {
    status: ManufactureSupplyBillStatus;
    grandTotal: Prisma.Decimal;
    amountPaid: Prisma.Decimal;
    balanceDue: Prisma.Decimal;
    payments?: Array<{ amount: Prisma.Decimal; status?: string | null }>;
  }) {
    const grandTotal = Number(bill.grandTotal);
    const balanceDue = Number(bill.balanceDue);
    const amountPaid = Number(bill.amountPaid);
    const pendingPaymentAmount = (bill.payments ?? [])
      .filter((p) => p.status === ManufacturePaymentApprovalStatus.PENDING_APPROVAL)
      .reduce((s, p) => s + Number(p.amount), 0);
    const pendingPercent =
      grandTotal > 0 ? Math.min(100, Math.round((pendingPaymentAmount / grandTotal) * 100)) : 0;

    let paymentStatus: 'UNPAID' | 'PARTIAL' | 'PARTIAL_PENDING' | 'PAID' | 'INVOICED';
    if (bill.status === ManufactureSupplyBillStatus.INVOICED) {
      paymentStatus = 'INVOICED';
    } else if (balanceDue <= 0 && pendingPaymentAmount <= 0) {
      paymentStatus = 'PAID';
    } else if (pendingPaymentAmount > 0) {
      paymentStatus = 'PARTIAL_PENDING';
    } else if (amountPaid > 0 && balanceDue > 0) {
      paymentStatus = 'PARTIAL';
    } else {
      paymentStatus = 'UNPAID';
    }

    return { paymentStatus, pendingPaymentAmount, pendingPercent };
  }

  private round2(n: number) {
    return Math.round(n * 100) / 100;
  }

  private async resolveLines(
    tenantId: string,
    lines: Array<
      CreateMfgSupplyBillDto['lines'][number] & {
        freeQty?: number;
        schemeId?: string;
        freeItemSchemeId?: string;
        isFree?: boolean;
      }
    >,
    gstTreatment: 'INCLUSIVE' | 'EXCLUSIVE' = 'EXCLUSIVE',
  ) {
    const resolved = [];
    for (const line of lines) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: line.tenantProductVariantId, tenantId, deletedAt: null },
        include: { tenantProduct: true, baseUom: true },
      });
      if (!variant) throw new NotFoundException(`Variant not found: ${line.tenantProductVariantId}`);
      const profile = await this.prisma.manufactureProductProfile.findUnique({
        where: { tenantId_tenantProductId: { tenantId, tenantProductId: variant.tenantProductId } },
      });
      const billingUnit = line.billingUnit === 'CASE' ? 'CASE' : 'PCS';
      const unitsPerCase =
        line.unitsPerCase && line.unitsPerCase > 1
          ? line.unitsPerCase
          : profile?.unitsPerCase && Number(profile.unitsPerCase) > 0
            ? Number(profile.unitsPerCase)
            : 12;
      const billQty = line.quantity;
      const isFreeLine = line.isFree === true;
      const freeQty = isFreeLine ? billQty : line.freeQty ?? 0;
      const stockQuantity = billingUnit === 'CASE' ? billQty * unitsPerCase : billQty;
      const freeStockQuantity =
        !isFreeLine && freeQty > 0
          ? billingUnit === 'CASE'
            ? freeQty * unitsPerCase
            : freeQty
          : 0;
      const enteredRate = isFreeLine
        ? 0
        : line.rate ?? Number(profile?.sellPrice ?? variant.sellingPrice ?? variant.mrp ?? 0);
      const qty = billQty;
      const gstPercent = Number(profile?.gstPercent ?? 5);
      const gstApplicable = !isFreeLine && profile?.isGstApplicable !== false;

      let taxableAmount: number;
      let taxAmount: number;
      let lineTotal: number;
      let rate: number;

      if (isFreeLine) {
        rate = 0;
        taxableAmount = 0;
        taxAmount = 0;
        lineTotal = 0;
      } else if (gstTreatment === 'INCLUSIVE' && gstApplicable && gstPercent > 0) {
        const gross = this.round2(enteredRate * qty);
        taxableAmount = this.round2(gross / (1 + gstPercent / 100));
        taxAmount = this.round2(gross - taxableAmount);
        lineTotal = gross;
        rate = qty > 0 ? this.round2(taxableAmount / qty) : enteredRate;
      } else {
        rate = enteredRate;
        taxableAmount = this.round2(rate * qty);
        taxAmount = gstApplicable ? this.round2((taxableAmount * gstPercent) / 100) : 0;
        lineTotal = this.round2(taxableAmount + taxAmount);
      }

      resolved.push({
        variantId: variant.id,
        productName: line.productName?.trim() || variant.variantName || variant.tenantProduct.name,
        hsnCode: profile?.hsnCode ?? null,
        gstPercent,
        quantity: qty,
        stockQuantity: stockQuantity + freeStockQuantity,
        freeQty,
        schemeId: line.schemeId ?? null,
        freeItemSchemeId: line.freeItemSchemeId ?? null,
        isFree: line.isFree === true,
        uom:
          billingUnit === 'CASE'
            ? `CASE×${unitsPerCase}`
            : line.uom ?? variant.baseUom?.code ?? variant.baseUom?.name ?? 'PCS',
        rate,
        taxableAmount,
        taxAmount,
        lineTotal,
      });
    }
    return resolved;
  }

  private async resolveWarehouse(tenantId: string, warehouseId?: string) {
    if (warehouseId) {
      const wh = await this.inventory.findWarehouse(tenantId, warehouseId);
      if (!wh) throw new NotFoundException('Warehouse not found');
      return wh;
    }
    const wh = await this.prisma.warehouse.findFirst({
      where: { tenantId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    if (!wh) throw new BadRequestException('No warehouse configured');
    return wh;
  }

  private async nextBillNo(tenantId: string) {
    const count = await this.prisma.manufactureSupplyBill.count({ where: { tenantId } });
    const y = new Date().getFullYear();
    return `SB-${y}-${String(count + 1).padStart(5, '0')}`;
  }

  private async nextPassNo(tenantId: string, tx: Prisma.TransactionClient) {
    const count = await tx.manufactureGatePass.count({ where: { tenantId } });
    return `GP-${String(count + 1).padStart(5, '0')}`;
  }

  private async nextInvoiceNo(tenantId: string, prefix: string) {
    const y = new Date().getFullYear();
    const count = await this.prisma.salesInvoice.count({
      where: { tenantId, invoiceNo: { startsWith: `${prefix}-${y}` } },
    });
    return `${prefix}-${y}-${String(count + 1).padStart(5, '0')}`;
  }

  private addDays(date: Date, days: number) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  private async postLedger(
    tx: Prisma.TransactionClient,
    tenantId: string,
    partnerId: string,
    data: {
      entryType: ManufactureLedgerEntryType;
      refType?: string;
      refId?: string;
      refNo?: string;
      debit: number;
      credit: number;
      notes?: string;
      entryDate?: Date;
      createdBy?: string;
    },
  ) {
    const last = await tx.manufacturePartnerLedgerEntry.findFirst({
      where: { tenantId, partnerId },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
    const prev = last ? Number(last.balanceAfter) : 0;
    const balanceAfter = prev + data.debit - data.credit;
    return tx.manufacturePartnerLedgerEntry.create({
      data: {
        tenantId,
        partnerId,
        entryType: data.entryType,
        refType: data.refType,
        refId: data.refId,
        refNo: data.refNo,
        debit: data.debit,
        credit: data.credit,
        balanceAfter,
        notes: data.notes,
        entryDate: data.entryDate ?? new Date(),
        createdBy: data.createdBy,
      },
    });
  }
}
