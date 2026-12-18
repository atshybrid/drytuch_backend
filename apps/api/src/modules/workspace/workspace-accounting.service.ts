import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { isCashOnlyPaymentMethod } from './workspace-billing.util';
import {
  WorkspaceExpenseDto,
  UpdateWorkspaceExpenseDto,
} from './dto/workspace.dto';
import { buildFinancialReportHtml } from './workspace-accounting-print.util';
import {
  defaultPeriod,
  istPeriodRange,
  landlordRentBreakdown,
  monthsInPeriod,
  round2,
} from './workspace-financial.util';

function istPeriodRangeLegacy(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59.999+05:30`);
  return { start, end };
}

function round2Legacy(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** CA / GSTR-1: registered GST invoices always; cash-collection only after bank/UPI pay. */
function isGstr1Reportable(
  inv: {
    gstExempt: boolean;
    payments?: Array<{ method: string }>;
  },
) {
  if (!inv.gstExempt) return true;
  const payments = inv.payments ?? [];
  if (payments.length === 0) return false;
  return payments.some((p) => !isCashOnlyPaymentMethod(p.method));
}

@Injectable()
export class WorkspaceAccountingService {
  constructor(private readonly prisma: PrismaService) {}

  async gstr1Summary(tenantId: string, from?: string, to?: string, gstin?: string) {
    const now = new Date();
    const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString(
      'en-CA',
      { timeZone: 'Asia/Kolkata' },
    );
    const f = from ?? defaultFrom;
    const t = to ?? now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const { start, end } = istPeriodRangeLegacy(f, t);

    const [settings, tenant] = await Promise.all([
      this.prisma.workspaceSettings.findUnique({ where: { tenantId } }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { gstin: true, businessName: true },
      }),
    ]);

    const primaryGstin = settings?.gstin || tenant?.gstin || null;

    const gstinFilter = gstin?.trim().toUpperCase() || '';

    const gstRegs = Array.isArray(settings?.gstRegistrations)
      ? (settings.gstRegistrations as Array<{ gstin?: string; legalName?: string }>)
      : [];
    const filteredEntity = gstinFilter
      ? gstRegs.find((r) => r.gstin?.trim().toUpperCase() === gstinFilter)
      : null;
    const displayGstin = gstinFilter || primaryGstin;
    const displayLegalName =
      filteredEntity?.legalName?.trim() ||
      (gstinFilter && gstinFilter === primaryGstin?.trim().toUpperCase()
        ? settings?.legalName
        : null) ||
      settings?.legalName;

    const allInvoices = await this.prisma.workspaceInvoice.findMany({
      where: {
        tenantId,
        status: { in: ['ISSUED', 'PAID', 'PARTIAL', 'OVERDUE'] },
        issuedAt: { gte: start, lte: end },
        ...(gstinFilter ? { lessorGstin: gstinFilter } : {}),
      },
      include: {
        lines: true,
        payments: { select: { method: true, amount: true, paidAt: true } },
        lessee: { select: { name: true, companyName: true, lesseeType: true } },
      },
      orderBy: [{ issuedAt: 'asc' }, { invoiceNo: 'asc' }],
    });

    const invoices = allInvoices.filter((inv) => isGstr1Reportable(inv));
    const cashCollectExcluded = allInvoices.length - invoices.length;

    const rows = invoices.map((inv) => ({
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      date: (inv.issuedAt ?? inv.createdAt).toISOString(),
      billingMonth: inv.billingMonth,
      lesseeName: inv.lesseeName,
      lesseeGstin: inv.lesseeGstin,
      invoiceKind: inv.invoiceKind,
      placeOfSupply: inv.placeOfSupply,
      unitNo: inv.unitNo,
      taxable: Number(inv.taxableAmount),
      cgst: Number(inv.cgstAmount),
      sgst: Number(inv.sgstAmount),
      igst: Number(inv.igstAmount),
      total: Number(inv.total),
      status: inv.status,
      balanceDue: Number(inv.balanceDue),
      gstExempt: inv.gstExempt,
    }));

    const summary = rows.reduce(
      (acc, r) => {
        acc.invoiceCount += 1;
        acc.taxable += r.taxable;
        acc.cgst += r.cgst;
        acc.sgst += r.sgst;
        acc.igst += r.igst;
        acc.total += r.total;
        return acc;
      },
      { invoiceCount: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 },
    );

    summary.cgst = round2Legacy(summary.cgst);
    summary.sgst = round2Legacy(summary.sgst);
    summary.igst = round2Legacy(summary.igst);
    summary.taxable = round2Legacy(summary.taxable);
    summary.total = round2Legacy(summary.total);
    const outputTax = round2Legacy(summary.cgst + summary.sgst + summary.igst);

    const sacMap = new Map<string, { sacCode: string; description: string; taxable: number }>();
    for (const inv of invoices) {
      for (const line of inv.lines) {
        const sac = line.sacCode ?? '997212';
        const key = sac;
        const prev = sacMap.get(key) ?? {
          sacCode: sac,
          description: line.description,
          taxable: 0,
        };
        prev.taxable += Number(line.taxable);
        sacMap.set(key, prev);
      }
    }

    return {
      period: { from: f, to: t },
      filter: gstinFilter ? { lessorGstin: gstinFilter } : null,
      property: {
        name: settings?.propertyName ?? tenant?.businessName,
        gstin: displayGstin,
        legalName: displayLegalName,
      },
      summary: { ...summary, outputTax },
      sacBreakdown: [...sacMap.values()].map((s) => ({
        ...s,
        taxable: round2Legacy(s.taxable),
      })),
      invoices: rows,
      cashCollectExcluded,
      note:
        'Unregistered tenants (no GSTIN): cash-collection bills excluded until paid via bank/UPI/NEFT.',
    };
  }

  async gstr1Csv(tenantId: string, from?: string, to?: string, gstin?: string) {
    const data = await this.gstr1Summary(tenantId, from, to, gstin);
    const header = [
      'Invoice No',
      'Date',
      'Billing Month',
      'Lessee',
      'Lessee GSTIN',
      'Place of Supply',
      'Unit',
      'Taxable',
      'CGST',
      'SGST',
      'IGST',
      'Total',
      'Status',
    ];
    const lines = (data.invoices as Array<Record<string, unknown>>).map((r) =>
      [
        r.invoiceNo,
        String(r.date).slice(0, 10),
        r.billingMonth,
        r.lesseeName,
        r.lesseeGstin ?? '',
        r.placeOfSupply ?? '',
        r.unitNo ?? '',
        r.taxable,
        r.cgst,
        r.sgst,
        r.igst,
        r.total,
        r.status,
      ].join(','),
    );
    const body = [header.join(','), ...lines].join('\n');
    return {
      contentType: 'text/csv',
      filename: `workspace-gstr1-${data.period.from}-${data.period.to}.csv`,
      body,
    };
  }

  async financialReport(tenantId: string, from?: string, to?: string) {
    const { from: f, to: t } = defaultPeriod();
    const periodFrom = from ?? f;
    const periodTo = to ?? t;
    const { start, end } = istPeriodRange(periodFrom, periodTo);

    const [settings, tenant, buildings, expenses, invoices, payments] = await Promise.all([
      this.prisma.workspaceSettings.findUnique({ where: { tenantId } }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { gstin: true, businessName: true },
      }),
      this.prisma.workspaceBuilding.findMany({
        where: { tenantId, deletedAt: null },
        include: {
          units: {
            where: { deletedAt: null, isActive: true },
            select: { id: true, floor: true, unitNo: true },
          },
        },
      }),
      this.prisma.workspaceExpense.findMany({
        where: {
          tenantId,
          deletedAt: null,
          expenseDate: { gte: start, lte: end },
        },
        include: { building: { select: { name: true } } },
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.workspaceInvoice.findMany({
        where: {
          tenantId,
          status: { in: ['ISSUED', 'PAID', 'PARTIAL', 'OVERDUE'] },
          issuedAt: { gte: start, lte: end },
        },
        include: {
          lines: true,
          payments: { select: { method: true, amount: true, paidAt: true } },
          lease: {
            include: {
              unit: { select: { floor: true, buildingId: true, unitNo: true } },
            },
          },
        },
      }),
      this.prisma.workspacePayment.findMany({
        where: { tenantId, paidAt: { gte: start, lte: end } },
        include: {
          invoice: {
            select: {
              invoiceNo: true,
              lesseeName: true,
              buildingName: true,
              unitNo: true,
              lease: {
                include: { unit: { select: { floor: true, buildingId: true } } },
              },
            },
          },
        },
      }),
    ]);

    const dueInvoices = await this.prisma.workspaceInvoice.findMany({
      where: {
        tenantId,
        status: { in: ['ISSUED', 'PARTIAL', 'OVERDUE'] },
        balanceDue: { gt: 0 },
      },
      include: {
        lease: { include: { unit: { select: { floor: true, buildingId: true } } } },
      },
    });

    const revenue = { rent: 0, maintenance: 0, power: 0, other: 0 };
    let outputTaxable = 0;
    let outputCgst = 0;
    let outputSgst = 0;
    let outputIgst = 0;

    for (const inv of invoices) {
      outputTaxable += Number(inv.taxableAmount);
      outputCgst += Number(inv.cgstAmount);
      outputSgst += Number(inv.sgstAmount);
      outputIgst += Number(inv.igstAmount);

      for (const line of inv.lines) {
        const amt = Number(line.lineTotal);
        const type = String(line.lineType);
        if (type === 'RENT') revenue.rent += amt;
        else if (type === 'MAINTENANCE') revenue.maintenance += amt;
        else if (type === 'POWER') revenue.power += amt;
        else revenue.other += amt;
      }
    }

    revenue.rent = round2(revenue.rent);
    revenue.maintenance = round2(revenue.maintenance);
    revenue.power = round2(revenue.power);
    revenue.other = round2(revenue.other);
    const totalRevenue = round2(
      revenue.rent + revenue.maintenance + revenue.power + revenue.other,
    );

    const collectionsTotal = round2(
      payments.reduce((s, p) => s + Number(p.amount), 0),
    );
    const byMethod: Record<string, number> = {};
    for (const p of payments) {
      const m = String(p.method ?? 'OTHER');
      byMethod[m] = round2((byMethod[m] ?? 0) + Number(p.amount));
    }

    const dueTotal = round2(
      dueInvoices.reduce((s, i) => s + Number(i.balanceDue), 0),
    );

    const expenseByCategory: Record<string, number> = {};
    let inputTaxable = 0;
    let inputCgst = 0;
    let inputSgst = 0;
    let inputIgst = 0;
    let salaryExpense = 0;
    let maintenanceExpense = 0;
    let utilitiesExpense = 0;
    let landlordRentExpense = 0;
    let otherExpense = 0;

    for (const e of expenses) {
      const cat = String(e.category);
      const total = Number(e.total);
      expenseByCategory[cat] = round2((expenseByCategory[cat] ?? 0) + total);
      inputTaxable += Number(e.taxableAmount);
      inputCgst += Number(e.cgstAmount);
      inputSgst += Number(e.sgstAmount);
      inputIgst += Number(e.igstAmount);

      if (cat === 'SALARY') salaryExpense += total;
      else if (cat === 'MAINTENANCE') maintenanceExpense += total;
      else if (cat === 'UTILITIES') utilitiesExpense += total;
      else if (cat === 'LANDLORD_RENT') landlordRentExpense += total;
      else otherExpense += total;
    }

    salaryExpense = round2(salaryExpense);
    maintenanceExpense = round2(maintenanceExpense);
    utilitiesExpense = round2(utilitiesExpense);
    landlordRentExpense = round2(landlordRentExpense);
    otherExpense = round2(otherExpense);

    const periodMonths = monthsInPeriod(periodFrom, periodTo);
    const leasedBuildings = buildings.filter((b) => b.ownershipType === 'LEASED');
    let scheduledLandlordRent = 0;
    let scheduledLandlordInputGst = 0;

    const landlordBuildingRows = leasedBuildings.map((b) => {
      const monthly = Number(b.landlordMonthlyRent);
      const gstPct = Number(b.landlordGstPercent);
      const issuesGst = b.landlordIssuesGstInvoice;
      const perMonth = landlordRentBreakdown(monthly, gstPct, issuesGst);
      const monthCount = periodMonths.length;
      const periodTotal = round2(perMonth.total * monthCount);
      const periodInputGst = round2(perMonth.inputGst * monthCount);
      scheduledLandlordRent += periodTotal;
      scheduledLandlordInputGst += periodInputGst;

      return {
        id: b.id,
        name: b.name,
        landlordName: b.landlordName,
        landlordGstin: b.landlordGstin,
        landlordIssuesGstInvoice: issuesGst,
        monthlyRent: perMonth.total,
        monthlyBase: monthly,
        inputGst: perMonth.inputGst,
        periodRent: periodTotal,
        periodInputGst,
      };
    });

    scheduledLandlordRent = round2(scheduledLandlordRent);
    scheduledLandlordInputGst = round2(scheduledLandlordInputGst);

    // Include scheduled landlord ITC if not already recorded as expense
    if (landlordRentExpense === 0 && scheduledLandlordInputGst > 0) {
      inputTaxable += round2(
        leasedBuildings.reduce((s, b) => {
          const br = landlordRentBreakdown(
            Number(b.landlordMonthlyRent),
            Number(b.landlordGstPercent),
            b.landlordIssuesGstInvoice,
          );
          return s + br.taxable * periodMonths.length;
        }, 0),
      );
      inputCgst += round2(scheduledLandlordInputGst / 2);
      inputSgst += round2(scheduledLandlordInputGst / 2);
    }

    const totalExpenses = round2(
      salaryExpense +
        maintenanceExpense +
        utilitiesExpense +
        landlordRentExpense +
        otherExpense,
    );
    const grossOperatingProfit = round2(
      totalRevenue - salaryExpense - maintenanceExpense - utilitiesExpense - otherExpense,
    );
    const netProfit = round2(grossOperatingProfit - landlordRentExpense);

    outputTaxable = round2(outputTaxable);
    outputCgst = round2(outputCgst);
    outputSgst = round2(outputSgst);
    outputIgst = round2(outputIgst);
    const outputTax = round2(outputCgst + outputSgst + outputIgst);
    inputTaxable = round2(inputTaxable);
    inputCgst = round2(inputCgst);
    inputSgst = round2(inputSgst);
    inputIgst = round2(inputIgst);
    const inputTax = round2(inputCgst + inputSgst + inputIgst);
    const netLiability = round2(outputTax - inputTax);

    const floorMap = new Map<
      number,
      { units: number; revenue: number; collected: number; due: number }
    >();
    const buildingMap = new Map<
      string,
      {
        buildingName: string;
        ownership: string;
        revenue: number;
        collected: number;
        due: number;
        landlordRent: number;
      }
    >();

    for (const inv of invoices) {
      const floor = inv.lease?.unit?.floor ?? 0;
      const buildingId = inv.lease?.unit?.buildingId;
      const buildingName = inv.buildingName ?? '—';
      const revAmt = Number(inv.total);

      const fHit = floorMap.get(floor) ?? { units: 0, revenue: 0, collected: 0, due: 0 };
      fHit.revenue += revAmt;
      floorMap.set(floor, fHit);

      if (buildingId) {
        const bHit = buildingMap.get(buildingId) ?? {
          buildingName,
          ownership: 'OWNED',
          revenue: 0,
          collected: 0,
          due: 0,
          landlordRent: 0,
        };
        bHit.revenue += revAmt;
        buildingMap.set(buildingId, bHit);
      }
    }

    for (const p of payments) {
      const floor = p.invoice?.lease?.unit?.floor ?? 0;
      const buildingId = p.invoice?.lease?.unit?.buildingId;
      const amt = Number(p.amount);
      const fHit = floorMap.get(floor) ?? { units: 0, revenue: 0, collected: 0, due: 0 };
      fHit.collected += amt;
      floorMap.set(floor, fHit);
      if (buildingId) {
        const bHit = buildingMap.get(buildingId);
        if (bHit) bHit.collected += amt;
      }
    }

    for (const inv of dueInvoices) {
      const floor = inv.lease?.unit?.floor ?? 0;
      const buildingId = inv.lease?.unit?.buildingId;
      const amt = Number(inv.balanceDue);
      const fHit = floorMap.get(floor) ?? { units: 0, revenue: 0, collected: 0, due: 0 };
      fHit.due += amt;
      floorMap.set(floor, fHit);
      if (buildingId) {
        const bHit = buildingMap.get(buildingId);
        if (bHit) bHit.due += amt;
      }
    }

    for (const b of buildings) {
      const hit = buildingMap.get(b.id) ?? {
        buildingName: b.name,
        ownership: b.ownershipType,
        revenue: 0,
        collected: 0,
        due: 0,
        landlordRent: 0,
      };
      hit.ownership = b.ownershipType;
      hit.buildingName = b.name;
      if (b.ownershipType === 'LEASED') {
        const br = landlordRentBreakdown(
          Number(b.landlordMonthlyRent),
          Number(b.landlordGstPercent),
          b.landlordIssuesGstInvoice,
        );
        hit.landlordRent = round2(br.total * periodMonths.length);
      }
      buildingMap.set(b.id, hit);
    }

    const floorBreakdown = [...floorMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([floor, v]) => ({
        floor,
        units: buildings.reduce(
          (c, b) => c + b.units.filter((u) => u.floor === floor).length,
          0,
        ),
        revenue: round2(v.revenue),
        collected: round2(v.collected),
        due: round2(v.due),
      }));

    const buildingBreakdown = [...buildingMap.values()].map((b) => ({
      ...b,
      revenue: round2(b.revenue),
      collected: round2(b.collected),
      due: round2(b.due),
      landlordRent: round2(b.landlordRent),
    }));

    const report = {
      period: { from: periodFrom, to: periodTo },
      property: {
        name: settings?.propertyName ?? tenant?.businessName,
        gstin: settings?.gstin || tenant?.gstin || null,
        legalName: settings?.legalName,
      },
      summary: {
        revenueTotal: totalRevenue,
        collectionsTotal,
        dueTotal,
        invoiceCount: invoices.length,
        expenseCount: expenses.length,
      },
      revenue,
      collections: { total: collectionsTotal, byMethod, paymentCount: payments.length },
      expenses: {
        total: totalExpenses,
        byCategory: expenseByCategory,
        items: expenses.map((e) => ({
          id: e.id,
          category: e.category,
          description: e.description,
          vendorName: e.vendorName,
          vendorGstin: e.vendorGstin,
          total: Number(e.total),
          taxableAmount: Number(e.taxableAmount),
          cgstAmount: Number(e.cgstAmount),
          sgstAmount: Number(e.sgstAmount),
          igstAmount: Number(e.igstAmount),
          expenseDate: e.expenseDate.toISOString(),
          billingMonth: e.billingMonth,
          buildingName: e.building?.name,
          paymentMethod: e.paymentMethod,
          reference: e.reference,
        })),
      },
      profitLoss: {
        totalRevenue,
        salaryExpense,
        maintenanceExpense,
        utilitiesExpense,
        landlordRentExpense,
        otherExpense,
        totalExpenses,
        grossOperatingProfit,
        netProfit,
        isProfit: netProfit >= 0,
      },
      gst: {
        outputTaxable,
        outputCgst,
        outputSgst,
        outputIgst,
        outputTax,
        inputTaxable,
        inputCgst,
        inputSgst,
        inputIgst,
        inputTax,
        netLiability,
        note:
          'Output GST from tenant invoices (issued in period). Input GST from recorded expenses + landlord rent when landlord issues GST invoice (ITC). Unregistered cash-collection bills excluded from GSTR-1 until bank payment. Net liability is approximate — verify with CA before filing GSTR-3B.',
      },
      landlord: {
        leasedBuildingCount: leasedBuildings.length,
        recordedRent: landlordRentExpense,
        scheduledRent: scheduledLandlordRent,
        scheduledInputGst: scheduledLandlordInputGst,
        gap: round2(scheduledLandlordRent - landlordRentExpense),
        leasedBuildings: landlordBuildingRows,
      },
      floorBreakdown,
      buildingBreakdown,
    };

    return report;
  }

  async financialReportCsv(tenantId: string, from?: string, to?: string) {
    const data = await this.financialReport(tenantId, from, to);
    const lines: string[] = [
      `Financial Report ${data.period.from} to ${data.period.to}`,
      `Property,${data.property.name}`,
      `GSTIN,${data.property.gstin ?? ''}`,
      '',
      'SUMMARY',
      `Revenue (accrual),${data.summary.revenueTotal}`,
      `Collections,${data.summary.collectionsTotal}`,
      `Outstanding due,${data.summary.dueTotal}`,
      `Net profit,${data.profitLoss.netProfit}`,
      '',
      'REVENUE BREAKDOWN',
      `Rent,${data.revenue.rent}`,
      `CAM/Maintenance,${data.revenue.maintenance}`,
      `Power,${data.revenue.power}`,
      `Other,${data.revenue.other}`,
      '',
      'EXPENSES',
      ...Object.entries(data.expenses.byCategory).map(([k, v]) => `${k},${v}`),
      '',
      'GST FLOW',
      `Output taxable,${data.gst.outputTaxable}`,
      `Output tax,${data.gst.outputTax}`,
      `Input taxable,${data.gst.inputTaxable}`,
      `Input tax (ITC),${data.gst.inputTax}`,
      `Net GST liability,${data.gst.netLiability}`,
      '',
      'FLOOR BREAKDOWN',
      'Floor,Units,Revenue,Collected,Due',
      ...data.floorBreakdown.map(
        (f) => `${f.floor},${f.units},${f.revenue},${f.collected},${f.due}`,
      ),
      '',
      'BUILDING BREAKDOWN',
      'Building,Ownership,Revenue,Collected,Due,LandlordRent',
      ...data.buildingBreakdown.map(
        (b) =>
          `${b.buildingName},${b.ownership},${b.revenue},${b.collected},${b.due},${b.landlordRent}`,
      ),
      '',
      'EXPENSE DETAIL',
      'Date,Category,Description,Vendor,GSTIN,Taxable,CGST,SGST,IGST,Total,Method',
      ...data.expenses.items.map((e) =>
        [
          String(e.expenseDate).slice(0, 10),
          e.category,
          `"${String(e.description).replace(/"/g, '""')}"`,
          e.vendorName ?? '',
          e.vendorGstin ?? '',
          e.taxableAmount,
          e.cgstAmount,
          e.sgstAmount,
          e.igstAmount,
          e.total,
          e.paymentMethod ?? '',
        ].join(','),
      ),
    ];
    return {
      contentType: 'text/csv',
      filename: `workspace-financial-${data.period.from}-${data.period.to}.csv`,
      body: lines.join('\n'),
    };
  }

  async financialReportPrintHtml(tenantId: string, from?: string, to?: string) {
    const data = await this.financialReport(tenantId, from, to);
    return buildFinancialReportHtml(
      data as unknown as Parameters<typeof buildFinancialReportHtml>[0],
    );
  }

  async listExpenses(tenantId: string, from?: string, to?: string) {
    const where: {
      tenantId: string;
      deletedAt: null;
      expenseDate?: { gte: Date; lte: Date };
    } = { tenantId, deletedAt: null };
    if (from && to) {
      const { start, end } = istPeriodRange(from, to);
      where.expenseDate = { gte: start, lte: end };
    }
    const expenses = await this.prisma.workspaceExpense.findMany({
      where,
      include: { building: { select: { id: true, name: true } } },
      orderBy: { expenseDate: 'desc' },
      take: 500,
    });
    return {
      expenses: expenses.map((e) => ({
        ...e,
        taxableAmount: Number(e.taxableAmount),
        cgstAmount: Number(e.cgstAmount),
        sgstAmount: Number(e.sgstAmount),
        igstAmount: Number(e.igstAmount),
        total: Number(e.total),
        landlordMonthlyRent: undefined,
      })),
    };
  }

  async createExpense(tenantId: string, dto: WorkspaceExpenseDto) {
    const expenseDate = new Date(dto.expenseDate);
    if (Number.isNaN(expenseDate.getTime())) {
      throw new BadRequestException('Invalid expense date');
    }
    if (dto.buildingId) {
      const b = await this.prisma.workspaceBuilding.findFirst({
        where: { id: dto.buildingId, tenantId, deletedAt: null },
      });
      if (!b) throw new NotFoundException('Building not found');
    }

    const expense = await this.prisma.workspaceExpense.create({
      data: {
        tenantId,
        category: dto.category,
        buildingId: dto.buildingId ?? null,
        description: dto.description.trim(),
        vendorName: dto.vendorName?.trim() || null,
        vendorGstin: dto.vendorGstin?.trim() || null,
        taxableAmount: dto.taxableAmount,
        cgstAmount: dto.cgstAmount ?? 0,
        sgstAmount: dto.sgstAmount ?? 0,
        igstAmount: dto.igstAmount ?? 0,
        total: dto.total,
        paymentMethod: dto.paymentMethod?.trim() || null,
        reference: dto.reference?.trim() || null,
        expenseDate,
        billingMonth: dto.billingMonth ?? expenseDate.toISOString().slice(0, 7),
        notes: dto.notes?.trim() || null,
      },
      include: { building: { select: { name: true } } },
    });
    return { expense };
  }

  async updateExpense(tenantId: string, id: string, dto: UpdateWorkspaceExpenseDto) {
    const existing = await this.prisma.workspaceExpense.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Expense not found');

    let expenseDate = existing.expenseDate;
    if (dto.expenseDate) {
      expenseDate = new Date(dto.expenseDate);
      if (Number.isNaN(expenseDate.getTime())) {
        throw new BadRequestException('Invalid expense date');
      }
    }

    const expense = await this.prisma.workspaceExpense.update({
      where: { id },
      data: {
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.buildingId !== undefined ? { buildingId: dto.buildingId ?? null } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.vendorName !== undefined
          ? { vendorName: dto.vendorName?.trim() || null }
          : {}),
        ...(dto.vendorGstin !== undefined
          ? { vendorGstin: dto.vendorGstin?.trim() || null }
          : {}),
        ...(dto.taxableAmount != null ? { taxableAmount: dto.taxableAmount } : {}),
        ...(dto.cgstAmount != null ? { cgstAmount: dto.cgstAmount } : {}),
        ...(dto.sgstAmount != null ? { sgstAmount: dto.sgstAmount } : {}),
        ...(dto.igstAmount != null ? { igstAmount: dto.igstAmount } : {}),
        ...(dto.total != null ? { total: dto.total } : {}),
        ...(dto.paymentMethod !== undefined
          ? { paymentMethod: dto.paymentMethod?.trim() || null }
          : {}),
        ...(dto.reference !== undefined ? { reference: dto.reference?.trim() || null } : {}),
        expenseDate,
        ...(dto.billingMonth !== undefined ? { billingMonth: dto.billingMonth } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
      include: { building: { select: { name: true } } },
    });
    return { expense };
  }

  async deleteExpense(tenantId: string, id: string) {
    const existing = await this.prisma.workspaceExpense.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Expense not found');
    await this.prisma.workspaceExpense.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }
}
