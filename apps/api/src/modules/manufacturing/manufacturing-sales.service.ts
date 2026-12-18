import { randomBytes } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureGatePassStatus,
  ManufactureCashBookSource,
  ManufacturePoCategory,
  ManufactureStockTransferStatus,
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
  ApproveMfgGatePassExitDto,
  ScanMfgGatePassDto,
} from './dto/manufacturing.dto';
import { ManufacturingFinanceService } from './manufacturing-finance.service';
import { resolveWarehouseOrgContext } from './manufacturing-org-context.util';
import { parseLinkedLegalEntityId } from './manufacturing-org-internal-customer.util';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingBranchCounterService } from './manufacturing-branch-counter.service';
import { ManufacturingBranchDiscountService } from './manufacturing-branch-discount.service';
import { computeCashDiscountOnBill, computeFixedCashDiscountOnBill } from './manufacturing-cash-discount.util';
import { parseInvoiceConfig, parsePrintLayout } from './manufacturing-invoice-config.util';
import {
  normalizeSplitPaymentAmounts,
  roundRetailMoney,
  splitPaymentsWithinTolerance,
} from './mfg-retail-payment-breakdown.util';
import { resolveBillPrintBranding } from './manufacturing-print-branding.util';
import {
  renderGatePassHtml,
  renderGstInvoiceHtml,
  renderSupplyBillHtml,
} from './manufacturing-sales-print.util';
import { buildGateScanUrl, normalizeGateQrToken } from './manufacturing-gate.util';
import { resolveTransactionDateToday } from './manufacturing-date.util';
import {
  gatePassRowIsChildDepotRelevant,
  gatePassRowIsPlantRelevant,
  supplyBillRequiresGatePass,
} from './manufacturing-gate-pass.util';
import {
  allocateProductionBatchForSale,
  displayFgBatchNo,
  enrichBillLinesWithLot,
  FifoAllocation,
} from './manufacturing-sales-fifo.util';
import { formatFgBatchNoDisplay } from './manufacturing-fg-batch-no.util';
import { ManufacturingFieldDeskService } from './manufacturing-field-desk.service';
import { ManufacturingInterCompanyService } from './manufacturing-inter-company.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';
import { resolveFieldRepWarehouse } from './manufacturing-field-desk.util';
import { ManufacturingPaymentCollectService } from './manufacturing-payment-collect.service';

@Injectable()
export class ManufacturingSalesService {
  private readonly logger = new Logger(ManufacturingSalesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    @Optional() @Inject(ManufacturingFinanceService)
    private readonly finance?: ManufacturingFinanceService,
    @Optional() @Inject(ManufacturingTreasuryService)
    private readonly treasury?: ManufacturingTreasuryService,
    @Optional() @Inject(ManufacturingBranchService)
    private readonly branches?: ManufacturingBranchService,
    @Optional() @Inject(ManufacturingBranchCounterService)
    private readonly branchCounter?: ManufacturingBranchCounterService,
    @Optional() @Inject(ManufacturingBranchDiscountService)
    private readonly branchDiscount?: ManufacturingBranchDiscountService,
    @Optional() @Inject(ManufacturingFieldDeskService)
    private readonly fieldDesk?: ManufacturingFieldDeskService,
    @Optional() @Inject(ManufacturingInterCompanyService)
    private readonly interCompany?: ManufacturingInterCompanyService,
    @Optional() @Inject(ManufacturingWarehouseService)
    private readonly warehouse?: ManufacturingWarehouseService,
    @Optional() @Inject(ManufacturingPaymentCollectService)
    private readonly paymentCollect?: ManufacturingPaymentCollectService,
  ) {}

