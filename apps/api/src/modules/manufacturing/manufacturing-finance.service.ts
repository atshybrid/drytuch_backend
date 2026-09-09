import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufactureCreditNoteStatus,
  ManufactureFreeItemGrantType,
  ManufactureLedgerEntryType,
  ManufacturePaymentApprovalStatus,
  ManufactureSchemeType,
  ManufactureSupplyBillStatus,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  mergeFinanceConfig,
  parseFinanceConfig,
  parsePartnerFinance,
  partnerKindForScheme,
  type MfgFinanceConfig,
  type MfgPartnerFinance,
} from './manufacturing-finance-config.util';
import { rowsToCsv } from './manufacturing-sales-print.util';

export type DueReceivablesReportOpts = {
  dueFrom?: string;
  dueTo?: string;
  partnerId?: string;
  state?: string;
  district?: string;
  pincode?: string;
  routeCode?: string;
  bucket?: 'today' | 'tomorrow' | 'week' | 'overdue';
};

export type DueReceivablePaymentStatus =
  | 'UNPAID'
  | 'PARTIAL'
  | 'PARTIAL_PENDING'
  | 'PAID'
  | 'INVOICED';

export type SchemeBillLineInput = {
  tenantProductVariantId: string;
  quantity: number;
  productName?: string;
  uom?: string;
  rate?: number;
  billingUnit?: string;
  unitsPerCase?: number;
  freeQty?: number;
  schemeId?: string | null;
  freeItemSchemeId?: string | null;
  isFree?: boolean;
};

type BillForProgress = {
  id: string;
  billNo: string;
  billDate: Date;
  /** Taxable value (ex-GST) — used for VALUE_TARGET scheme progress */
  subtotal: Prisma.Decimal;
  grandTotal: Prisma.Decimal;
  lines: Array<{
    tenantProductVariantId: string;
    quantity: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
    taxableAmount?: Prisma.Decimal;
    uom?: string | null;
  }>;
};

type CreditNoteApplicationInput = {
  creditNoteId: string;
  amount: number;
};

@Injectable()
export class ManufacturingFinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getFinanceSettings(tenantId: string) {
    const settings = await this.requireSettings(tenantId);
    const financeConfig = parseFinanceConfig(settings.financeConfig);
    const interestSlabs = await this.prisma.manufactureInterestSlab.findMany({
      where: { tenantId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return {
      financeConfig,
      interestSlabs: interestSlabs.map((s) => this.formatInterestSlab(s)),
    };
  }

  async updateFinanceSettings(tenantId: string, dto: Partial<MfgFinanceConfig>) {
    const settings = await this.requireSettings(tenantId);
    const financeConfig = mergeFinanceConfig(settings.financeConfig, dto);
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { financeConfig: financeConfig as Prisma.InputJsonValue },
    });
    return this.getFinanceSettings(tenantId);
  }

  async listInterestSlabs(tenantId: string, activeOnly = true) {
    const slabs = await this.prisma.manufactureInterestSlab.findMany({
      where: { tenantId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { slabs: slabs.map((s) => this.formatInterestSlab(s)) };
  }

  async createInterestSlab(
    tenantId: string,
    dto: {
      name: string;
      annualRate?: number;
      graceDaysAfterDue?: number;
      isDefault?: boolean;
      isActive?: boolean;
    },
  ) {
    if (dto.isDefault) {
      await this.prisma.manufactureInterestSlab.updateMany({
        where: { tenantId, isDefault: true },
        data: { isDefault: false },
      });
    }
    const slab = await this.prisma.manufactureInterestSlab.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        annualRate: dto.annualRate ?? 18,
        graceDaysAfterDue: dto.graceDaysAfterDue ?? 0,
        isDefault: dto.isDefault === true,
        isActive: dto.isActive !== false,
      },
    });
    return { slab: this.formatInterestSlab(slab) };
  }