  async salesDashboard(tenantId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { tenantId, billDate: { gte: today }, saleChannel: { not: 'INTERNAL' } },
    });
    const overdue = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        status: { in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID] },
        dueDate: { lt: today },
      },
    });
    const gatePendingRows = await this.prisma.manufactureGatePass.findMany({
      where: { tenantId, status: ManufactureGatePassStatus.PENDING },
      select: {
        stockTransferId: true,
        supplyBill: { select: { saleChannel: true, retailBranchId: true } },
      },
      take: 500,
    });
    const gatePending = gatePendingRows.filter((p) => gatePassRowIsPlantRelevant(p)).length;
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
    opts: {
      status?: string;
      overdue?: boolean;
      partnerId?: string;
      saleChannel?: string;
      excludeInternal?: boolean;
    },
  ) {
    const where: Prisma.ManufactureSupplyBillWhereInput = { tenantId };
    if (opts.status) where.status = opts.status as ManufactureSupplyBillStatus;
    if (opts.partnerId) where.partnerId = opts.partnerId;
    if (opts.saleChannel) where.saleChannel = opts.saleChannel;
    if (opts.excludeInternal) where.saleChannel = { not: 'INTERNAL' };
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

  /**
   * Re-create plant→child depot delivery ST (and dispatch if gate exit done) for an internal bill.
   */
  async repairIcPlantDeliveryForBill(tenantId: string, billId: string, userId?: string) {
    if (!this.warehouse || !this.interCompany) {
      throw new BadRequestException('Inter-company delivery is not configured on this server');
    }
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId, saleChannel: 'INTERNAL' },
      include: { lines: true, gatePass: true },
    });
    if (!bill) throw new NotFoundException('Internal supply bill not found');

    const poNo = ManufacturingInterCompanyService.parseIcPoNoFromText(bill.notes);
    const po = poNo
      ? await this.prisma.manufacturePurchaseOrder.findFirst({
          where: { tenantId, poNo, poCategory: ManufacturePoCategory.INTER_COMPANY },
        })
      : null;
    if (!po) {
      throw new BadRequestException('Link this bill to an inter-company PO (IC-PO no in bill notes)');
    }

    await this.interCompany.applyPlantInternalSaleToPurchaseOrder(tenantId, po.id, {
      billNo: bill.billNo,
      lines: bill.lines.map((l) => ({
        tenantProductVariantId: l.tenantProductVariantId,
        quantity: l.quantity,
        rate: l.rate,
      })),
    });

    const ensured = await this.warehouse.ensureIcPoPlantDeliveryTransferForPo(
      tenantId,
      po.id,
      bill.id,
      userId,
    );

    let dispatched = false;
    if (bill.gatePass?.status === ManufactureGatePassStatus.EXIT_APPROVED) {
      const disp = await this.warehouse.dispatchIcPoPlantDeliveryForBill(
        tenantId,
        bill.id,
        userId,
        this.interCompany,
      );
      dispatched = Boolean((disp as { dispatched?: boolean }).dispatched);
    }

    if (bill.notes?.includes('IC depot dispatch pending:')) {
      const cleaned = bill.notes
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('IC depot dispatch pending:'))
        .join('\n')
        .trim();
      await this.prisma.manufactureSupplyBill.update({
        where: { id: bill.id },
        data: { notes: cleaned || null },
      });
    }

    return {
      repaired: true,
      transferCreated: ensured.created,
      transferId: 'transferId' in ensured ? ensured.transferId : undefined,
      dispatched,
    };
  }

  /** Plant desk: internal bills → gate → auto delivery ST → child inward. */
  async listInternalChildSupplyDesk(tenantId: string, userId?: string) {
    if (this.warehouse && this.interCompany) {
      const pendingGate = await this.prisma.manufactureSupplyBill.findMany({
        where: {
          tenantId,
          saleChannel: 'INTERNAL',
          gatePass: { status: ManufactureGatePassStatus.EXIT_APPROVED },
        },
        select: { id: true, notes: true },
        take: 40,
      });
      for (const row of pendingGate) {
        try {
          await this.warehouse.tryDispatchIcPoPlantDeliveryAfterGateExit(
            tenantId,
            { notes: row.notes },
            userId,
            this.interCompany,
          );
        } catch {
          /* best-effort */
        }
      }

      const stuck = await this.prisma.manufactureSupplyBill.findMany({
        where: {
          tenantId,
          saleChannel: 'INTERNAL',
          OR: [
            { notes: { contains: 'IC depot dispatch pending', mode: 'insensitive' } },
            {
              gatePass: { status: ManufactureGatePassStatus.EXIT_APPROVED },
              billDate: { gte: new Date(Date.now() - 14 * 86400000) },
            },
          ],
        },
        select: { id: true, billNo: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      for (const row of stuck) {
        const hasTransfer = await this.prisma.manufactureStockTransfer.findFirst({
          where: {
            tenantId,
            status: { not: ManufactureStockTransferStatus.CANCELLED },
            notes: { contains: row.billNo, mode: 'insensitive' },
          },
          select: { id: true },
        });
        if (hasTransfer) continue;
        try {
          await this.repairIcPlantDeliveryForBill(tenantId, row.id, userId);
        } catch (e) {
          this.logger.warn(
            `IC delivery auto-repair skipped for ${row.billNo}: ${e instanceof Error ? e.message : e}`,
          );
        }
      }
    }

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { tenantId, saleChannel: 'INTERNAL' },
      include: { lines: true, gatePass: true, payments: true },
      orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
      take: 120,
    });

    const rows = [];
    for (const b of bills) {
      const formatted = this.formatBill(b) as Record<string, unknown>;
      const icPoNo = ManufacturingInterCompanyService.parseIcPoNoFromText(b.notes);
      let icPoId: string | null = null;
      let deliveryTransfer: { id: string; transferNo: string; status: string } | null = null;
      let childInwardComplete = false;

      if (icPoNo && this.interCompany) {
        const po = await this.prisma.manufacturePurchaseOrder.findFirst({
          where: { tenantId, poNo: icPoNo, poCategory: ManufacturePoCategory.INTER_COMPANY },
          include: { lines: true },
        });
        if (po) {
          icPoId = po.id;
          const meta = await this.interCompany.attachLinkedTransferMeta(tenantId, [
            {
              poNo: po.poNo,
              warehouseId: po.warehouseId,
              orderDate: po.orderDate.toISOString().slice(0, 10),
              lines: po.lines.map((l) => ({ variantId: l.tenantProductVariantId })),
            },
          ]);
          const tr = meta.get(po.poNo);
          if (tr) deliveryTransfer = tr;
          childInwardComplete = po.lines.every(
            (l) => Number(l.quantityReceived) >= Number(l.quantityOrdered),
          );
        }
      }

      const gate = b.gatePass;
      const gateDone = gate?.status === ManufactureGatePassStatus.EXIT_APPROVED;
      const inTransit =
        deliveryTransfer?.status === 'IN_TRANSIT' ||
        deliveryTransfer?.status === 'DISPATCHED';
      const pipelineStep = childInwardComplete
        ? 'CHILD_RECEIVED'
        : inTransit
          ? 'IN_TRANSIT'
          : gateDone
            ? 'GATE_EXIT'
            : gate
              ? 'GATE_PENDING'
              : 'BILLED';

      rows.push({
        ...formatted,
        icPoNo,
        icPoId,
        deliveryTransfer,
        pipelineStep,
        childInwardComplete,
        gatePass: gate
          ? {
              passNo: gate.passNo,
              status: gate.status,
              qrToken: gate.qrToken,
            }
          : null,
      });
    }

    return { bills: rows };
  }

  async getSupplyBill(tenantId: string, id: string) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id, tenantId },
      include: { lines: true, gatePass: true, payments: true },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    const cashDiscountPreview = await this.fetchCashDiscountPreview(tenantId, bill);
    const lines = await this.attachFgBatchNoToBillLines(tenantId, bill.lines);
    const billerName = await this.resolveBillBillerName(tenantId, bill.createdBy);
    return {
      bill: {
        ...this.formatBill({ ...bill, lines }, cashDiscountPreview),
        billerName,
      },
    };
  }

  async previewCashDiscount(tenantId: string, billId: string, paymentDate?: string) {
    if (!this.finance) return { eligible: false, reason: 'unavailable' };
    return this.finance.previewCashDiscountForBill(tenantId, billId, paymentDate);
  }

  async previewSettlement(tenantId: string, billId: string, paymentDate?: string) {
    if (!this.finance) return { mode: 'standard' as const, reason: 'unavailable' };
    return this.finance.previewSettlementForBill(tenantId, billId, paymentDate);
  }

  async createSupplyBill(
    ctx: TenantContext,
    dto: CreateMfgSupplyBillDto,
    userId?: string,
    permissions?: string[],
  ) {
    if (!dto.lines?.length) throw new BadRequestException('Add at least one product line');

    let fieldEmployeeId: string | null = null;
    let workSiteId: string | null = dto.workSiteId ?? null;

    if (dto.saleChannel === 'FIELD' || dto.workSiteId) {
      const employee = await this.prisma.manufactureEmployee.findFirst({
        where: { tenantId: ctx.tenantId, userId, isActive: true },
        include: {
          warehouseAssignments: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        },
      });
      if (!employee) {
        throw new BadRequestException('Field billing requires an employee profile on this login');
      }
      fieldEmployeeId = employee.id;
      if (workSiteId && this.fieldDesk) {
        await this.fieldDesk.assertActiveVisitAtSite(ctx.tenantId, employee.id, workSiteId);
      }
      if (!dto.warehouseId) {
        const wh = await resolveFieldRepWarehouse(this.prisma, ctx.tenantId, employee);
        if (!wh) throw new BadRequestException('No company warehouse for this legal entity');
        dto.warehouseId = wh.id;
      }
    }

    let retailBranchId: string | null = null;
    let warehouseId = dto.warehouseId;
    if (dto.retailBranchId) {
      if (this.branches) {
        await this.branches.assertBranchSalesAccess(
          ctx.tenantId,
          dto.retailBranchId,
          userId,
          permissions,
        );
      }
      const rb = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: dto.retailBranchId, tenantId: ctx.tenantId, status: 'ACTIVE' },
      });
      if (!rb) throw new NotFoundException('Retail branch not found or inactive');
      retailBranchId = rb.id;
      const resolvedWh = this.branches
        ? await this.branches.ensureRetailBranchWarehouse(ctx.tenantId, rb.id, userId)
        : rb.warehouseId;
      if (!resolvedWh) {
        throw new BadRequestException('Could not resolve branch stock location for billing');
      }
      warehouseId = resolvedWh;
      if (this.branchCounter && userId) {
        await this.branchCounter.assertCanBillRetail(
          ctx.tenantId,
          retailBranchId,
          userId,
          permissions,
        );
      }
    }

    const warehouse = await this.resolveWarehouse(ctx.tenantId, warehouseId);
    let partner: {
      id: string;
      displayName: string;
      creditLimit: Prisma.Decimal;
      currentOutstanding: Prisma.Decimal;
      paymentTermsDays: number;
      gstin: string | null;
      roles: { role: PartnerRole }[];
    } | null = null;

    let partnerCustomProfile: unknown = null;
    if (dto.partnerId) {
      const partnerRow = await this.prisma.businessPartner.findFirst({
        where: { id: dto.partnerId, tenantId: ctx.tenantId, deletedAt: null },
        include: { roles: true },
      });
      if (!partnerRow) throw new NotFoundException('Customer not found');
      partner = partnerRow;
      partnerCustomProfile = partnerRow.customProfile;
    }

    const splitRows = (dto.payments ?? []).filter((p) => Number(p.amount) > 0);
    const useSplit = splitRows.length > 0;
    if (!dto.paymentMode && !useSplit) {
      throw new BadRequestException('paymentMode or payments[] is required');
    }
    let paymentMode = (dto.paymentMode ?? splitRows[0]?.paymentMode ?? 'CASH') as ManufactureSalePaymentMode;
    const isCredit = paymentMode === ManufactureSalePaymentMode.CREDIT;
    if (useSplit && isCredit) {
      throw new BadRequestException('Split payment is not available on credit bills');
    }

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

    if (dto.saleChannel === 'INTERNAL' && partner) {
      const childLegalEntityId = parseLinkedLegalEntityId(partnerCustomProfile);
      if (childLegalEntityId) {
        const brandRows = await this.prisma.tenantBrand.findMany({
          where: {
            tenantId: ctx.tenantId,
            legalEntityId: childLegalEntityId,
            status: EntityStatus.ACTIVE,
          },
          select: { id: true },
        });
        const allowedBrandIds = new Set(brandRows.map((b) => b.id));
        const variantIds = [...new Set(resolvedLines.map((l) => l.variantId))];
        if (variantIds.length) {
          const variants = await this.prisma.tenantProductVariant.findMany({
            where: { id: { in: variantIds } },
            select: {
              id: true,
              tenantProduct: { select: { name: true, tenantBrandId: true } },
            },
          });
          for (const v of variants) {
            const brandId = v.tenantProduct.tenantBrandId;
            if (!brandId || !allowedBrandIds.has(brandId)) {
              throw new BadRequestException(
                `“${v.tenantProduct.name}” is not in this child company’s brand catalog. Choose FG SKUs linked to their GST unit only.`,
              );
            }
          }
        }
      }
    }

    const subtotal = resolvedLines.reduce((s, l) => s + l.taxableAmount, 0);
    const taxAmount = resolvedLines.reduce((s, l) => s + l.taxAmount, 0);
    let retailDiscountCodeId: string | undefined;
    let retailDiscountPct = 0;
    let retailDiscountFlat = 0;
    if (dto.discountCode?.trim() && retailBranchId && this.branchDiscount) {
      const validated = await this.branchDiscount.validateForSale(
        ctx.tenantId,
        retailBranchId,
        dto.discountCode,
        {
          partnerId: dto.partnerId,
          customerMobile: dto.customerMobile,
          actorUserId: userId,
          permissions: permissions ?? [],
        },
      );
      retailDiscountCodeId = validated.codeId;
      retailDiscountPct = validated.discountPercent;
      retailDiscountFlat = validated.discountAmount;
    }
    const billGross = subtotal + taxAmount;
    const retailCouponDiscount =
      retailDiscountFlat > 0
        ? computeFixedCashDiscountOnBill({ subtotal, taxAmount, grandTotal: billGross }, retailDiscountFlat)
        : retailDiscountPct > 0
          ? computeCashDiscountOnBill({ subtotal, taxAmount, grandTotal: billGross }, retailDiscountPct)
          : null;
    const retailDiscountAmount = retailCouponDiscount?.cashDiscountTotal ?? 0;
    const grandTotal = roundRetailMoney(Math.max(0, billGross - retailDiscountAmount));

    let splitPaymentRows = splitRows;
    if (useSplit) {
      const tenderRows = splitRows.map((p) => ({
        paymentMode: p.paymentMode,
        amount: Number(p.amount),
        transactionRef: p.transactionRef,
      }));
      const splitSum = roundRetailMoney(tenderRows.reduce((s, p) => s + p.amount, 0));
      if (!splitPaymentsWithinTolerance(tenderRows, grandTotal)) {
        throw new BadRequestException(
          `Split payments (${splitSum.toFixed(2)}) must equal bill total (${grandTotal.toFixed(2)})`,
        );
      }
      splitPaymentRows = normalizeSplitPaymentAmounts(tenderRows, grandTotal);
      paymentMode =
        splitPaymentRows.length > 1
          ? ManufactureSalePaymentMode.SPLIT
          : (splitPaymentRows[0].paymentMode as ManufactureSalePaymentMode);
    }

    if (isCredit && partner) {
      const creditLimit = Number(partner.creditLimit);
      const outstanding = Number(partner.currentOutstanding);
      if (creditLimit > 0 && outstanding + grandTotal > creditLimit) {
        throw new BadRequestException(
          `Credit limit exceeded · available ${Math.max(0, creditLimit - outstanding).toFixed(2)}`,
        );
      }
    }

    let icPoNoteTag: string | undefined;
    if (dto.interCompanyPurchaseOrderId && dto.saleChannel === 'INTERNAL' && this.interCompany) {
      const { purchaseOrder: icPo } = await this.interCompany.getPurchaseOrder(
        ctx.tenantId,
        dto.interCompanyPurchaseOrderId,
      );
      icPoNoteTag = `Against ${icPo.poNo} · child IC-PO plant sale`;
    }

    const billNo = await this.nextBillNo(ctx.tenantId);
    const billDate = resolveTransactionDateToday(dto.billDate);
    const orgCtx = await resolveWarehouseOrgContext(this.prisma, ctx.tenantId, warehouse.id);
    const dueDate = isCredit
      ? this.addDays(billDate, partner?.paymentTermsDays ?? dto.paymentTermsDays ?? 30)
      : null;

    const upiMode =
      paymentMode === ManufactureSalePaymentMode.UPI ||
      String(paymentMode).toUpperCase() === 'UPI';
    const retailManualUpiWithProof =
      Boolean(dto.paymentProofUrl?.trim()) &&
      Boolean(retailBranchId) &&
      !isCredit &&
      !useSplit &&
      upiMode;
    let paymentAwaitingApproval =
      dto.paymentAwaitingApproval === true &&
      Boolean(retailBranchId) &&
      !isCredit &&
      !useSplit &&
      upiMode &&
      !retailManualUpiWithProof;

    const cashfreeOrderId = dto.cashfreeOrderId?.trim();
    const razorpayOrderId = dto.razorpayOrderId?.trim();
    const razorpayPaymentId = dto.razorpayPaymentId?.trim();
    const razorpaySignature = dto.razorpaySignature?.trim();
    if (
      dto.paymentAwaitingApproval &&
      (!retailBranchId || !upiMode || useSplit || isCredit)
    ) {
      throw new BadRequestException(
        'paymentAwaitingApproval applies only to retail branch single UPI payments',
      );
    }

    if (cashfreeOrderId && retailBranchId && upiMode && !useSplit && !isCredit) {
      if (!this.paymentCollect) {
        throw new BadRequestException('Payment gateway is not available on this server');
      }
      await this.paymentCollect.verifyOrderPaid(
        ctx.tenantId,
        cashfreeOrderId,
        grandTotal,
        orgCtx?.legalEntityId ?? null,
      );
      paymentAwaitingApproval = false;
    }

    if (razorpayOrderId && razorpayPaymentId && retailBranchId && upiMode && !useSplit && !isCredit) {
      if (!this.paymentCollect) {
        throw new BadRequestException('Payment gateway is not available on this server');
      }
      await this.paymentCollect.verifyRazorpayPaidForSale(ctx.tenantId, {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        expectedAmountInr: grandTotal,
      });
      paymentAwaitingApproval = false;
    }

    let initialPaid = !isCredit ? grandTotal : Number(dto.advanceAmount ?? 0);
    let balanceDue = Math.max(0, grandTotal - initialPaid);
    if (paymentAwaitingApproval) {
      initialPaid = 0;
      balanceDue = grandTotal;
    }

    const paymentsForCashBook: Array<{
      id: string;
      amount: Prisma.Decimal;
      paymentMode: string | null;
      receiptNo: string | null;
      paidAt: Date;
    }> = [];

    const bill = await this.prisma.$transaction(async (tx) => {
      const lineFifo: FifoAllocation[] = [];
      for (const l of resolvedLines) {
        if (l.stockQuantity <= 0) {
          lineFifo.push({ productionBatchId: null, lotNo: null, expiryDate: null });
          continue;
        }
        const fifo = await allocateProductionBatchForSale(
          tx,
          ctx.tenantId,
          l.variantId,
          warehouse.id,
          l.stockQuantity,
          l.productName,
          l.productionBatchId,
        );
        lineFifo.push(fifo);
      }

      const created = await tx.manufactureSupplyBill.create({
        data: {
          tenantId: ctx.tenantId,
          billNo,
          billDate,
          partnerId: dto.partnerId,
          customerName: dto.customerName?.trim() || partner?.displayName,
          saleChannel:
            dto.saleChannel ??
            (fieldEmployeeId ? 'FIELD' : retailBranchId ? 'RETAIL_BRANCH' : 'WHOLESALE'),
          paymentMode,
          gstTreatment,
          retailBranchId,
          warehouseId: warehouse.id,
          legalEntityId: orgCtx?.legalEntityId ?? null,
          businessUnitId: orgCtx?.businessUnitId ?? null,
          workSiteId,
          fieldEmployeeId,
          status:
            balanceDue <= 0
              ? ManufactureSupplyBillStatus.PAID
              : initialPaid > 0
                ? ManufactureSupplyBillStatus.PARTIALLY_PAID
                : ManufactureSupplyBillStatus.OPEN,
          subtotal,
          taxAmount,
          grandTotal,
          ...(retailCouponDiscount
            ? {
                cashDiscountPercent: retailCouponDiscount.discountPercent,
                cashDiscountTaxable: retailCouponDiscount.cashDiscountTaxable,
                cashDiscountTax: retailCouponDiscount.cashDiscountTax,
                cashDiscountTotal: retailCouponDiscount.cashDiscountTotal,
                invoiceSubtotal: retailCouponDiscount.invoiceSubtotal,
                invoiceTaxAmount: retailCouponDiscount.invoiceTaxAmount,
                invoiceGrandTotal: retailCouponDiscount.invoiceGrandTotal,
                cashDiscountAppliedAt: new Date(),
              }
            : {}),
          amountPaid: initialPaid,
          balanceDue,
          dueDate,
          notes: [
            icPoNoteTag,
            dto.notes?.trim(),
            retailDiscountCodeId
              ? retailDiscountFlat > 0
                ? `Retail discount ₹${retailDiscountFlat} (code ${dto.discountCode?.trim().toUpperCase()})`
                : `Retail discount ${retailDiscountPct}% (code ${dto.discountCode?.trim().toUpperCase()})`
              : '',
          ]
            .filter(Boolean)
            .join(' · ') || undefined,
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
              lotNo: lineFifo[i]?.lotNo ?? undefined,
              expiryDate: lineFifo[i]?.expiryDate ?? undefined,
              productionBatchId: lineFifo[i]?.productionBatchId ?? undefined,
              sortOrder: i,
            })),
          },
        },
        include: { lines: true },
      });

      if (retailDiscountCodeId && retailBranchId) {
        await this.branchDiscount!.markUsed(tx, ctx.tenantId, retailDiscountCodeId, created.id, retailBranchId);
      }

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
          legalEntityId: orgCtx?.legalEntityId ?? undefined,
          businessUnitId: orgCtx?.businessUnitId ?? undefined,
        });
        await tx.businessPartner.update({
          where: { id: partner.id },
          data: { currentOutstanding: { increment: grandTotal } },
        });
      }

      const paymentRows = useSplit
        ? splitPaymentRows
        : paymentAwaitingApproval && grandTotal > 0
          ? [
              {
                paymentMode: dto.paymentMode ?? paymentMode,
                amount: grandTotal,
                transactionRef: dto.transactionRef,
              },
            ]
          : initialPaid > 0
            ? [
                {
                  paymentMode: dto.paymentMode ?? paymentMode,
                  amount: initialPaid,
                  transactionRef: dto.transactionRef,
                },
              ]
            : [];

      for (let pi = 0; pi < paymentRows.length; pi += 1) {
        const row = paymentRows[pi];
        const amt = Number(row.amount);
        const pendingUpi =
          paymentAwaitingApproval && !useSplit && pi === 0 && upiMode;
        const paymentStatus = pendingUpi
          ? ManufacturePaymentApprovalStatus.PENDING_APPROVAL
          : ManufacturePaymentApprovalStatus.APPROVED;
        const txRef = pendingUpi
          ? row.transactionRef?.trim() || dto.transactionRef?.trim()
          : razorpayPaymentId ||
            cashfreeOrderId ||
            row.transactionRef?.trim() ||
            dto.transactionRef?.trim();
        const proofUrl = dto.paymentProofUrl?.trim() || undefined;
        const proofName = dto.paymentProofName?.trim() || undefined;
        const payment = await tx.manufactureSupplyBillPayment.create({
          data: {
            tenantId: ctx.tenantId,
            supplyBillId: created.id,
            receiptNo:
              paymentStatus === ManufacturePaymentApprovalStatus.APPROVED
                ? pi === 0
                  ? `RCP-${billNo}`
                  : `RCP-${billNo}-${pi + 1}`
                : null,
            amount: amt,
            paymentMode: row.paymentMode,
            transactionRef: txRef,
            documentUrl:
              retailManualUpiWithProof && pi === 0
                ? proofUrl
                : pendingUpi
                  ? proofUrl
                  : undefined,
            documentName:
              retailManualUpiWithProof && pi === 0
                ? proofName
                : pendingUpi
                  ? proofName
                  : undefined,
            status: paymentStatus,
            notes: retailManualUpiWithProof && pi === 0
              ? `Manual UPI · payment proof${txRef ? ` · ${txRef}` : ''}`
              : pendingUpi
                ? `UPI pending accounts review${txRef ? ` · ref ${txRef}` : ''}`
                : razorpayPaymentId
                  ? `Razorpay PG · ${razorpayPaymentId}`
                : cashfreeOrderId
                  ? `Cashfree PG · ${cashfreeOrderId}`
                  : useSplit
                    ? `Split tender (${row.paymentMode})`
                    : isCredit
                      ? 'Advance on supply bill'
                      : 'Full payment on delivery',
            createdBy: userId,
            approvedBy:
              paymentStatus === ManufacturePaymentApprovalStatus.APPROVED ? userId : undefined,
            approvedAt:
              paymentStatus === ManufacturePaymentApprovalStatus.APPROVED ? new Date() : undefined,
          },
        });
        if (paymentStatus === ManufacturePaymentApprovalStatus.APPROVED) {
          paymentsForCashBook.push(payment);
        }
        if (partner && paymentStatus === ManufacturePaymentApprovalStatus.APPROVED) {
          await this.postLedger(tx, ctx.tenantId, partner.id, {
            entryType: ManufactureLedgerEntryType.RECEIPT,
            refType: 'SUPPLY_BILL_PAYMENT',
            refId: created.id,
            refNo: billNo,
            debit: 0,
            credit: amt,
            notes:
              retailManualUpiWithProof && pi === 0
                ? 'Manual UPI payment'
                : 'Payment against supply bill',
            entryDate: billDate,
            createdBy: userId,
            legalEntityId: orgCtx?.legalEntityId ?? undefined,
            businessUnitId: orgCtx?.businessUnitId ?? undefined,
          });
          await tx.businessPartner.update({
            where: { id: partner.id },
            data: { currentOutstanding: { decrement: amt } },
          });
        }
      }

      if (supplyBillRequiresGatePass(created.saleChannel, created.retailBranchId)) {
        const passNo = await this.nextPassNo(ctx.tenantId, tx);
        const qrToken = randomBytes(24).toString('hex');
        const itemsSummary = resolvedLines
          .map((l) => `${l.productName} x${l.quantity}`)
          .join(', ')
          .slice(0, 500);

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
      }

      return created;
    });

    for (const payRow of paymentsForCashBook) {
      await this.postCashBookForPayment(
        ctx.tenantId,
        payRow,
        {
          billNo,
          customerName: dto.customerName?.trim() || partner?.displayName,
          legalEntityId: orgCtx?.legalEntityId ?? null,
          businessUnitId: orgCtx?.businessUnitId ?? null,
          retailBranchId,
          billDate,
          createdBy: userId,
        },
        userId,
      );
    }

    if (balanceDue <= 0) {
      await this.touchSchemeProgress(ctx.tenantId, bill.id, userId);
    }

    let gstInvoice: { id: string; invoiceNo: string } | null = null;
    if (balanceDue <= 0) {
      gstInvoice = await this.convertToGstInvoice(ctx, bill.id, userId);
    }

    const full = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: bill.id },
      include: { lines: true, gatePass: true, payments: true },
    });

    if (
      dto.interCompanyPurchaseOrderId &&
      dto.saleChannel === 'INTERNAL' &&
      this.interCompany &&
      full
    ) {
      await this.interCompany.applyPlantInternalSaleToPurchaseOrder(
        ctx.tenantId,
        dto.interCompanyPurchaseOrderId,
        {
          billNo: full.billNo,
          lines: full.lines.map((l) => ({
            tenantProductVariantId: l.tenantProductVariantId,
            quantity: l.quantity,
            rate: l.rate,
          })),
        },
      );
      let icPlantDelivery: { ok: boolean; message?: string } = { ok: true };
      if (this.warehouse) {
        try {
          const ensured = await this.warehouse.ensureIcPoPlantDeliveryTransferForPo(
            ctx.tenantId,
            dto.interCompanyPurchaseOrderId,
            full.id,
            userId,
          );
          if (ensured.created === false && ensured.reason !== 'transfer_exists') {
            throw new BadRequestException(
              ensured.reason === 'no_stock_qty'
                ? 'Could not build depot delivery — bill qty converted to 0 stock units (check UOM on bill lines).'
                : `Could not create child depot delivery (${ensured.reason ?? 'unknown'}).`,
            );
          }
          await this.warehouse.dispatchIcPoPlantDeliveryForBill(
            ctx.tenantId,
            full.id,
            userId,
            this.interCompany,
          );
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          icPlantDelivery = { ok: false, message: msg };
          this.logger.error(`IC-PO plant→depot delivery failed for ${full.billNo}: ${msg}`);
          const stamp = `IC depot dispatch pending: ${msg}`;
          if (!full.notes?.includes(stamp)) {
            await this.prisma.manufactureSupplyBill.update({
              where: { id: full.id },
              data: {
                notes: [full.notes?.trim(), stamp].filter(Boolean).join('\n'),
              },
            });
            full.notes = [full.notes?.trim(), stamp].filter(Boolean).join('\n');
          }
        }
      }

      if (!full) throw new NotFoundException('Supply bill not found after save');
      const enrichedLines = await this.attachFgBatchNoToBillLines(ctx.tenantId, full.lines);
      const billerName = await this.resolveBillBillerName(ctx.tenantId, full.createdBy ?? userId);

      return {
        bill: {
          ...this.formatBill({ ...full, lines: enrichedLines }),
          billerName,
        },
        gstInvoice,
        icPlantDelivery,
      };
    }

    if (!full) throw new NotFoundException('Supply bill not found after save');
    const enrichedLines = await this.attachFgBatchNoToBillLines(ctx.tenantId, full.lines);
    const billerName = await this.resolveBillBillerName(ctx.tenantId, full.createdBy ?? userId);

    return {
      bill: {
        ...this.formatBill({ ...full, lines: enrichedLines }),
        billerName,
      },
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
      include: { lines: true },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    if (bill.status === ManufactureSupplyBillStatus.INVOICED) {
      throw new BadRequestException('Bill already converted to GST invoice');
    }
    if (bill.status === ManufactureSupplyBillStatus.CANCELLED) {
      throw new BadRequestException('Bill is cancelled');
    }

    const amount = dto.amount;
    const balanceDue = Number(bill.balanceDue);
    if (balanceDue <= 0.02) {
      return this.getSupplyBill(ctx.tenantId, billId);
    }

    await this.validatePaymentAmount(ctx.tenantId, bill, amount);

    const mode = (dto.paymentMode ?? 'CASH').toUpperCase();
    const rzpOrderId = dto.razorpayOrderId?.trim();
    const rzpPaymentId = dto.razorpayPaymentId?.trim();
    if (rzpOrderId && rzpPaymentId && mode === 'UPI') {
      if (!this.paymentCollect) {
        throw new BadRequestException('Payment gateway is not available on this server');
      }
      await this.paymentCollect.verifyRazorpayPaidForSale(ctx.tenantId, {
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: dto.razorpaySignature,
        expectedAmountInr: amount,
      });
      const pendingRzp = await this.prisma.manufactureSupplyBillPayment.findFirst({
        where: {
          tenantId: ctx.tenantId,
          supplyBillId: billId,
          status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
          paymentMode: 'UPI',
        },
        orderBy: { paidAt: 'desc' },
      });
      if (pendingRzp && Math.abs(Number(pendingRzp.amount) - amount) <= 0.02) {
        return this.finalizeRazorpayPendingPayment(
          ctx,
          bill,
          pendingRzp.id,
          {
            amount,
            paymentMode: 'UPI',
            transactionRef: rzpPaymentId,
            notes: `Razorpay PG · ${rzpPaymentId}`,
          },
          userId,
        );
      }
    }

    const manualRetailUpiProof = this.isRetailManualUpiWithProof(bill, mode, dto.documentUrl);
    const paymentNotes =
      dto.notes?.trim() ||
      (manualRetailUpiProof ? 'Manual UPI · payment proof' : undefined);

    if (manualRetailUpiProof) {
      const pending = await this.prisma.manufactureSupplyBillPayment.findFirst({
        where: {
          tenantId: ctx.tenantId,
          supplyBillId: billId,
          status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
        },
        orderBy: { paidAt: 'desc' },
      });
      if (pending && Math.abs(Number(pending.amount) - amount) <= 0.02) {
        return this.finalizeRetailManualUpiProofPayment(
          ctx,
          bill,
          pending.id,
          {
            amount,
            paymentMode: mode,
            transactionRef: dto.transactionRef?.trim() || pending.transactionRef,
            documentUrl: dto.documentUrl!.trim(),
            documentName: dto.documentName?.trim(),
            notes: paymentNotes,
          },
          userId,
        );
      }

      const approvedUpi = await this.prisma.manufactureSupplyBillPayment.findFirst({
        where: {
          tenantId: ctx.tenantId,
          supplyBillId: billId,
          status: ManufacturePaymentApprovalStatus.APPROVED,
          paymentMode: 'UPI',
        },
        orderBy: { paidAt: 'desc' },
      });
      if (approvedUpi && Math.abs(Number(approvedUpi.amount) - amount) <= 0.02) {
        const alreadyPosted = await this.prisma.manufactureCashBookEntry.findFirst({
          where: {
            tenantId: ctx.tenantId,
            sourceType: ManufactureCashBookSource.SALE_RECEIPT,
            sourceId: approvedUpi.id,
          },
        });
        if (alreadyPosted) {
          return this.getSupplyBill(ctx.tenantId, billId);
        }
        await this.postCashBookForPayment(ctx.tenantId, approvedUpi, bill, userId);
        await this.rejectSupersededPendingPayments(ctx.tenantId, billId, approvedUpi.id);
        return this.getSupplyBill(ctx.tenantId, billId);
      }
    }

    const canApprove = this.canApproveCollection(permissions) || manualRetailUpiProof;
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
    let approvedPayment: {
      id: string;
      amount: Prisma.Decimal;
      paymentMode: string | null;
      receiptNo: string | null;
      paidAt: Date;
    } | null = null;
    let approvedPaymentId: string | undefined;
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
          notes: paymentNotes,
          status: ManufacturePaymentApprovalStatus.APPROVED,
          createdBy: userId,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      approvedPayment = payment;
      approvedPaymentId = payment.id;
      return this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
    });

    if (approvedPayment) {
      await this.postCashBookForPayment(ctx.tenantId, approvedPayment, bill, userId);
    }

    if (newBalance <= 0) {
      await this.rejectSupersededPendingPayments(ctx.tenantId, billId, approvedPaymentId);
      await this.touchSchemeProgress(ctx.tenantId, billId, userId);
      gstInvoice = await this.convertToGstInvoice(ctx, billId, userId);
    }

    if (this.finance && bill.partnerId && amount > 0) {
      await this.finance.autoApplyOpenSchemeRewards(ctx.tenantId, bill.partnerId, undefined, userId);
    }

    const result = await this.getSupplyBill(ctx.tenantId, billId);
    return { ...result, gstInvoice, pendingApproval: false };
  }

  /** Branch desk UPI with uploaded screenshot — posts to ledger/cash book without accounts approval. */
  private isRetailManualUpiWithProof(
    bill: { saleChannel?: string | null; retailBranchId?: string | null },
    paymentMode: string,
    documentUrl?: string | null,
  ) {
    if (!documentUrl?.trim()) return false;
    if (paymentMode !== 'UPI') return false;
    return bill.retailBranchId != null || bill.saleChannel === 'RETAIL_BRANCH';
  }

  private async finalizeRetailManualUpiProofPayment(
    ctx: TenantContext,
    bill: {
      id: string;
      billNo: string;
      billDate: Date;
      partnerId: string | null;
      warehouseId: string | null;
      legalEntityId: string | null;
      businessUnitId: string | null;
      customerName: string | null;
      subtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      grandTotal: Prisma.Decimal;
      amountPaid: Prisma.Decimal;
      balanceDue: Prisma.Decimal;
      gstInvoiceId: string | null;
      cashDiscountTotal: Prisma.Decimal;
      invoiceGrandTotal: Prisma.Decimal | null;
      retailBranchId: string | null;
      saleChannel: string | null;
      lines: Array<{
        id: string;
        taxableAmount: Prisma.Decimal;
        taxAmount: Prisma.Decimal;
        lineTotal: Prisma.Decimal;
        rate: Prisma.Decimal;
        quantity: Prisma.Decimal;
      }>;
    },
    paymentId: string,
    patch: {
      amount: number;
      paymentMode: string;
      transactionRef?: string | null;
      documentUrl: string;
      documentName?: string | null;
      notes?: string;
    },
    userId?: string,
  ) {
    let gstInvoice: { id: string; invoiceNo: string } | null = null;
    let approvedPayment: {
      id: string;
      amount: Prisma.Decimal;
      paymentMode: string | null;
      receiptNo: string | null;
      paidAt: Date;
      transactionRef?: string | null;
      notes: string | null;
    } | null = null;

    const receiptNo = await this.nextReceiptNo(ctx.tenantId);
    const newBalance = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.manufactureSupplyBillPayment.update({
        where: { id: paymentId },
        data: {
          status: ManufacturePaymentApprovalStatus.APPROVED,
          receiptNo,
          paymentMode: patch.paymentMode,
          transactionRef: patch.transactionRef?.trim() || undefined,
          documentUrl: patch.documentUrl,
          documentName: patch.documentName?.trim() || undefined,
          notes: patch.notes,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      approvedPayment = {
        id: payment.id,
        amount: payment.amount,
        paymentMode: payment.paymentMode,
        receiptNo: payment.receiptNo,
        paidAt: payment.paidAt,
        transactionRef: payment.transactionRef,
        notes: payment.notes,
      };
      return this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
    });

    if (approvedPayment) {
      await this.postCashBookForPayment(ctx.tenantId, approvedPayment, bill, userId);
    }

    if (newBalance <= 0) {
      await this.rejectSupersededPendingPayments(ctx.tenantId, bill.id, paymentId);
    }

    if (newBalance <= 0) {
      await this.touchSchemeProgress(ctx.tenantId, bill.id, userId);
      gstInvoice = await this.convertToGstInvoice(ctx, bill.id, userId);
    }

    if (this.finance && bill.partnerId && patch.amount > 0) {
      await this.finance.autoApplyOpenSchemeRewards(ctx.tenantId, bill.partnerId, undefined, userId);
    }

    const result = await this.getSupplyBill(ctx.tenantId, bill.id);
    return { ...result, gstInvoice, pendingApproval: false };
  }

  private async finalizeRazorpayPendingPayment(
    ctx: TenantContext,
    bill: Parameters<ManufacturingSalesService['finalizeRetailManualUpiProofPayment']>[1],
    paymentId: string,
    patch: {
      amount: number;
      paymentMode: string;
      transactionRef?: string | null;
      notes?: string;
    },
    userId?: string,
  ) {
    let gstInvoice: { id: string; invoiceNo: string } | null = null;
    let approvedPayment: {
      id: string;
      amount: Prisma.Decimal;
      paymentMode: string | null;
      receiptNo: string | null;
      paidAt: Date;
      transactionRef?: string | null;
      notes: string | null;
    } | null = null;

    const receiptNo = await this.nextReceiptNo(ctx.tenantId);
    const newBalance = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.manufactureSupplyBillPayment.update({
        where: { id: paymentId },
        data: {
          status: ManufacturePaymentApprovalStatus.APPROVED,
          receiptNo,
          paymentMode: patch.paymentMode,
          transactionRef: patch.transactionRef?.trim() || undefined,
          notes: patch.notes,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      approvedPayment = {
        id: payment.id,
        amount: payment.amount,
        paymentMode: payment.paymentMode,
        receiptNo: payment.receiptNo,
        paidAt: payment.paidAt,
        transactionRef: payment.transactionRef,
        notes: payment.notes,
      };
      return this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
    });

    if (approvedPayment) {
      await this.postCashBookForPayment(ctx.tenantId, approvedPayment, bill, userId);
    }

    if (newBalance <= 0) {
      await this.rejectSupersededPendingPayments(ctx.tenantId, bill.id, paymentId);
      await this.touchSchemeProgress(ctx.tenantId, bill.id, userId);
      gstInvoice = await this.convertToGstInvoice(ctx, bill.id, userId);
    }

    if (this.finance && bill.partnerId && patch.amount > 0) {
      await this.finance.autoApplyOpenSchemeRewards(ctx.tenantId, bill.partnerId, undefined, userId);
    }

    const result = await this.getSupplyBill(ctx.tenantId, bill.id);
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
      payments: rows
        .filter((p) => Number(p.supplyBill.balanceDue) > 0.02)
        .map((p) => ({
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
      include: { supplyBill: { include: { lines: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== ManufacturePaymentApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Payment is not pending approval');
    }

    const bill = payment.supplyBill;
    if (bill.status === ManufactureSupplyBillStatus.INVOICED) {
      throw new BadRequestException('Bill already invoiced');
    }
    await this.validatePaymentAmount(ctx.tenantId, bill, Number(payment.amount));

    const receiptNo = payment.receiptNo ?? (await this.nextReceiptNo(ctx.tenantId));
    let gstInvoice: { id: string; invoiceNo: string } | null = null;

    const fieldCashPendingOwner =
      (payment.paymentMode ?? '').toUpperCase() === 'CASH' &&
      (bill.saleChannel === 'FIELD' || bill.fieldEmployeeId);

    const newBalance = await this.prisma.$transaction(async (tx) => {
      await tx.manufactureSupplyBillPayment.update({
        where: { id: paymentId },
        data: {
          status: fieldCashPendingOwner
            ? ManufacturePaymentApprovalStatus.PENDING_OWNER
            : ManufacturePaymentApprovalStatus.APPROVED,
          receiptNo,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      return this.applyPaymentToBill(tx, ctx.tenantId, bill, payment, userId);
    });

    if (!fieldCashPendingOwner) {
      await this.postCashBookForPayment(
        ctx.tenantId,
        { ...payment, receiptNo, paidAt: payment.paidAt },
        bill,
        userId,
      );
    }

    if (newBalance <= 0) {
      await this.rejectSupersededPendingPayments(ctx.tenantId, bill.id, paymentId);
      await this.touchSchemeProgress(ctx.tenantId, bill.id, userId);
      gstInvoice = await this.convertToGstInvoice(ctx, bill.id, userId);
    }

    const result = await this.getSupplyBill(ctx.tenantId, bill.id);
    return { ...result, gstInvoice, pendingOwner: fieldCashPendingOwner };
  }

  async approveOwnerPayment(ctx: TenantContext, paymentId: string, userId?: string) {
    const payment = await this.prisma.manufactureSupplyBillPayment.findFirst({
      where: { id: paymentId, tenantId: ctx.tenantId },
      include: { supplyBill: { include: { lines: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== ManufacturePaymentApprovalStatus.PENDING_OWNER) {
      throw new BadRequestException('Payment is not awaiting owner approval');
    }
    const bill = payment.supplyBill;
    const receiptNo = payment.receiptNo ?? (await this.nextReceiptNo(ctx.tenantId));
    let gstInvoice: { id: string; invoiceNo: string } | null = null;

    await this.prisma.manufactureSupplyBillPayment.update({
      where: { id: paymentId },
      data: {
        status: ManufacturePaymentApprovalStatus.APPROVED,
        ownerApprovedBy: userId,
        ownerApprovedAt: new Date(),
      },
    });

    await this.postCashBookForPayment(
      ctx.tenantId,
      { ...payment, receiptNo, paidAt: payment.paidAt },
      bill,
      userId,
    );

    const balance = Number(bill.balanceDue);
    if (balance <= 0) {
      await this.touchSchemeProgress(ctx.tenantId, bill.id, userId);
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
      include: { lines: true },
      orderBy: [{ billDate: 'asc' }, { dueDate: 'asc' }],
    });

    const receiptNo = dto.refNo?.trim() || (await this.nextReceiptNo(ctx.tenantId));
    const entryDate = resolveTransactionDateToday(dto.entryDate);
    const paymentMode = (dto.paymentMode ?? 'CASH').toUpperCase();

    let remaining = amount;
    const allocations: Array<{ billId: string; billNo: string; amount: number }> = [];
    const fullyPaidBillIds: string[] = [];
    let receiptLegalEntityId: string | undefined;
    let receiptBusinessUnitId: string | undefined;

    await this.prisma.$transaction(async (tx) => {
      for (const bill of openBills) {
        if (remaining <= 0) break;
        const grossDue = Number(bill.balanceDue);
        let applyAmount = Math.min(remaining, grossDue);
        if (applyAmount <= 0) continue;
        // When cash discount applies, only the net amount is recorded as payment but the
        // discount portion is already credited on the ledger — consume the full bill balance
        // from the receipt pool so we do not post a spurious unallocated advance.
        let consumeFromRemaining = applyAmount;
        if (applyAmount >= grossDue - 0.01) {
          const net = await this.resolveNetCollectAmount(ctx.tenantId, bill);
          if (net != null && net < applyAmount) {
            consumeFromRemaining = grossDue;
            applyAmount = net;
          }
        }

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
        remaining -= consumeFromRemaining;
        if (newBalance <= 0) fullyPaidBillIds.push(bill.id);

        if (!receiptLegalEntityId) {
          receiptLegalEntityId = bill.legalEntityId ?? undefined;
          receiptBusinessUnitId = bill.businessUnitId ?? undefined;
          if (!receiptLegalEntityId && bill.warehouseId) {
            const whOrg = await resolveWarehouseOrgContext(tx, ctx.tenantId, bill.warehouseId);
            receiptLegalEntityId = whOrg?.legalEntityId ?? undefined;
            receiptBusinessUnitId = whOrg?.businessUnitId ?? undefined;
          }
        }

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
          legalEntityId: receiptLegalEntityId,
          businessUnitId: receiptBusinessUnitId,
        });
        await tx.businessPartner.update({
          where: { id: dto.partnerId },
          data: { currentOutstanding: { decrement: remaining } },
        });
      }
    });

    const gstInvoices: Array<{ billId: string; id: string; invoiceNo: string }> = [];
    for (const billId of fullyPaidBillIds) {
      await this.touchSchemeProgress(ctx.tenantId, billId, userId);
      const inv = await this.convertToGstInvoice(ctx, billId, userId);
      gstInvoices.push({ billId, ...inv });
    }

    const refreshedPartner = await this.prisma.businessPartner.findFirst({
      where: { id: dto.partnerId },
      select: { currentOutstanding: true },
    });

    if (this.finance && allocations.length > 0) {
      await this.finance.autoApplyOpenSchemeRewards(ctx.tenantId, dto.partnerId, undefined, userId);
    }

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

    const invoiceSubtotal = bill.invoiceSubtotal ?? bill.subtotal;
    const invoiceTaxAmount = bill.invoiceTaxAmount ?? bill.taxAmount;
    const invoiceGrandTotal = bill.invoiceGrandTotal ?? bill.grandTotal;
    const discountNote =
      Number(bill.cashDiscountTotal) > 0
        ? ` · early payment discount ${Number(bill.cashDiscountPercent)}% (−${Number(bill.cashDiscountTotal)})`
        : '';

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
          subtotal: invoiceSubtotal,
          taxAmount: invoiceTaxAmount,
          grandTotal: invoiceGrandTotal,
          status: TradeDocumentStatus.CONFIRMED,
          notes: `Converted from supply bill ${bill.billNo}${discountNote}`,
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
      include: {
        supplyBill: {
          include: {
            lines: { orderBy: { sortOrder: 'asc' } },
            payments: { orderBy: { paidAt: 'desc' } },
          },
        },
        stockTransfer: {
          select: {
            id: true,
            notes: true,
            transferNo: true,
            status: true,
            grandTotal: true,
            transferDate: true,
            fromWarehouseId: true,
            toWarehouseId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    await this.attachWarehouseKindsToGatePassTransfers(tenantId, passes);
    const plantPasses = passes.filter((p) => gatePassRowIsPlantRelevant(p));
    return { passes: plantPasses.slice(0, 200).map((p) => this.formatGatePass(p)) };
  }

  async listChildDepotGatePasses(tenantId: string, depotWarehouseId: string, status?: string) {
    const scopedTransfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        OR: [{ toWarehouseId: depotWarehouseId }, { fromWarehouseId: depotWarehouseId }],
      },
      select: { id: true },
    });
    const transferIds = scopedTransfers.map((t) => t.id);
    if (!transferIds.length) return { passes: [] };

    const where: Prisma.ManufactureGatePassWhereInput = {
      tenantId,
      stockTransferId: { in: transferIds },
    };
    if (status) where.status = status as ManufactureGatePassStatus;
    const passes = await this.prisma.manufactureGatePass.findMany({
      where,
      include: {
        stockTransfer: {
          select: {
            id: true,
            notes: true,
            transferNo: true,
            status: true,
            grandTotal: true,
            transferDate: true,
            fromWarehouseId: true,
            toWarehouseId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 120,
    });
    await this.attachWarehouseKindsToGatePassTransfers(tenantId, passes);
    const childPasses = passes.filter((p) => gatePassRowIsChildDepotRelevant(p));
    return { passes: childPasses.map((p) => this.formatGatePass(p)) };
  }

  private async attachWarehouseKindsToGatePassTransfers(
    tenantId: string,
    passes: Array<{
      stockTransfer?: {
        fromWarehouseId: string;
        toWarehouseId: string;
        notes?: string | null;
        toWarehouse?: { warehouseKind?: string };
        fromWarehouse?: { warehouseKind?: string };
      } | null;
    }>,
  ) {
    const whIds = new Set<string>();
    for (const p of passes) {
      const t = p.stockTransfer;
      if (!t) continue;
      whIds.add(t.fromWarehouseId);
      whIds.add(t.toWarehouseId);
    }
    if (!whIds.size) return;
    const rows = await this.prisma.warehouse.findMany({
      where: { tenantId, id: { in: [...whIds] } },
      select: { id: true, warehouseKind: true },
    });
    const kindById = new Map(rows.map((r) => [r.id, r.warehouseKind]));
    for (const p of passes) {
      const t = p.stockTransfer;
      if (!t) continue;
      t.fromWarehouse = { warehouseKind: kindById.get(t.fromWarehouseId) };
      t.toWarehouse = { warehouseKind: kindById.get(t.toWarehouseId) };
    }
  }

  async previewGatePass(ctx: TenantContext, rawToken: string) {
    const qrToken = normalizeGateQrToken(rawToken);
    if (!qrToken) throw new BadRequestException('Invalid QR code');
    const pass = await this.findGatePassByToken(ctx.tenantId, qrToken);
    if (!pass) throw new NotFoundException('Invalid gate pass QR — not found');
    return this.formatGatePassDetail(pass);
  }

  async approveGatePassById(
    ctx: TenantContext,
    passId: string,
    dto: ApproveMfgGatePassExitDto,
    userId?: string,
  ) {
    const pass = await this.prisma.manufactureGatePass.findFirst({
      where: { id: passId, tenantId: ctx.tenantId },
      include: {
        supplyBill: {
          include: {
            lines: { orderBy: { sortOrder: 'asc' } },
            payments: { orderBy: { paidAt: 'desc' } },
          },
        },
        stockTransfer: true,
      },
    });
    if (!pass) throw new NotFoundException('Gate pass not found');
    return this.finalizeGatePassExit(ctx, pass, dto, userId);
  }

  async scanGatePass(ctx: TenantContext, dto: ScanMfgGatePassDto, userId?: string) {
    const qrToken = normalizeGateQrToken(dto.qrToken);
    if (!qrToken) throw new BadRequestException('Invalid QR code');

    const pass = await this.findGatePassByToken(ctx.tenantId, qrToken);
    if (!pass) throw new NotFoundException('Invalid gate pass QR');
    return this.finalizeGatePassExit(ctx, pass, dto, userId);
  }

  private async finalizeGatePassExit(
    ctx: TenantContext,
    pass: NonNullable<Awaited<ReturnType<typeof this.findGatePassByToken>>>,
    dto: ApproveMfgGatePassExitDto,
    userId?: string,
  ) {
    if (pass.status === ManufactureGatePassStatus.EXIT_APPROVED) {
      return {
        pass: this.formatGatePass(pass),
        message: 'Already approved at gate',
        alreadyScanned: true,
      };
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
        exitPhotoUrl: dto.exitPhotoUrl?.trim() || pass.exitPhotoUrl,
        exitPhotoName: dto.exitPhotoName?.trim() || pass.exitPhotoName,
        notes: dto.notes?.trim() || pass.notes,
      },
      include: {
        supplyBill: {
          include: {
            lines: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });

    if (
      updated.supplyBill?.saleChannel === 'INTERNAL' &&
      this.warehouse &&
      this.interCompany
    ) {
      try {
        await this.warehouse.tryDispatchIcPoPlantDeliveryAfterGateExit(
          ctx.tenantId,
          { notes: updated.supplyBill.notes },
          userId,
          this.interCompany,
        );
      } catch (e) {
        this.logger.warn(
          `IC-PO auto-dispatch after gate exit skipped: ${e instanceof Error ? e.message : e}`,
        );
      }
    }

    return {
      pass: this.formatGatePass(updated),
      message: 'Exit approved — vehicle cleared at gate',
      alreadyScanned: false,
    };
  }

  private webBaseUrl() {
    return (
      process.env.WEB_URL?.trim() ||
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      'http://localhost:3100'
    );
  }

  private async findGatePassByToken(tenantId: string, qrToken: string) {
    return this.prisma.manufactureGatePass.findFirst({
      where: { tenantId, qrToken },
      include: {
        supplyBill: {
          include: {
            lines: { orderBy: { sortOrder: 'asc' } },
            payments: { orderBy: { paidAt: 'desc' } },
          },
        },
        stockTransfer: true,
      },
    });
  }

  private formatGatePassSupplyBill(
    bill: {
      id: string;
      billNo: string;
      customerName: string | null;
      grandTotal: Prisma.Decimal;
      billDate: Date;
      status: ManufactureSupplyBillStatus;
      paymentMode: ManufactureSalePaymentMode;
      amountPaid: Prisma.Decimal;
      balanceDue: Prisma.Decimal;
      dueDate: Date | null;
      gstInvoiceNo: string | null;
      payments?: Array<{ amount: Prisma.Decimal; status?: string | null }>;
      lines?: Array<{
        productName: string;
        quantity: Prisma.Decimal;
        uom: string | null;
        rate: Prisma.Decimal;
        lineTotal: Prisma.Decimal;
        freeQty: Prisma.Decimal;
        isFree: boolean;
      }>;
    } | null | undefined,
  ) {
    if (!bill) return null;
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
    const lines = (bill.lines ?? []).map((l) => ({
      productName: l.productName,
      quantity: Number(l.quantity),
      uom: l.uom,
      rate: Number(l.rate),
      lineTotal: Number(l.lineTotal),
      freeQty: Number(l.freeQty),
      isFree: l.isFree,
    }));
    return {
      id: bill.id,
      billNo: bill.billNo,
      customerName: bill.customerName,
      grandTotal: Number(bill.grandTotal),
      amountPaid: Number(bill.amountPaid),
      balanceDue: Number(bill.balanceDue),
      billDate: bill.billDate.toISOString().slice(0, 10),
      dueDate: bill.dueDate?.toISOString().slice(0, 10) ?? null,
      status: bill.status,
      paymentMode: bill.paymentMode,
      paymentStatus: paymentMeta.paymentStatus,
      pendingPaymentAmount: paymentMeta.pendingPaymentAmount,
      gstInvoiceNo: bill.gstInvoiceNo,
      lines,
    };
  }

  private formatGatePass(pass: {
    id: string;
    passNo: string;
    qrToken: string;
    vehicleNo: string | null;
    driverName: string | null;
    driverMobile: string | null;
    itemsSummary: string | null;
    status: ManufactureGatePassStatus;
    exitAt: Date | null;
    exitScannedAt: Date | null;
    exitPhotoUrl: string | null;
    exitPhotoName: string | null;
    notes: string | null;
    createdAt: Date;
    stockTransfer?: {
      id: string;
      transferNo: string;
      status: string;
      grandTotal: Prisma.Decimal;
      transferDate: Date;
      fromWarehouseId: string;
      toWarehouseId: string;
    } | null;
    supplyBill?: {
      id: string;
      billNo: string;
      customerName: string | null;
      grandTotal: Prisma.Decimal;
      amountPaid: Prisma.Decimal;
      balanceDue: Prisma.Decimal;
      billDate: Date;
      dueDate: Date | null;
      status: ManufactureSupplyBillStatus;
      paymentMode: ManufactureSalePaymentMode;
      gstInvoiceNo: string | null;
      payments?: Array<{ amount: Prisma.Decimal; status?: string | null }>;
      lines?: Array<{
        productName: string;
        quantity: Prisma.Decimal;
        uom: string | null;
        rate: Prisma.Decimal;
        lineTotal: Prisma.Decimal;
        freeQty: Prisma.Decimal;
        isFree: boolean;
      }>;
    } | null;
  }) {
    return {
      id: pass.id,
      passNo: pass.passNo,
      vehicleNo: pass.vehicleNo,
      driverName: pass.driverName,
      driverMobile: pass.driverMobile,
      itemsSummary: pass.itemsSummary,
      status: pass.status,
      exitAt: pass.exitAt?.toISOString() ?? null,
      exitScannedAt: pass.exitScannedAt?.toISOString() ?? null,
      exitPhotoUrl: pass.exitPhotoUrl,
      exitPhotoName: pass.exitPhotoName,
      notes: pass.notes,
      createdAt: pass.createdAt.toISOString(),
      supplyBill: pass.supplyBill ? this.formatGatePassSupplyBill(pass.supplyBill) : null,
      stockTransfer: pass.stockTransfer
        ? {
            id: pass.stockTransfer.id,
            transferNo: pass.stockTransfer.transferNo,
            status: pass.stockTransfer.status,
            grandTotal: Number(pass.stockTransfer.grandTotal),
            transferDate: pass.stockTransfer.transferDate.toISOString().slice(0, 10),
          }
        : null,
    };
  }

  private formatGatePassDetail(pass: NonNullable<Awaited<ReturnType<typeof this.findGatePassByToken>>>) {
    const formatted = this.formatGatePass(pass);
    return {
      ...formatted,
      alreadyApproved: pass.status === ManufactureGatePassStatus.EXIT_APPROVED,
      scanUrl: buildGateScanUrl(this.webBaseUrl(), pass.qrToken),
    };
  }

  private async enrichPartnerForTaxPrint(
    tenantId: string,
    partner: {
      customProfile: unknown;
      gstin: string | null;
      addresses?: Array<{ state?: string | null }>;
      [key: string]: unknown;
    } | null,
  ) {
    if (!partner) return null;
    const leId = parseLinkedLegalEntityId(partner.customProfile);
    if (!leId) return partner;
    const le = await this.prisma.legalEntity.findFirst({
      where: { id: leId, tenantId },
      select: { gstin: true, state: true },
    });
    if (!le) return partner;
    return {
      ...partner,
      gstin: partner.gstin ?? le.gstin,
      taxState: le.state,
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
    const branding = await resolveBillPrintBranding(this.prisma, tenantId, {
      warehouseId: bill.warehouseId,
      retailBranchId: bill.retailBranchId,
    });
    const layout = parsePrintLayout(format, orientation, branding.invoiceConfig.supplyBillLayout);
    let partner = null;
    if (bill.partnerId) {
      partner = await this.enrichPartnerForTaxPrint(
        tenantId,
        await this.prisma.businessPartner.findFirst({
          where: { id: bill.partnerId },
          include: { addresses: { where: { isDefault: true }, take: 1 } },
        }),
      );
    }
    const linesWithLot = await enrichBillLinesWithLot(this.prisma, tenantId, bill.lines);
    const html = renderSupplyBillHtml({
      layout,
      branding,
      bill: this.formatBill({ ...bill, lines: linesWithLot }),
      partner: partner as Record<string, unknown> | null,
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
    const branding = await resolveBillPrintBranding(this.prisma, tenantId, {
      warehouseId: bill.warehouseId,
      retailBranchId: bill.retailBranchId,
    });
    const layout = parsePrintLayout(format, orientation, branding.invoiceConfig.gstInvoiceLayout);
    let partner = null;
    if (bill.partnerId) {
      partner = await this.enrichPartnerForTaxPrint(
        tenantId,
        await this.prisma.businessPartner.findFirst({
          where: { id: bill.partnerId },
          include: { addresses: { where: { isDefault: true }, take: 1 } },
        }),
      );
    }
    const linesWithLot = await enrichBillLinesWithLot(this.prisma, tenantId, bill.lines);
    const html = renderGstInvoiceHtml({
      layout,
      branding,
      bill: this.formatBill({ ...bill, lines: linesWithLot }),
      partner: partner as Record<string, unknown> | null,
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
    const branding = await resolveBillPrintBranding(this.prisma, tenantId, {
      warehouseId: pass.supplyBill?.warehouseId ?? null,
      retailBranchId: pass.supplyBill?.retailBranchId ?? null,
    });
    const layout = parsePrintLayout(format, orientation, branding.invoiceConfig.gatePassLayout);
    const html = renderGatePassHtml({
      layout,
      branding,
      pass: pass as unknown as Record<string, unknown>,
      bill: pass.supplyBill ? this.formatBill(pass.supplyBill) : null,
      gateScanUrl: buildGateScanUrl(this.webBaseUrl(), pass.qrToken),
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
    if (!pass) {
      const bill = await this.prisma.manufactureSupplyBill.findFirst({
        where: { id: billId, tenantId },
        select: { retailBranchId: true, saleChannel: true },
      });
      if (
        bill &&
        (bill.retailBranchId || String(bill.saleChannel) === 'RETAIL_BRANCH')
      ) {
        throw new BadRequestException('Gate pass is not used for branch retail sales');
      }
      throw new NotFoundException('Gate pass not found for this bill');
    }
    return this.getGatePassPrint(tenantId, pass.id, format, orientation);
  }

  private async rejectSupersededPendingPayments(
    tenantId: string,
    supplyBillId: string,
    keepPaymentId?: string,
  ) {
    await this.prisma.manufactureSupplyBillPayment.updateMany({
      where: {
        tenantId,
        supplyBillId,
        status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
        ...(keepPaymentId ? { id: { not: keepPaymentId } } : {}),
      },
      data: {
        status: ManufacturePaymentApprovalStatus.REJECTED,
        rejectionReason: 'Superseded — bill already collected via UPI',
        approvedAt: new Date(),
      },
    });
  }

  private async postCashBookForPayment(
    tenantId: string,
    payment: {
      id: string;
      amount: Prisma.Decimal | number;
      paymentMode: string | null;
      receiptNo?: string | null;
      paidAt?: Date;
    },
    bill: {
      billNo: string;
      customerName?: string | null;
      legalEntityId?: string | null;
      businessUnitId?: string | null;
      retailBranchId?: string | null;
      billDate?: Date;
      createdBy?: string | null;
    },
    userId?: string,
  ) {
    if (!this.treasury) return;
    try {
      await this.treasury.postSaleReceipt(tenantId, payment, bill, userId);
    } catch (e) {
      // Cash book is supplementary — do not block payment flow
      this.logger.warn(
        `Cash book post failed for ${bill.billNo} (${payment.paymentMode}): ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }
  }

  private hasPermission(permissions?: string[], code?: string) {
    if (!code) return false;
    if (!permissions?.length) return false;
    if (permissions.includes('*')) return true;
    return permissions.includes(code);
  }

  /** Owner / accounts (manage) or explicit approve permission — posts receipt to ledger immediately. */
  private canApproveCollection(permissions?: string[]) {
    return (
      this.hasPermission(permissions, 'manufacture.sales.collect.approve') ||
      this.hasPermission(permissions, 'manufacture.manage')
    );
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

  private async touchSchemeProgress(tenantId: string, billId: string, userId?: string) {
    if (!this.finance) return;
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
      include: { lines: true },
    });
    if (!bill?.partnerId) return;
    await this.finance.recordSchemeProgressFromBill(
      tenantId,
      bill.partnerId,
      {
        id: bill.id,
        billNo: bill.billNo,
        billDate: bill.billDate,
        subtotal: bill.subtotal,
        grandTotal: bill.grandTotal,
        amountPaid: bill.amountPaid,
        balanceDue: bill.balanceDue,
        cashDiscountTaxable: bill.cashDiscountTaxable,
        invoiceSubtotal: bill.invoiceSubtotal,
        lines: bill.lines.map((l) => ({
          tenantProductVariantId: l.tenantProductVariantId,
          quantity: l.quantity,
          lineTotal: l.lineTotal,
          taxableAmount: l.taxableAmount,
          uom: l.uom,
        })),
      },
      userId,
    );
  }

  private async applyPaymentToBill(
    tx: Prisma.TransactionClient,
    tenantId: string,
    bill: {
      id: string;
      billNo: string;
      billDate: Date;
      partnerId: string | null;
      warehouseId?: string | null;
      legalEntityId?: string | null;
      businessUnitId?: string | null;
      subtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      grandTotal: Prisma.Decimal;
      amountPaid: Prisma.Decimal;
      balanceDue: Prisma.Decimal;
      gstInvoiceId: string | null;
      cashDiscountTotal: Prisma.Decimal;
      invoiceGrandTotal: Prisma.Decimal | null;
      lines?: Array<{
        id: string;
        taxableAmount: Prisma.Decimal;
        taxAmount: Prisma.Decimal;
        lineTotal: Prisma.Decimal;
        rate: Prisma.Decimal;
        quantity: Prisma.Decimal;
      }>;
    },
    payment: { amount: Prisma.Decimal; notes: string | null; paymentMode: string | null; transactionRef?: string | null },
    userId?: string,
  ) {
    const amount = Number(payment.amount);
    const amountPaid = Number(bill.amountPaid);
    const balanceDue = Number(bill.balanceDue);
    const paymentDate = new Date();
    let cashDiscountPreview: Awaited<ReturnType<ManufacturingFinanceService['previewCashDiscountForBill']>> | null =
      null;

    if (
      this.finance &&
      !bill.gstInvoiceId &&
      Number(bill.cashDiscountTotal) <= 0 &&
      bill.partnerId &&
      bill.lines?.length
    ) {
      cashDiscountPreview = await this.finance.previewCashDiscountForBill(tenantId, bill.id);
      if (cashDiscountPreview.eligible && cashDiscountPreview.netCollect != null) {
        const net = cashDiscountPreview.netCollect;
        const settlesWithDiscount =
          net < balanceDue - 0.01 && Math.abs(amount - net) <= 0.02;
        if (!settlesWithDiscount) cashDiscountPreview = null;
      } else {
        cashDiscountPreview = null;
      }
    }

    if (cashDiscountPreview?.eligible && cashDiscountPreview.discount && bill.partnerId) {
      await this.finance!.persistCashDiscountSettlement(
        tx,
        tenantId,
        {
          id: bill.id,
          billNo: bill.billNo,
          partnerId: bill.partnerId,
          lines: bill.lines!,
        },
        cashDiscountPreview.discount,
        cashDiscountPreview.slabName ?? '',
        paymentDate,
        userId,
      );
    }

    const effectiveGrand = cashDiscountPreview?.discount
      ? cashDiscountPreview.discount.invoiceGrandTotal
      : Number(bill.invoiceGrandTotal ?? bill.grandTotal);
    const newPaid = amountPaid + amount;
    const newBalance = Math.max(0, this.round2(effectiveGrand - newPaid));
    const newStatus =
      newBalance <= 0.01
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
      let legalEntityId = bill.legalEntityId ?? undefined;
      let businessUnitId = bill.businessUnitId ?? undefined;
      if (!legalEntityId && bill.warehouseId) {
        const whOrg = await resolveWarehouseOrgContext(tx, tenantId, bill.warehouseId);
        legalEntityId = whOrg?.legalEntityId ?? undefined;
        businessUnitId = whOrg?.businessUnitId ?? undefined;
      }
      await this.postLedger(tx, tenantId, bill.partnerId, {
        entryType: ManufactureLedgerEntryType.RECEIPT,
        refType: 'SUPPLY_BILL_PAYMENT',
        refId: bill.id,
        refNo: bill.billNo,
        debit: 0,
        credit: amount,
        notes: refNote,
        createdBy: userId,
        legalEntityId: legalEntityId ?? undefined,
        businessUnitId: businessUnitId ?? undefined,
      });
      const outstandingClear = cashDiscountPreview?.discount
        ? balanceDue
        : amount;
      await tx.businessPartner.update({
        where: { id: bill.partnerId },
        data: { currentOutstanding: { decrement: outstandingClear } },
      });
    }

    return newBalance;
  }

  private async validatePaymentAmount(
    tenantId: string,
    bill: { id: string; balanceDue: Prisma.Decimal },
    amount: number,
  ) {
    if (amount <= 0) throw new BadRequestException('Invalid amount');
    const balanceDue = Number(bill.balanceDue);
    if (amount > balanceDue + 0.02) {
      throw new BadRequestException('Amount exceeds balance due');
    }
    if (amount >= balanceDue - 0.02 || !this.finance) return;

    const preview = await this.finance.previewCashDiscountForBill(tenantId, bill.id);
    if (!preview.eligible || preview.netCollect == null) return;
    const net = preview.netCollect;
    if (amount < net - 0.02) return;
    if (amount >= net - 0.02 && amount <= balanceDue + 0.02) return;
    throw new BadRequestException(
      `Collect ${net.toFixed(2)} with early payment discount, or full ${balanceDue.toFixed(2)} without discount`,
    );
  }

  private async resolveNetCollectAmount(
    tenantId: string,
    bill: { id: string },
  ): Promise<number | null> {
    if (!this.finance) return null;
    const preview = await this.finance.previewCashDiscountForBill(tenantId, bill.id);
    if (!preview.eligible || preview.netCollect == null) return null;
    return preview.netCollect;
  }

  private async fetchCashDiscountPreview(
    tenantId: string,
    bill: { id: string; balanceDue: Prisma.Decimal; status: ManufactureSupplyBillStatus },
  ) {
    if (!this.finance || Number(bill.balanceDue) <= 0) return null;
    if (bill.status === ManufactureSupplyBillStatus.INVOICED) return null;
    try {
      return await this.finance.previewCashDiscountForBill(tenantId, bill.id);
    } catch {
      return null;
    }
  }

  private async nextReceiptNo(tenantId: string) {
    const y = new Date().getFullYear();
    const count = await this.prisma.manufactureSupplyBillPayment.count({
      where: { tenantId, receiptNo: { startsWith: `RCP-${y}-` } },
    });
    return `RCP-${y}-${String(count + 1).padStart(5, '0')}`;
  }

  private async attachFgBatchNoToBillLines<
    T extends { productionBatchId?: string | null; lotNo?: string | null },
  >(tenantId: string, lines: T[]): Promise<Array<T & { batchNo?: string | null }>> {
    const ids = [
      ...new Set(lines.map((l) => l.productionBatchId).filter((id): id is string => Boolean(id))),
    ];
    if (!ids.length) return lines;
    const batches = await this.prisma.manufactureProductionBatch.findMany({
      where: { tenantId, id: { in: ids } },
      select: { id: true, batchNo: true },
    });
    const byId = new Map(
      batches.map((b) => [
        b.id,
        b.batchNo?.trim()
          ? formatFgBatchNoDisplay(displayFgBatchNo(b.batchNo.trim()))
          : '',
      ]),
    );
    return lines.map((l) => ({
      ...l,
      batchNo: l.productionBatchId ? byId.get(l.productionBatchId) || null : null,
    }));
  }

  private async resolveBillBillerName(
    tenantId: string,
    createdBy: string | null | undefined,
  ): Promise<string | null> {
    if (!createdBy) return null;
    const emp = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId: createdBy, isActive: true },
      select: { fullName: true },
    });
    if (emp?.fullName?.trim()) return emp.fullName.trim();
    const user = await this.prisma.user.findFirst({
      where: { id: createdBy },
      select: { firstName: true, lastName: true },
    });
    if (!user) return null;
    const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
    return name || null;
  }

  private formatBill(
    bill: {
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
      cashDiscountPercent?: Prisma.Decimal | null;
      cashDiscountTaxable?: Prisma.Decimal;
      cashDiscountTax?: Prisma.Decimal;
      cashDiscountTotal?: Prisma.Decimal;
      invoiceSubtotal?: Prisma.Decimal | null;
      invoiceTaxAmount?: Prisma.Decimal | null;
      invoiceGrandTotal?: Prisma.Decimal | null;
      cashDiscountAppliedAt?: Date | null;
      notes: string | null;
      lines?: unknown[];
      gatePass?: {
        passNo: string;
        qrToken: string;
        status: string;
        exitAt?: Date | null;
        exitPhotoUrl?: string | null;
        vehicleNo?: string | null;
        driverName?: string | null;
        driverMobile?: string | null;
        notes?: string | null;
      } | null;
      payments?: Array<{ amount: Prisma.Decimal; status?: string; paidAt?: Date }>;
      gstTreatment?: string;
    },
    cashDiscountPreview?: Record<string, unknown> | null,
  ) {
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
    const cashDiscountTotal = Number(bill.cashDiscountTotal ?? 0);
    const mappedLines = (bill.lines as Array<Record<string, unknown>> | undefined)?.map((l) => ({
      ...l,
      quantity: Number(l.quantity),
      rate: Number(l.rate),
      lineTotal: Number(l.lineTotal),
      gstPercent: Number(l.gstPercent),
      freeQty: Number(l.freeQty ?? 0),
      lotNo: l.lotNo ?? null,
      batchNo: (l as { batchNo?: string | null }).batchNo ?? null,
      expiryDate: l.expiryDate
        ? new Date(String(l.expiryDate)).toISOString().slice(0, 10)
        : null,
    }));

    return {
      ...bill,
      lines: mappedLines ?? bill.lines,
      subtotal: Number(bill.subtotal),
      taxAmount: Number(bill.taxAmount),
      grandTotal,
      amountPaid,
      balanceDue: Number(bill.balanceDue),
      cashDiscountPercent: bill.cashDiscountPercent != null ? Number(bill.cashDiscountPercent) : null,
      cashDiscountTaxable: Number(bill.cashDiscountTaxable ?? 0),
      cashDiscountTax: Number(bill.cashDiscountTax ?? 0),
      cashDiscountTotal,
      invoiceSubtotal: bill.invoiceSubtotal != null ? Number(bill.invoiceSubtotal) : null,
      invoiceTaxAmount: bill.invoiceTaxAmount != null ? Number(bill.invoiceTaxAmount) : null,
      invoiceGrandTotal: bill.invoiceGrandTotal != null ? Number(bill.invoiceGrandTotal) : null,
      cashDiscountAppliedAt: bill.cashDiscountAppliedAt ?? null,
      cashDiscountPreview: cashDiscountPreview ?? undefined,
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
      gatePass: bill.gatePass
        ? {
            passNo: bill.gatePass.passNo,
            qrToken: bill.gatePass.qrToken,
            status: bill.gatePass.status,
            exitAt: bill.gatePass.exitAt?.toISOString() ?? null,
            exitPhotoUrl: bill.gatePass.exitPhotoUrl,
            vehicleNo: bill.gatePass.vehicleNo,
            driverName: bill.gatePass.driverName,
            driverMobile: bill.gatePass.driverMobile,
            notes: bill.gatePass.notes,
          }
        : null,
      ewayBillNo: (bill as { ewayBillNo?: string | null }).ewayBillNo ?? null,
      ewayBillRequired: grandTotal >= 50000,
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

  private resolveVariantUnitsPerCase(
    casePacks: Array<{ unitsPerCase: number; isDefault: boolean }> | undefined,
    lineUnitsPerCase?: number | null,
    profileUnitsPerCase?: number | null,
  ): number {
    if (lineUnitsPerCase && lineUnitsPerCase > 1) return lineUnitsPerCase;
    const fromPack =
      casePacks?.find((c) => c.isDefault)?.unitsPerCase ?? casePacks?.[0]?.unitsPerCase;
    if (fromPack && fromPack > 0) return fromPack;
    if (profileUnitsPerCase && Number(profileUnitsPerCase) > 0) return Number(profileUnitsPerCase);
    return 12;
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
    const variantIds = [...new Set(lines.map((l) => l.tenantProductVariantId))];
    const casePackRows = variantIds.length
      ? await this.prisma.manufactureVariantCasePack.findMany({
          where: { tenantId, tenantProductVariantId: { in: variantIds } },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        })
      : [];
    const casePacksByVariant = new Map<string, typeof casePackRows>();
    for (const row of casePackRows) {
      const list = casePacksByVariant.get(row.tenantProductVariantId) ?? [];
      list.push(row);
      casePacksByVariant.set(row.tenantProductVariantId, list);
    }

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
      const unitsPerCase = this.resolveVariantUnitsPerCase(
        casePacksByVariant.get(line.tenantProductVariantId),
        line.unitsPerCase,
        profile?.unitsPerCase,
      );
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
        productionBatchId: line.productionBatchId ?? null,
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
      legalEntityId?: string | null;
      businessUnitId?: string | null;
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
        legalEntityId: data.legalEntityId ?? null,
        businessUnitId: data.businessUnitId ?? null,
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