  async updateInterestSlab(
    tenantId: string,
    id: string,
    dto: Partial<{
      name: string;
      annualRate: number;
      graceDaysAfterDue: number;
      isDefault: boolean;
      isActive: boolean;
    }>,
  ) {
    const existing = await this.prisma.manufactureInterestSlab.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Interest slab not found');

    if (dto.isDefault) {
      await this.prisma.manufactureInterestSlab.updateMany({
        where: { tenantId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const slab = await this.prisma.manufactureInterestSlab.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        annualRate: dto.annualRate,
        graceDaysAfterDue: dto.graceDaysAfterDue,
        isDefault: dto.isDefault,
        isActive: dto.isActive,
      },
    });
    return { slab: this.formatInterestSlab(slab) };
  }

  async getPartnerSalesSummary(tenantId: string, partnerId: string) {
    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: partnerId, tenantId, deletedAt: null },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const settings = await this.requireSettings(tenantId);
    const financeConfig = parseFinanceConfig(settings.financeConfig);
    const partnerFinance = parsePartnerFinance(partner.customProfile);
    const annualRate = await this.resolveAnnualRate(tenantId, partnerFinance, financeConfig);

    const today = this.startOfDay(new Date());
    const openBills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        partnerId,
        balanceDue: { gt: 0 },
        status: {
          in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID],
        },
      },
    });

    const overdueBills = openBills.filter(
      (b) => b.dueDate && this.startOfDay(b.dueDate) < today,
    );
    const overdueAmount = overdueBills.reduce((s, b) => s + Number(b.balanceDue), 0);
    const outstanding = Number(partner.currentOutstanding);
    const creditLimit = Number(partner.creditLimit);

    let openCreditNoteBalance = 0;
    try {
      const creditNotes = await this.prisma.manufactureCreditNote.findMany({
        where: {
          tenantId,
          partnerId,
          status: {
            in: [
              ManufactureCreditNoteStatus.OPEN,
              ManufactureCreditNoteStatus.PARTIALLY_USED,
            ],
          },
        },
      });
      openCreditNoteBalance = creditNotes.reduce(
        (s, cn) => s + Number(cn.balanceRemaining),
        0,
      );
    } catch {
      openCreditNoteBalance = 0;
    }

    const interestDueEstimate = financeConfig.enableOverdueInterest
      ? overdueBills.reduce(
          (s, bill) =>
            s +
            this.estimateDailyInterest(
              Number(bill.balanceDue),
              annualRate,
              bill.dueDate,
              partnerFinance,
              financeConfig,
              today,
            ),
          0,
        )
      : 0;

    return {
      partnerId,
      outstanding,
      overdueAmount,
      openBillsCount: openBills.length,
      overdueBillsCount: overdueBills.length,
      availableCredit: Math.max(0, creditLimit - outstanding),
      creditLimit,
      openCreditNoteBalance: this.round2(openCreditNoteBalance),
      availableSchemeReward: this.round2(openCreditNoteBalance),
      interestDueEstimate: this.round2(interestDueEstimate),
      partnerFinance,
      annualRate,
    };
  }

  async calculateAndPostInterest(
    tenantId: string,
    partnerId?: string,
    asOfDate?: string,
    userId?: string,
  ) {
    const settings = await this.requireSettings(tenantId);
    const financeConfig = parseFinanceConfig(settings.financeConfig);
    if (!financeConfig.enableOverdueInterest) {
      return { posted: [], skipped: 0, message: 'Overdue interest is disabled' };
    }

    const asOf = asOfDate ? this.startOfDay(new Date(asOfDate)) : this.startOfDay(new Date());
    const billWhere: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      partnerId,
      balanceDue: { gt: 0 },
      dueDate: { not: null },
      status: {
        in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID],
      },
    };

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: billWhere,
      orderBy: [{ dueDate: 'asc' }, { billDate: 'asc' }],
    });

    const partnerCache = new Map<string, MfgPartnerFinance>();
    const rateCache = new Map<string, number>();
    const posted: Array<{
      billId: string;
      billNo: string;
      partnerId: string | null;
      amount: number;
      daysCharged: number;
    }> = [];
    let skipped = 0;

    for (const bill of bills) {
      if (!bill.partnerId || !bill.dueDate) {
        skipped += 1;
        continue;
      }

      let partnerFinance = partnerCache.get(bill.partnerId);
      if (!partnerFinance) {
        const partner = await this.prisma.businessPartner.findFirst({
          where: { id: bill.partnerId, tenantId, deletedAt: null },
          select: { customProfile: true },
        });
        partnerFinance = parsePartnerFinance(partner?.customProfile);
        partnerCache.set(bill.partnerId, partnerFinance);
      }
      if (!partnerFinance.interestEnabled) {
        skipped += 1;
        continue;
      }

      let annualRate = rateCache.get(bill.partnerId);
      if (annualRate == null) {
        annualRate = await this.resolveAnnualRate(tenantId, partnerFinance, financeConfig);
        rateCache.set(bill.partnerId, annualRate);
      }

      const graceDays = await this.resolveGraceDays(tenantId, partnerFinance, financeConfig);
      const interestStart = this.addDays(this.startOfDay(bill.dueDate), graceDays + 1);
      if (asOf < interestStart) {
        skipped += 1;
        continue;
      }

      const lastCharge = await this.prisma.manufacturePartnerLedgerEntry.findFirst({
        where: {
          tenantId,
          partnerId: bill.partnerId,
          entryType: ManufactureLedgerEntryType.INTEREST_CHARGE,
          refType: 'SUPPLY_BILL',
          refId: bill.id,
        },
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      });

      const chargeFrom = lastCharge
        ? this.addDays(this.startOfDay(lastCharge.entryDate), 1)
        : interestStart;
      if (chargeFrom > asOf) {
        skipped += 1;
        continue;
      }

      const daysCharged =
        Math.floor((asOf.getTime() - chargeFrom.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      const dailyRate = annualRate / 100 / 365;
      const amount = this.round2(Number(bill.balanceDue) * dailyRate * daysCharged);
      if (amount < financeConfig.minInterestAmount) {
        skipped += 1;
        continue;
      }

      await this.prisma.$transaction(async (tx) => {
        await this.postLedger(tx, tenantId, bill.partnerId!, {
          entryType: ManufactureLedgerEntryType.INTEREST_CHARGE,
          refType: 'SUPPLY_BILL',
          refId: bill.id,
          refNo: bill.billNo,
          debit: amount,
          credit: 0,
          notes: `Overdue interest @ ${annualRate}% p.a. for ${daysCharged} day(s)`,
          entryDate: asOf,
          createdBy: userId,
        });
        await tx.businessPartner.update({
          where: { id: bill.partnerId! },
          data: { currentOutstanding: { increment: amount } },
        });
      });

      posted.push({
        billId: bill.id,
        billNo: bill.billNo,
        partnerId: bill.partnerId,
        amount,
        daysCharged,
      });
    }

    return { posted, skipped, totalPosted: posted.reduce((s, p) => s + p.amount, 0) };
  }

  async dueReceivablesReport(tenantId: string, opts: DueReceivablesReportOpts = {}) {
    const today = this.startOfDay(new Date());

    const billWhere: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      balanceDue: { gt: 0 },
      status: {
        in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID],
      },
    };
    if (opts.partnerId) billWhere.partnerId = opts.partnerId;
    if (opts.dueFrom || opts.dueTo) {
      billWhere.dueDate = {};
      if (opts.dueFrom) billWhere.dueDate.gte = new Date(opts.dueFrom);
      if (opts.dueTo) billWhere.dueDate.lte = new Date(opts.dueTo);
    }

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: billWhere,
      include: { payments: true },
      orderBy: [{ dueDate: 'asc' }, { billDate: 'asc' }],
    });

    const partnerIds = [
      ...new Set(bills.map((b) => b.partnerId).filter((id): id is string => Boolean(id))),
    ];
    const partners = partnerIds.length
      ? await this.prisma.businessPartner.findMany({
          where: { tenantId, id: { in: partnerIds }, deletedAt: null },
          include: {
            addresses: { where: { isDefault: true }, take: 1 },
            territories: {
              include: { route: true, state: true, district: true },
            },
          },
        })
      : [];
    const partnerMap = new Map(partners.map((p) => [p.id, p]));

    let rows = bills.map((bill) => {
      const partner = bill.partnerId ? partnerMap.get(bill.partnerId) : null;
      const addr = partner?.addresses?.[0];
      const territory = partner?.territories?.[0];
      const dueDate = bill.dueDate;
      const daysUntilDue =
        dueDate != null
          ? Math.round((this.startOfDay(dueDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
          : null;
      const isOverdue = daysUntilDue !== null && daysUntilDue < 0;
      const pendingPaymentAmount = bill.payments
        .filter((p) => p.status === ManufacturePaymentApprovalStatus.PENDING_APPROVAL)
        .reduce((s, p) => s + Number(p.amount), 0);
      const grandTotal = Number(bill.grandTotal);
      const amountPaid = Number(bill.amountPaid);
      const balanceDue = Number(bill.balanceDue);

      return {
        billId: bill.id,
        billNo: bill.billNo,
        billDate: bill.billDate.toISOString().slice(0, 10),
        dueDate: dueDate?.toISOString().slice(0, 10) ?? null,
        daysUntilDue,
        daysLeft: daysUntilDue,
        isOverdue,
        agingBucket: this.agingBucket(daysUntilDue, isOverdue),
        customerName: bill.customerName ?? partner?.displayName ?? 'Walk-in',
        partnerId: bill.partnerId,
        partnerCode: partner?.code ?? null,
        state: addr?.state ?? territory?.state?.name ?? null,
        district: addr?.district ?? territory?.district?.name ?? null,
        pincode: addr?.pincode ?? null,
        routeCode: territory?.route?.code ?? null,
        routeName: territory?.route?.name ?? null,
        grandTotal,
        amountPaid,
        balanceDue,
        pendingPaymentAmount: this.round2(pendingPaymentAmount),
        pendingPercent:
          grandTotal > 0 ? Math.min(100, Math.round((pendingPaymentAmount / grandTotal) * 100)) : 0,
        paymentStatus: this.derivePaymentStatus(bill.status, balanceDue, amountPaid, pendingPaymentAmount),
        status: bill.status,
        paymentMode: bill.paymentMode,
      };
    });

    const norm = (v?: string | null) => v?.trim().toLowerCase();
    if (opts.state) rows = rows.filter((r) => norm(r.state) === norm(opts.state));
    if (opts.district) rows = rows.filter((r) => norm(r.district) === norm(opts.district));
    if (opts.pincode) rows = rows.filter((r) => (r.pincode ?? '').startsWith(opts.pincode!.trim()));
    if (opts.routeCode) rows = rows.filter((r) => norm(r.routeCode) === norm(opts.routeCode));
    if (opts.bucket) rows = rows.filter((r) => r.agingBucket === opts.bucket);

    const byDueDayMap = new Map<string, { date: string; bills: number; amount: number }>();
    for (const row of rows) {
      const key = row.dueDate ?? 'no-due-date';
      const bucket = byDueDayMap.get(key) ?? { date: key, bills: 0, amount: 0 };
      bucket.bills += 1;
      bucket.amount += row.balanceDue;
      byDueDayMap.set(key, bucket);
    }
    const byDueDay = [...byDueDayMap.values()].sort((a, b) => a.date.localeCompare(b.date));

    const filterOptions = {
      states: [...new Set(rows.map((r) => r.state).filter(Boolean))].sort() as string[],
      districts: [...new Set(rows.map((r) => r.district).filter(Boolean))].sort() as string[],
      pincodes: [...new Set(rows.map((r) => r.pincode).filter(Boolean))].sort() as string[],
      routes: [
        ...new Map(
          rows
            .filter((r) => r.routeCode)
            .map((r) => [r.routeCode!, { code: r.routeCode!, name: r.routeName }]),
        ).values(),
      ].sort((a, b) => a.code.localeCompare(b.code)),
      partners: [
        ...new Map(
          rows
            .filter((r) => r.partnerId)
            .map((r) => [r.partnerId!, { id: r.partnerId!, name: r.customerName, code: r.partnerCode }]),
        ).values(),
      ].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
    };

    const dueToday = rows.filter((r) => r.agingBucket === 'today');
    const dueTomorrow = rows.filter((r) => r.agingBucket === 'tomorrow');
    const overdue = rows.filter((r) => r.agingBucket === 'overdue');
    const next7Days = rows.filter((r) => r.agingBucket === 'week' || r.agingBucket === 'today' || r.agingBucket === 'tomorrow');

    return {
      filters: opts,
      summary: {
        totalBills: rows.length,
        totalDue: rows.reduce((s, r) => s + r.balanceDue, 0),
        dueToday: { bills: dueToday.length, amount: dueToday.reduce((s, r) => s + r.balanceDue, 0) },
        dueTomorrow: {
          bills: dueTomorrow.length,
          amount: dueTomorrow.reduce((s, r) => s + r.balanceDue, 0),
        },
        overdue: { bills: overdue.length, amount: overdue.reduce((s, r) => s + r.balanceDue, 0) },
        next7Days: {
          bills: next7Days.length,
          amount: next7Days.reduce((s, r) => s + r.balanceDue, 0),
        },
      },
      byDueDay,
      rows,
      filterOptions,
    };
  }

  async exportDueReceivablesCsv(tenantId: string, opts: DueReceivablesReportOpts = {}) {
    const report = await this.dueReceivablesReport(tenantId, opts);
    const headers = [
      'Bill No',
      'Bill Date',
      'Due Date',
      'Days Left',
      'Aging Bucket',
      'Customer',
      'Partner Code',
      'State',
      'District',
      'Pincode',
      'Route',
      'Total',
      'Paid',
      'Pending Approval',
      'Balance Due',
      'Payment Status',
      'Status',
      'Payment Mode',
    ];
    const rows = report.rows.map((r) => [
      r.billNo,
      r.billDate,
      r.dueDate ?? '',
      r.daysUntilDue != null ? String(r.daysUntilDue) : '',
      r.agingBucket,
      r.customerName,
      r.partnerCode ?? '',
      r.state ?? '',
      r.district ?? '',
      r.pincode ?? '',
      r.routeCode ? `${r.routeCode}${r.routeName ? ` (${r.routeName})` : ''}` : '',
      String(r.grandTotal),
      String(r.amountPaid),
      String(r.pendingPaymentAmount),
      String(r.balanceDue),
      r.paymentStatus,
      r.status,
      r.paymentMode,
    ]);
    const suffix = opts.bucket ?? opts.dueFrom ?? opts.dueTo ?? 'all';
    return { csv: rowsToCsv(headers, rows), filename: `due-receivables-${suffix}.csv` };
  }

  async listSchemes(tenantId: string, activeOnly = true) {
    const schemes = await this.prisma.manufactureSalesScheme.findMany({
      where: {
        tenantId,
        schemeType: { in: [ManufactureSchemeType.VALUE_TARGET, ManufactureSchemeType.QTY_TARGET] },
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    return { schemes: schemes.map((s) => this.formatScheme(s)) };
  }

  async listFreeItemSchemes(tenantId: string, activeOnly = true) {
    const schemes = await this.prisma.manufactureFreeItemScheme.findMany({
      where: { tenantId, ...(activeOnly ? { isActive: true } : {}) },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    return { schemes: schemes.map((s) => this.formatFreeItemScheme(s)) };
  }

  async createFreeItemScheme(
    tenantId: string,
    dto: {
      name: string;
      buyTenantProductId?: string;
      buyVariantId?: string;
      freeGrantType?: ManufactureFreeItemGrantType;
      freeTenantProductId?: string;
      freeVariantId?: string;
      buyQty: number;
      freeQty: number;
      partnerKinds?: string[];
      validFrom?: string;
      validTo?: string;
      isActive?: boolean;
      notes?: string;
    },
  ) {
    this.validateFreeItemSchemeDto(dto);
    const scheme = await this.prisma.manufactureFreeItemScheme.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        buyTenantProductId: dto.buyTenantProductId,
        buyVariantId: dto.buyVariantId,
        freeGrantType: dto.freeGrantType ?? ManufactureFreeItemGrantType.SAME_AS_BOUGHT,
        freeTenantProductId: dto.freeTenantProductId,
        freeVariantId: dto.freeVariantId,
        buyQty: dto.buyQty,
        freeQty: dto.freeQty,
        partnerKinds: dto.partnerKinds ?? [],
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
        isActive: dto.isActive !== false,
        notes: dto.notes?.trim(),
      },
    });
    return { scheme: this.formatFreeItemScheme(scheme) };
  }

  async updateFreeItemScheme(
    tenantId: string,
    id: string,
    dto: Partial<{
      name: string;
      buyTenantProductId: string;
      buyVariantId: string;
      freeGrantType: ManufactureFreeItemGrantType;
      freeTenantProductId: string;
      freeVariantId: string;
      buyQty: number;
      freeQty: number;
      partnerKinds: string[];
      validFrom: string;
      validTo: string;
      isActive: boolean;
      notes: string;
    }>,
  ) {
    const existing = await this.prisma.manufactureFreeItemScheme.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Free item scheme not found');

    this.validateFreeItemSchemeDto({
      buyTenantProductId: dto.buyTenantProductId ?? existing.buyTenantProductId ?? undefined,
      buyVariantId: dto.buyVariantId ?? existing.buyVariantId ?? undefined,
      freeGrantType: dto.freeGrantType ?? existing.freeGrantType,
      freeTenantProductId: dto.freeTenantProductId ?? existing.freeTenantProductId ?? undefined,
      freeVariantId: dto.freeVariantId ?? existing.freeVariantId ?? undefined,
      buyQty: dto.buyQty ?? Number(existing.buyQty),
      freeQty: dto.freeQty ?? Number(existing.freeQty),
      name: dto.name ?? existing.name,
    });

    const scheme = await this.prisma.manufactureFreeItemScheme.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        buyTenantProductId: dto.buyTenantProductId,
        buyVariantId: dto.buyVariantId,
        freeGrantType: dto.freeGrantType,
        freeTenantProductId: dto.freeTenantProductId,
        freeVariantId: dto.freeVariantId,
        buyQty: dto.buyQty,
        freeQty: dto.freeQty,
        partnerKinds: dto.partnerKinds,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
        isActive: dto.isActive,
        notes: dto.notes?.trim(),
      },
    });
    return { scheme: this.formatFreeItemScheme(scheme) };
  }

  async createScheme(
    tenantId: string,
    dto: {
      name: string;
      schemeType: ManufactureSchemeType;
      partnerKinds?: string[];
      windowDays?: number;
      targetValue?: number;
      targetQtyKg?: number;
      buyQty?: number;
      freeQty?: number;
      rewardAmount?: number;
      variantId?: string;
      freeVariantId?: string;
      validFrom?: string;
      validTo?: string;
      isActive?: boolean;
      notes?: string;
    },
  ) {
    if (dto.schemeType === ManufactureSchemeType.BUY_X_GET_Y) {
      throw new BadRequestException(
        'Use Free qty schemes for buy-X-get-Y-free. Commercial reward schemes are VALUE_TARGET / QTY_TARGET only.',
      );
    }
    const scheme = await this.prisma.manufactureSalesScheme.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        schemeType: dto.schemeType,
        partnerKinds: dto.partnerKinds ?? [],
        windowDays: dto.windowDays ?? 30,
        targetValue: dto.targetValue,
        targetQtyKg: dto.targetQtyKg,
        buyQty: dto.buyQty,
        freeQty: dto.freeQty,
        rewardAmount: dto.rewardAmount,
        variantId: dto.variantId,
        freeVariantId: dto.freeVariantId,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
        isActive: dto.isActive !== false,
        notes: dto.notes?.trim(),
      },
    });
    return { scheme: this.formatScheme(scheme) };
  }

  async updateScheme(
    tenantId: string,
    id: string,
    dto: Partial<{
      name: string;
      partnerKinds: string[];
      windowDays: number;
      targetValue: number;
      targetQtyKg: number;
      buyQty: number;
      freeQty: number;
      rewardAmount: number;
      variantId: string;
      freeVariantId: string;
      validFrom: string;
      validTo: string;
      isActive: boolean;
      notes: string;
    }>,
  ) {
    const existing = await this.prisma.manufactureSalesScheme.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Scheme not found');

    const scheme = await this.prisma.manufactureSalesScheme.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        partnerKinds: dto.partnerKinds,
        windowDays: dto.windowDays,
        targetValue: dto.targetValue,
        targetQtyKg: dto.targetQtyKg,
        buyQty: dto.buyQty,
        freeQty: dto.freeQty,
        rewardAmount: dto.rewardAmount,
        variantId: dto.variantId,
        freeVariantId: dto.freeVariantId,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
        isActive: dto.isActive,
        notes: dto.notes?.trim(),
      },
    });
    return { scheme: this.formatScheme(scheme) };
  }

  /** @deprecated use applyFreeItemSchemes */
  async applyBuyXGetYSchemes(
    tenantId: string,
    lines: SchemeBillLineInput[],
    partnerId?: string,
  ): Promise<SchemeBillLineInput[]> {
    return this.applyFreeItemSchemes(tenantId, lines, partnerId);
  }

  async applyFreeItemSchemes(
    tenantId: string,
    lines: SchemeBillLineInput[],
    partnerId?: string,
  ): Promise<SchemeBillLineInput[]> {
    if (!lines.length) return lines;

    const partnerFinance = partnerId
      ? parsePartnerFinance(
          (
            await this.prisma.businessPartner.findFirst({
              where: { id: partnerId, tenantId, deletedAt: null },
              select: { customProfile: true },
            })
          )?.customProfile,
        )
      : null;
    const partnerKind = partnerKindForScheme(partnerFinance?.dealerKind ?? null);
    const today = this.startOfDay(new Date());

    const schemes = await this.prisma.manufactureFreeItemScheme.findMany({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: 'asc' },
    });

    const activeSchemes = schemes.filter((scheme) => {
      if (scheme.validFrom && this.startOfDay(scheme.validFrom) > today) return false;
      if (scheme.validTo && this.startOfDay(scheme.validTo) < today) return false;
      if (!scheme.partnerKinds.length) return true;
      if (!partnerKind) return false;
      return scheme.partnerKinds.includes(partnerKind);
    });
    if (!activeSchemes.length) return lines;

    const paidLines = lines.filter((line) => line.isFree !== true);
    const existingFreeLines = lines.filter((line) => line.isFree === true);
    const variantIds = [...new Set(paidLines.map((l) => l.tenantProductVariantId))];
    const variants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, id: { in: variantIds }, deletedAt: null },
      select: { id: true, tenantProductId: true, variantName: true, sku: true },
    });
    const variantToProduct = new Map(variants.map((v) => [v.id, v.tenantProductId]));

    const freeProductIds = activeSchemes
      .filter((s) => s.freeGrantType === ManufactureFreeItemGrantType.OTHER_PRODUCT)
      .map((s) => s.freeTenantProductId)
      .filter(Boolean) as string[];
    const defaultVariantByProduct = await this.defaultVariantsForProducts(tenantId, freeProductIds);

    const output: SchemeBillLineInput[] = [];
    const addedFreeKeys = new Set<string>();

    for (const line of paidLines) {
      output.push({ ...line, freeQty: 0, freeItemSchemeId: line.freeItemSchemeId ?? null });

      const productId = variantToProduct.get(line.tenantProductVariantId);
      const scheme = activeSchemes.find((s) =>
        this.lineMatchesFreeItemScheme(line.tenantProductVariantId, productId, s),
      );
      if (!scheme) continue;

      const buyQty = Number(scheme.buyQty);
      const freePerSet = Number(scheme.freeQty);
      const sets = Math.floor(line.quantity / buyQty);
      const freeQty = sets * freePerSet;
      if (freeQty <= 0) continue;

      const freeVariantId = this.resolveFreeVariantId(
        scheme,
        line.tenantProductVariantId,
        defaultVariantByProduct,
      );
      if (!freeVariantId) continue;

      const dedupeKey = `${scheme.id}:${freeVariantId}`;
      if (addedFreeKeys.has(dedupeKey)) continue;
      addedFreeKeys.add(dedupeKey);

      const alreadyAdded = existingFreeLines.some(
        (fl) =>
          fl.tenantProductVariantId === freeVariantId &&
          fl.freeItemSchemeId === scheme.id &&
          fl.isFree === true,
      );
      if (alreadyAdded) continue;

      output.push({
        tenantProductVariantId: freeVariantId,
        quantity: freeQty,
        uom: line.uom,
        billingUnit: line.billingUnit,
        unitsPerCase: line.unitsPerCase,
        rate: 0,
        isFree: true,
        freeItemSchemeId: scheme.id,
        productName: line.productName ? `${line.productName} (free qty scheme)` : undefined,
      });
    }

    return [...output, ...existingFreeLines];
  }

  private lineMatchesFreeItemScheme(
    variantId: string,
    productId: string | undefined,
    scheme: {
      buyTenantProductId: string | null;
      buyVariantId: string | null;
      buyQty: Prisma.Decimal;
      freeQty: Prisma.Decimal;
    },
  ) {
    if (Number(scheme.buyQty) <= 0 || Number(scheme.freeQty) <= 0) return false;
    if (scheme.buyVariantId) return scheme.buyVariantId === variantId;
    if (scheme.buyTenantProductId) return productId === scheme.buyTenantProductId;
    return false;
  }

  private resolveFreeVariantId(
    scheme: {
      freeGrantType: ManufactureFreeItemGrantType;
      freeTenantProductId: string | null;
      freeVariantId: string | null;
    },
    purchasedVariantId: string,
    defaultVariantByProduct: Map<string, string>,
  ) {
    if (scheme.freeGrantType === ManufactureFreeItemGrantType.SAME_AS_BOUGHT) {
      return purchasedVariantId;
    }
    if (scheme.freeGrantType === ManufactureFreeItemGrantType.SPECIFIC_VARIANT) {
      return scheme.freeVariantId;
    }
    if (scheme.freeGrantType === ManufactureFreeItemGrantType.OTHER_PRODUCT && scheme.freeTenantProductId) {
      if (scheme.freeVariantId) return scheme.freeVariantId;
      return defaultVariantByProduct.get(scheme.freeTenantProductId) ?? null;
    }
    return purchasedVariantId;
  }

  private async defaultVariantsForProducts(tenantId: string, productIds: string[]) {
    const map = new Map<string, string>();
    if (!productIds.length) return map;
    const variants = await this.prisma.tenantProductVariant.findMany({
      where: { tenantId, tenantProductId: { in: productIds }, deletedAt: null, isActive: true },
      orderBy: [{ tenantProductId: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, tenantProductId: true },
    });
    for (const v of variants) {
      if (!map.has(v.tenantProductId)) map.set(v.tenantProductId, v.id);
    }
    return map;
  }

  private validateFreeItemSchemeDto(dto: {
    name?: string;
    buyTenantProductId?: string;
    buyVariantId?: string;
    freeGrantType?: ManufactureFreeItemGrantType;
    freeTenantProductId?: string;
    freeVariantId?: string;
    buyQty: number;
    freeQty: number;
  }) {
    if (!dto.buyTenantProductId && !dto.buyVariantId) {
      throw new BadRequestException('Select a buy product or buy SKU');
    }
    if (dto.buyQty < 1) throw new BadRequestException('Buy quantity must be at least 1');
    if (dto.freeQty < 1) throw new BadRequestException('Free quantity must be at least 1');
    if (dto.freeGrantType === ManufactureFreeItemGrantType.OTHER_PRODUCT && !dto.freeTenantProductId) {
      throw new BadRequestException('Select a free product');
    }
    if (dto.freeGrantType === ManufactureFreeItemGrantType.SPECIFIC_VARIANT && !dto.freeVariantId) {
      throw new BadRequestException('Select a free SKU');
    }
  }

  private formatFreeItemScheme(scheme: {
    id: string;
    name: string;
    buyTenantProductId: string | null;
    buyVariantId: string | null;
    freeGrantType: ManufactureFreeItemGrantType;
    freeTenantProductId: string | null;
    freeVariantId: string | null;
    buyQty: Prisma.Decimal;
    freeQty: Prisma.Decimal;
    partnerKinds: string[];
    validFrom: Date | null;
    validTo: Date | null;
    isActive: boolean;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      ...scheme,
      buyQty: Number(scheme.buyQty),
      freeQty: Number(scheme.freeQty),
      validFrom: scheme.validFrom?.toISOString().slice(0, 10) ?? null,
      validTo: scheme.validTo?.toISOString().slice(0, 10) ?? null,
    };
  }

  async recordSchemeProgressFromBill(
    tenantId: string,
    partnerId: string,
    bill: BillForProgress,
    userId?: string,
  ) {
    if (!partnerId) return { updated: [], creditNotes: [] };

    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: partnerId, tenantId, deletedAt: null },
      select: { customProfile: true },
    });
    const partnerFinance = parsePartnerFinance(partner?.customProfile);
    const partnerKind = partnerKindForScheme(partnerFinance.dealerKind);
    const today = this.startOfDay(new Date());

    const schemes = await this.prisma.manufactureSalesScheme.findMany({
      where: {
        tenantId,
        isActive: true,
        schemeType: { in: [ManufactureSchemeType.VALUE_TARGET, ManufactureSchemeType.QTY_TARGET] },
      },
    });

    const activeSchemes = schemes.filter((scheme) => {
      if (scheme.validFrom && this.startOfDay(scheme.validFrom) > today) return false;
      if (scheme.validTo && this.startOfDay(scheme.validTo) < today) return false;
      if (scheme.partnerKinds.length && (!partnerKind || !scheme.partnerKinds.includes(partnerKind))) {
        return false;
      }
      return true;
    });

    const updated: string[] = [];
    const creditNotes: string[] = [];

    for (const scheme of activeSchemes) {
      const periodStart = this.schemePeriodStart(bill.billDate, scheme.windowDays);
      const periodEnd = this.addDays(periodStart, scheme.windowDays - 1);

      // VALUE_TARGET counts taxable sales only — GST and scheme reward stay independent
      const billTaxableValue = Number(bill.subtotal);
      const billQtyKg = bill.lines.reduce((s, line) => {
        if (scheme.variantId && line.tenantProductVariantId !== scheme.variantId) return s;
        return s + this.lineQtyKg(line);
      }, 0);

      const existingProgress = await this.prisma.manufactureSchemeProgress.findUnique({
        where: {
          tenantId_schemeId_partnerId_periodStart: {
            tenantId,
            schemeId: scheme.id,
            partnerId,
            periodStart,
          },
        },
      });
      const prevSourceIds = this.parseSourceBillIds(existingProgress?.sourceBillIds);
      const nextSourceIds = prevSourceIds.includes(bill.id)
        ? prevSourceIds
        : [...prevSourceIds, bill.id];

      const progress = await this.prisma.manufactureSchemeProgress.upsert({
        where: {
          tenantId_schemeId_partnerId_periodStart: {
            tenantId,
            schemeId: scheme.id,
            partnerId,
            periodStart,
          },
        },
        create: {
          tenantId,
          schemeId: scheme.id,
          partnerId,
          periodStart,
          periodEnd,
          achievedValue:
            scheme.schemeType === ManufactureSchemeType.VALUE_TARGET ? billTaxableValue : 0,
          achievedQtyKg: scheme.schemeType === ManufactureSchemeType.QTY_TARGET ? billQtyKg : 0,
          sourceBillIds: nextSourceIds,
        },
        update: {
          achievedValue:
            scheme.schemeType === ManufactureSchemeType.VALUE_TARGET
              ? { increment: billTaxableValue }
              : undefined,
          achievedQtyKg:
            scheme.schemeType === ManufactureSchemeType.QTY_TARGET
              ? { increment: billQtyKg }
              : undefined,
          sourceBillIds: nextSourceIds,
        },
      });
      updated.push(progress.id);

      if (progress.status === 'COMPLETED' || progress.creditNoteId) continue;

      const targetMet =
        scheme.schemeType === ManufactureSchemeType.VALUE_TARGET
          ? Number(scheme.targetValue) > 0 &&
            Number(progress.achievedValue) >= Number(scheme.targetValue)
          : Number(scheme.targetQtyKg) > 0 &&
            Number(progress.achievedQtyKg) >= Number(scheme.targetQtyKg);

      if (!targetMet || !scheme.rewardAmount || Number(scheme.rewardAmount) <= 0) continue;

      const issued = await this.issueCreditNote(
        tenantId,
        {
          partnerId,
          amount: Number(scheme.rewardAmount),
          schemeId: scheme.id,
          schemeProgressId: progress.id,
          sourceBillIds: nextSourceIds,
          notes: `Scheme reward earned: ${scheme.name} · qualifying bill ${bill.billNo}`,
        },
        userId,
      );
      creditNotes.push(issued.creditNote.id);

      await this.prisma.manufactureSchemeProgress.update({
        where: { id: progress.id },
        data: { status: 'COMPLETED', creditNoteId: issued.creditNote.id },
      });
    }

    return { updated, creditNotes };
  }

  async listCreditNotes(
    tenantId: string,
    opts: { partnerId?: string; status?: ManufactureCreditNoteStatus } = {},
  ) {
    const where: Prisma.ManufactureCreditNoteWhereInput = { tenantId };
    if (opts.partnerId) where.partnerId = opts.partnerId;
    if (opts.status) where.status = opts.status;

    const creditNotes = await this.prisma.manufactureCreditNote.findMany({
      where,
      orderBy: { issuedAt: 'desc' },
      take: 300,
    });
    return { creditNotes: creditNotes.map((cn) => this.formatCreditNote(cn)) };
  }

  async issueCreditNote(
    tenantId: string,
    dto: {
      partnerId: string;
      amount: number;
      schemeId?: string;
      schemeProgressId?: string;
      sourceBillIds?: string[];
      notes?: string;
      validUntil?: string;
    },
    userId?: string,
  ) {
    if (dto.amount <= 0) throw new BadRequestException('Credit note amount must be positive');

    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: dto.partnerId, tenantId, deletedAt: null },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const settings = await this.requireSettings(tenantId);
    const financeConfig = parseFinanceConfig(settings.financeConfig);
    const validUntil = dto.validUntil
      ? new Date(dto.validUntil)
      : this.addDays(new Date(), financeConfig.creditNoteValidityDays);
    const isSchemeReward = Boolean(dto.schemeId);
    const sourceBillIds = dto.sourceBillIds ?? [];
    const gstBreakup = isSchemeReward
      ? {
          rewardKind: 'SCHEME_COMMERCIAL',
          gstAdjustment: 0,
          taxableDiscount: 0,
          note: 'Commercial scheme benefit — does not reduce invoice GST or taxable value',
        }
      : {};

    const creditNote = await this.prisma.$transaction(async (tx) => {
      const cnNo = isSchemeReward
        ? await this.nextSchemeRewardNo(tenantId, tx)
        : await this.nextCreditNoteNo(tenantId, tx);
      const created = await tx.manufactureCreditNote.create({
        data: {
          tenantId,
          cnNo,
          partnerId: dto.partnerId,
          schemeId: dto.schemeId,
          schemeProgressId: dto.schemeProgressId,
          amount: dto.amount,
          balanceRemaining: dto.amount,
          status: ManufactureCreditNoteStatus.OPEN,
          validUntil,
          rewardKind: isSchemeReward ? 'SCHEME_COMMERCIAL' : 'MANUAL',
          sourceBillIds,
          gstBreakup,
          notes: dto.notes?.trim(),
          createdBy: userId,
        },
      });

      await this.postLedger(tx, tenantId, dto.partnerId, {
        entryType: isSchemeReward
          ? ManufactureLedgerEntryType.SCHEME_REWARD_EARNED
          : ManufactureLedgerEntryType.CREDIT_NOTE_ISSUED,
        refType: isSchemeReward ? 'SCHEME_REWARD' : 'CREDIT_NOTE',
        refId: created.id,
        refNo: cnNo,
        debit: 0,
        credit: dto.amount,
        notes:
          dto.notes?.trim() ||
          (isSchemeReward ? 'Scheme reward earned (GST unchanged)' : 'Credit note issued'),
        createdBy: userId,
      });

      await tx.businessPartner.update({
        where: { id: dto.partnerId },
        data: { currentOutstanding: { decrement: dto.amount } },
      });

      return created;
    });

    return { creditNote: this.formatCreditNote(creditNote) };
  }

  async applyCreditNotesToBill(
    tenantId: string,
    billId: string,
    applications: CreditNoteApplicationInput[],
    userId?: string,
  ) {
    if (!applications.length) throw new BadRequestException('Add at least one credit note application');

    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
    });
    if (!bill) throw new NotFoundException('Supply bill not found');
    if (!bill.partnerId) throw new BadRequestException('Bill has no linked partner');
    if (Number(bill.balanceDue) <= 0) throw new BadRequestException('Bill is already fully paid');

    const totalApply = applications.reduce((s, a) => s + a.amount, 0);
    if (totalApply <= 0) throw new BadRequestException('Application amounts must be positive');
    if (totalApply > Number(bill.balanceDue)) {
      throw new BadRequestException('Applied amount exceeds bill balance due');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      let remainingBill = Number(bill.balanceDue);
      const applied: Array<{ creditNoteId: string; amount: number }> = [];

      for (const app of applications) {
        const creditNote = await tx.manufactureCreditNote.findFirst({
          where: {
            id: app.creditNoteId,
            tenantId,
            partnerId: bill.partnerId!,
            status: {
              in: [
                ManufactureCreditNoteStatus.OPEN,
                ManufactureCreditNoteStatus.PARTIALLY_USED,
              ],
            },
          },
        });
        if (!creditNote) throw new NotFoundException(`Credit note not found: ${app.creditNoteId}`);
        if (app.amount > Number(creditNote.balanceRemaining)) {
          throw new BadRequestException(`Insufficient balance on credit note ${creditNote.cnNo}`);
        }
        if (app.amount > remainingBill) {
          throw new BadRequestException('Applied amount exceeds remaining bill balance');
        }

        const newCnBalance = Number(creditNote.balanceRemaining) - app.amount;
        const cnStatus =
          newCnBalance <= 0
            ? ManufactureCreditNoteStatus.FULLY_USED
            : ManufactureCreditNoteStatus.PARTIALLY_USED;

        await tx.manufactureCreditNote.update({
          where: { id: creditNote.id },
          data: { balanceRemaining: newCnBalance, status: cnStatus },
        });

        await tx.manufactureCreditNoteApplication.create({
          data: {
            tenantId,
            creditNoteId: creditNote.id,
            supplyBillId: bill.id,
            amount: app.amount,
            createdBy: userId,
          },
        });

        const isSchemeReward = Boolean(creditNote.schemeId);
        await this.postLedger(tx, tenantId, bill.partnerId!, {
          entryType: isSchemeReward
            ? ManufactureLedgerEntryType.SCHEME_REWARD_USED
            : ManufactureLedgerEntryType.CREDIT_NOTE_APPLIED,
          refType: isSchemeReward ? 'SCHEME_REWARD' : 'SUPPLY_BILL',
          refId: isSchemeReward ? creditNote.id : bill.id,
          refNo: isSchemeReward ? creditNote.cnNo : bill.billNo,
          debit: 0,
          credit: app.amount,
          notes: isSchemeReward
            ? `Scheme reward ${creditNote.cnNo} applied against bill ${bill.billNo} (payment adjustment)`
            : `Credit note ${creditNote.cnNo} applied`,
          createdBy: userId,
        });

        remainingBill -= app.amount;
        applied.push({ creditNoteId: creditNote.id, amount: app.amount });
      }

      const newPaid = Number(bill.amountPaid) + totalApply;
      const newBalance = Number(bill.grandTotal) - newPaid;
      const newStatus =
        newBalance <= 0
          ? ManufactureSupplyBillStatus.PAID
          : ManufactureSupplyBillStatus.PARTIALLY_PAID;

      await tx.manufactureSupplyBill.update({
        where: { id: bill.id },
        data: {
          amountPaid: newPaid,
          balanceDue: newBalance,
          status: newStatus,
        },
      });

      return { applied, balanceDue: newBalance, status: newStatus };
    });

    return result;
  }

  private async requireSettings(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');
    return settings;
  }

  private async resolveAnnualRate(
    tenantId: string,
    partnerFinance: MfgPartnerFinance,
    financeConfig: MfgFinanceConfig,
  ) {
    if (partnerFinance.interestSlabId) {
      const slab = await this.prisma.manufactureInterestSlab.findFirst({
        where: { id: partnerFinance.interestSlabId, tenantId, isActive: true },
      });
      if (slab) return Number(slab.annualRate);
    }

    const defaultSlab = await this.prisma.manufactureInterestSlab.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });
    if (defaultSlab) return Number(defaultSlab.annualRate);
    return financeConfig.defaultAnnualRate;
  }

  private async resolveGraceDays(
    tenantId: string,
    partnerFinance: MfgPartnerFinance,
    financeConfig: MfgFinanceConfig,
  ) {
    if (partnerFinance.interestSlabId) {
      const slab = await this.prisma.manufactureInterestSlab.findFirst({
        where: { id: partnerFinance.interestSlabId, tenantId, isActive: true },
      });
      if (slab) return slab.graceDaysAfterDue;
    }

    const defaultSlab = await this.prisma.manufactureInterestSlab.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });
    if (defaultSlab) return defaultSlab.graceDaysAfterDue;
    return financeConfig.graceDaysAfterDue;
  }

  private estimateDailyInterest(
    balanceDue: number,
    annualRate: number,
    dueDate: Date | null,
    partnerFinance: MfgPartnerFinance,
    financeConfig: MfgFinanceConfig,
    asOf: Date,
  ) {
    if (!dueDate || !partnerFinance.interestEnabled) return 0;
    const graceDays = financeConfig.graceDaysAfterDue;
    const interestStart = this.addDays(this.startOfDay(dueDate), graceDays + 1);
    if (asOf < interestStart) return 0;
    return balanceDue * (annualRate / 100 / 365);
  }

  private derivePaymentStatus(
    status: ManufactureSupplyBillStatus,
    balanceDue: number,
    amountPaid: number,
    pendingPaymentAmount: number,
  ): DueReceivablePaymentStatus {
    if (status === ManufactureSupplyBillStatus.INVOICED) return 'INVOICED';
    if (balanceDue <= 0 && pendingPaymentAmount <= 0) return 'PAID';
    if (pendingPaymentAmount > 0) return 'PARTIAL_PENDING';
    if (amountPaid <= 0) return 'UNPAID';
    return 'PARTIAL';
  }

  computeBillPaymentMeta(bill: {
    status: ManufactureSupplyBillStatus;
    grandTotal: Prisma.Decimal;
    amountPaid: Prisma.Decimal;
    balanceDue: Prisma.Decimal;
    payments?: Array<{ amount: Prisma.Decimal; status?: ManufacturePaymentApprovalStatus | null }>;
  }) {
    const grandTotal = Number(bill.grandTotal);
    const balanceDue = Number(bill.balanceDue);
    const amountPaid = Number(bill.amountPaid);
    const pendingPaymentAmount = (bill.payments ?? [])
      .filter((p) => p.status === ManufacturePaymentApprovalStatus.PENDING_APPROVAL)
      .reduce((s, p) => s + Number(p.amount), 0);
    const pendingPercent =
      grandTotal > 0 ? Math.min(100, Math.round((pendingPaymentAmount / grandTotal) * 100)) : 0;
    return {
      paymentStatus: this.derivePaymentStatus(bill.status, balanceDue, amountPaid, pendingPaymentAmount),
      pendingPaymentAmount: this.round2(pendingPaymentAmount),
      pendingPercent,
    };
  }

  private agingBucket(
    daysUntilDue: number | null,
    isOverdue: boolean,
  ): 'today' | 'tomorrow' | 'week' | 'overdue' | 'later' {
    if (isOverdue) return 'overdue';
    if (daysUntilDue === 0) return 'today';
    if (daysUntilDue === 1) return 'tomorrow';
    if (daysUntilDue != null && daysUntilDue >= 2 && daysUntilDue <= 7) return 'week';
    return 'later';
  }

  private schemePeriodStart(billDate: Date, windowDays: number) {
    const d = this.startOfDay(billDate);
    if (windowDays >= 28 && windowDays <= 31) {
      return new Date(d.getFullYear(), d.getMonth(), 1);
    }
    const anchor = new Date(d.getFullYear(), 0, 1);
    const dayOfYear = Math.floor((d.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24));
    const periodIndex = Math.floor(dayOfYear / windowDays);
    return this.addDays(anchor, periodIndex * windowDays);
  }

  private lineQtyKg(line: { quantity: Prisma.Decimal; uom?: string | null }) {
    const qty = Number(line.quantity);
    const uom = (line.uom ?? '').toUpperCase();
    if (uom.includes('KG')) return qty;
    if (uom.includes('G') && !uom.includes('KG')) return qty / 1000;
    return qty;
  }

  private async nextCreditNoteNo(tenantId: string, tx: Prisma.TransactionClient) {
    const y = new Date().getFullYear();
    const count = await tx.manufactureCreditNote.count({
      where: { tenantId, cnNo: { startsWith: `CN-${y}-` } },
    });
    return `CN-${y}-${String(count + 1).padStart(5, '0')}`;
  }

  private async nextSchemeRewardNo(tenantId: string, tx: Prisma.TransactionClient) {
    const y = new Date().getFullYear();
    const count = await tx.manufactureCreditNote.count({
      where: { tenantId, cnNo: { startsWith: `SCH-${y}-` } },
    });
    return `SCH-${y}-${String(count + 1).padStart(5, '0')}`;
  }

  private parseSourceBillIds(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    return raw.filter((id): id is string => typeof id === 'string' && id.length > 0);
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

  private formatInterestSlab(slab: {
    id: string;
    name: string;
    annualRate: Prisma.Decimal;
    graceDaysAfterDue: number;
    isDefault: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      ...slab,
      annualRate: Number(slab.annualRate),
    };
  }

  private formatScheme(scheme: {
    id: string;
    name: string;
    schemeType: ManufactureSchemeType;
    partnerKinds: string[];
    windowDays: number;
    targetValue: Prisma.Decimal | null;
    targetQtyKg: Prisma.Decimal | null;
    buyQty: Prisma.Decimal | null;
    freeQty: Prisma.Decimal | null;
    rewardAmount: Prisma.Decimal | null;
    variantId: string | null;
    freeVariantId?: string | null;
    validFrom: Date | null;
    validTo: Date | null;
    isActive: boolean;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      ...scheme,
      targetValue: scheme.targetValue != null ? Number(scheme.targetValue) : null,
      targetQtyKg: scheme.targetQtyKg != null ? Number(scheme.targetQtyKg) : null,
      buyQty: scheme.buyQty != null ? Number(scheme.buyQty) : null,
      freeQty: scheme.freeQty != null ? Number(scheme.freeQty) : null,
      rewardAmount: scheme.rewardAmount != null ? Number(scheme.rewardAmount) : null,
      validFrom: scheme.validFrom?.toISOString().slice(0, 10) ?? null,
      validTo: scheme.validTo?.toISOString().slice(0, 10) ?? null,
    };
  }

  private formatCreditNote(cn: {
    id: string;
    cnNo: string;
    partnerId: string;
    schemeId: string | null;
    schemeProgressId: string | null;
    amount: Prisma.Decimal;
    balanceRemaining: Prisma.Decimal;
    status: ManufactureCreditNoteStatus;
    validUntil: Date | null;
    rewardKind?: string | null;
    sourceBillIds?: unknown;
    gstBreakup: unknown;
    notes: string | null;
    issuedAt: Date;
    createdBy: string | null;
  }) {
    const earnedAmount = Number(cn.amount);
    const availableAmount = Number(cn.balanceRemaining);
    const usedAmount = this.round2(earnedAmount - availableAmount);
    const rewardStatus =
      cn.status === ManufactureCreditNoteStatus.OPEN
        ? 'AVAILABLE'
        : cn.status === ManufactureCreditNoteStatus.PARTIALLY_USED
          ? 'PARTIALLY_USED'
          : cn.status === ManufactureCreditNoteStatus.FULLY_USED
            ? 'FULLY_USED'
            : cn.status === ManufactureCreditNoteStatus.EXPIRED
              ? 'EXPIRED'
              : cn.status === ManufactureCreditNoteStatus.CANCELLED
                ? 'CANCELLED'
                : 'EARNED';

    return {
      ...cn,
      amount: earnedAmount,
      earnedAmount,
      availableAmount,
      usedAmount,
      balanceRemaining: availableAmount,
      rewardKind: cn.rewardKind ?? (cn.schemeId ? 'SCHEME_COMMERCIAL' : 'MANUAL'),
      sourceBillIds: this.parseSourceBillIds(cn.sourceBillIds),
      gstAdjustment: 0,
      rewardStatus,
      isSchemeReward: Boolean(cn.schemeId),
      validUntil: cn.validUntil?.toISOString().slice(0, 10) ?? null,
      earnedDate: cn.issuedAt.toISOString().slice(0, 10),
    };
  }

  private round2(n: number) {
    return Math.round(n * 100) / 100;
  }

  private startOfDay(d: Date) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  private addDays(date: Date, days: number) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }
}
