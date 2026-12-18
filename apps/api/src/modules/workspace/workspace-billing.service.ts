import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WorkspaceInvoiceCategory,
  WorkspaceInvoiceStatus,
} from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { derivedSecret, legacySignaturesAccepted, LEGACY_SIGNING_SECRETS } from '../../common/config/secrets.util';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateManualInvoiceDto,
  GenerateMonthlyInvoicesDto,
  GeneratePowerInvoicesDto,
  AddPowerReadingDto,
  RecordWorkspacePaymentDto,
  UpdateWorkspaceInvoiceDto,
  RegenerateWorkspaceInvoiceDto,
} from './dto/workspace.dto';
import {
  buildLeaseInvoiceLines,
  computeLineTax,
  DEFAULT_GST_PERCENT,
  dueDateForMonth,
  gstPolicyFromSettings,
  isInterState,
  monthBounds,
  nextInvoiceNo,
  isUnregisteredGstLessee,
  isCashOnlyPaymentMethod,
  RENT_SAC_CODE,
  lineGstPercent,
  lineTypesForInvoiceCategory,
  resolveBankForLessor,
  resolveSignatoryForLessor,
  resolveInvoicePrefix,
  resolveLessorBillingParty,
  round2,
  type GstRegistration,
} from './workspace-billing.util';
import { buildWorkspaceInvoicePrintHtml } from './workspace-billing-print.util';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { EmailService } from '../email/email.service';

function serializeInvoice(inv: Record<string, unknown>) {
  const num = (v: unknown) => (v != null ? Number(v) : 0);
  return {
    ...inv,
    subtotal: num(inv.subtotal),
    taxableAmount: num(inv.taxableAmount),
    cgstAmount: num(inv.cgstAmount),
    sgstAmount: num(inv.sgstAmount),
    igstAmount: num(inv.igstAmount),
    total: num(inv.total),
    amountPaid: num(inv.amountPaid),
    balanceDue: num(inv.balanceDue),
    lines: Array.isArray(inv.lines)
      ? (inv.lines as Record<string, unknown>[]).map((l) => ({
          ...l,
          quantity: num(l.quantity),
          unitPrice: num(l.unitPrice),
          gstPercent: num(l.gstPercent),
          taxable: num(l.taxable),
          cgst: num(l.cgst),
          sgst: num(l.sgst),
          igst: num(l.igst),
          lineTotal: num(l.lineTotal),
        }))
      : undefined,
    hasPowerLine: Array.isArray(inv.lines)
      ? (inv.lines as Record<string, unknown>[]).some((l) => l.lineType === 'POWER')
      : false,
  };
}

@Injectable()
export class WorkspaceBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  async listInvoices(
    tenantId: string,
    opts?: { billingMonth?: string; status?: WorkspaceInvoiceStatus },
  ) {
    await this.refreshOverdueStatuses(tenantId);
    const invoices = await this.prisma.workspaceInvoice.findMany({
      where: {
        tenantId,
        ...(opts?.billingMonth ? { billingMonth: opts.billingMonth } : {}),
        ...(opts?.status ? { status: opts.status } : {}),
      },
      include: {
        lessee: { select: { id: true, name: true, companyName: true, lesseeType: true } },
        lease: { select: { id: true, leaseNo: true, powerBillingMode: true } },
        lines: { select: { lineType: true } },
        _count: { select: { payments: true } },
      },
      orderBy: [{ billingMonth: 'desc' }, { invoiceNo: 'desc' }],
    });
    return {
      invoices: invoices.map((i) => serializeInvoice(i as unknown as Record<string, unknown>)),
    };
  }

  async getInvoice(tenantId: string, id: string) {
    await this.refreshOverdueStatuses(tenantId);
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id, tenantId },
      include: {
        lessee: true,
        lease: { include: { unit: { include: { building: true } } } },
        lines: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return {
      invoice: serializeInvoice(invoice as unknown as Record<string, unknown>),
      payments: invoice.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
    };
  }

  async generateRentInvoices(
    tenantId: string,
    dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.generateLeaseLineInvoices(tenantId, dto, 'RENT', ['RENT']);
  }

  async generateMaintenanceInvoices(
    tenantId: string,
    dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.generateLeaseLineInvoices(tenantId, dto, 'MAINTENANCE', ['MAINTENANCE']);
  }

  /** Rent + CAM on one tax invoice (invoiceCategory LEASE). */
  async generateRentCamInvoices(
    tenantId: string,
    dto: GenerateMonthlyInvoicesDto,
  ) {
    return this.generateLeaseLineInvoices(tenantId, dto, 'LEASE', ['RENT', 'MAINTENANCE']);
  }

  /** @deprecated Use generateRentInvoices / generateMaintenanceInvoices */
  async generateMonthlyInvoices(tenantId: string, dto: GenerateMonthlyInvoicesDto) {
    return this.generateRentInvoices(tenantId, dto);
  }

  private async generateLeaseLineInvoices(
    tenantId: string,
    dto: GenerateMonthlyInvoicesDto,
    category: WorkspaceInvoiceCategory,
    includeLineTypes: Array<'RENT' | 'MAINTENANCE' | 'POWER'>,
  ) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new BadRequestException('Workspace not provisioned');

    const billingMonth = dto.billingMonth;
    const { periodFrom, periodTo } = monthBounds(billingMonth);
    const dueDate = dueDateForMonth(billingMonth, settings.invoiceDueDay);

    const leases = await this.prisma.workspaceLease.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        startDate: { lte: periodTo },
        OR: [{ endDate: null }, { endDate: { gte: periodFrom } }],
        ...(dto.leaseIds?.length ? { id: { in: dto.leaseIds } } : {}),
      },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });

    const created: string[] = [];
    const skipped: string[] = [];

    for (const lease of leases) {
      const existing = await this.prisma.workspaceInvoice.findUnique({
        where: {
          tenantId_leaseId_billingMonth_invoiceCategory: {
            tenantId,
            leaseId: lease.id,
            billingMonth,
            invoiceCategory: category,
          },
        },
      });
      if (existing) {
        skipped.push(lease.leaseNo);
        continue;
      }

      const inv = await this.createInvoiceFromLease(tenantId, {
        lease,
        lessee: lease.lessee,
        unit: lease.unit,
        buildingName: lease.unit.building.name,
        billingMonth,
        periodFrom,
        periodTo,
        dueDate,
        settings,
        issueNow: dto.issueImmediately ?? true,
        invoiceCategory: category,
        includeLineTypes,
      });
      created.push(inv.invoiceNo);
    }

    return {
      billingMonth,
      created: created.length,
      skipped: skipped.length,
      invoiceNos: created,
      skippedLeases: skipped,
    };
  }

  async generatePowerInvoices(tenantId: string, dto: GeneratePowerInvoicesDto) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new BadRequestException('Workspace not provisioned');

    const billingMonth = dto.billingMonth;
    const { periodFrom, periodTo } = monthBounds(billingMonth);
    const dueDate = dueDateForMonth(billingMonth, settings.invoiceDueDay);
    const powerMap = new Map<string, number>();
    const closingByLease = new Map<string, number>();
    for (const r of dto.powerReadings ?? []) {
      let units = r.units;
      if (
        r.closingReading != null &&
        r.openingReading != null &&
        r.closingReading >= r.openingReading
      ) {
        units = Math.round((r.closingReading - r.openingReading) * 100) / 100;
      }
      if (units != null && units > 0) {
        powerMap.set(r.leaseId, units);
      }
      if (r.closingReading != null) {
        closingByLease.set(r.leaseId, r.closingReading);
      }
    }

    const leases = await this.prisma.workspaceLease.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        startDate: { lte: periodTo },
        OR: [{ endDate: null }, { endDate: { gte: periodFrom } }],
        ...(dto.leaseIds?.length ? { id: { in: dto.leaseIds } } : {}),
      },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });

    const created: string[] = [];
    const skipped: string[] = [];

    for (const lease of leases) {
      const existing = await this.prisma.workspaceInvoice.findUnique({
        where: {
          tenantId_leaseId_billingMonth_invoiceCategory: {
            tenantId,
            leaseId: lease.id,
            billingMonth,
            invoiceCategory: 'POWER',
          },
        },
      });
      if (existing) {
        skipped.push(lease.leaseNo);
        continue;
      }

      let powerUnits = powerMap.get(lease.id);
      if (lease.powerBillingMode === 'PER_UNIT') {
        if (powerUnits == null || powerUnits <= 0) {
          skipped.push(lease.leaseNo);
          continue;
        }
      }

      const inv = await this.createInvoiceFromLease(tenantId, {
        lease,
        lessee: lease.lessee,
        unit: lease.unit,
        buildingName: lease.unit.building.name,
        billingMonth,
        periodFrom,
        periodTo,
        dueDate,
        settings,
        powerUnits,
        issueNow: dto.issueImmediately ?? true,
        invoiceCategory: 'POWER',
        includeLineTypes: ['POWER'],
      });
      created.push(inv.invoiceNo);

      const closing = closingByLease.get(lease.id);
      if (closing != null) {
        await this.prisma.workspaceUnit.update({
          where: { id: lease.unitId },
          data: { meterLastClosingReading: closing },
        });
      }
    }

    return {
      billingMonth,
      created: created.length,
      skipped: skipped.length,
      invoiceNos: created,
      skippedLeases: skipped,
    };
  }

  async generateInvoiceForLease(
    tenantId: string,
    leaseId: string,
    billingMonth: string,
    powerUnits?: number,
  ) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new BadRequestException('Workspace not provisioned');

    const lease = await this.prisma.workspaceLease.findFirst({
      where: { id: leaseId, tenantId, status: 'ACTIVE' },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    if (!lease) throw new NotFoundException('Active lease not found');

    const existing = await this.prisma.workspaceInvoice.findUnique({
      where: {
        tenantId_leaseId_billingMonth_invoiceCategory: {
          tenantId,
          leaseId,
          billingMonth,
          invoiceCategory: 'LEASE',
        },
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Invoice already exists for ${billingMonth} — ${existing.invoiceNo}`,
      );
    }

    const { periodFrom, periodTo } = monthBounds(billingMonth);
    const dueDate = dueDateForMonth(billingMonth, settings.invoiceDueDay);

    return this.createInvoiceFromLease(tenantId, {
      lease,
      lessee: lease.lessee,
      unit: lease.unit,
      buildingName: lease.unit.building.name,
      billingMonth,
      periodFrom,
      periodTo,
      dueDate,
      settings,
      powerUnits,
      issueNow: true,
      invoiceCategory: 'LEASE',
      includeLineTypes: ['RENT', 'MAINTENANCE'],
    });
  }

  /** Opening balance / legacy pending dues — custom amount, not lease tariff calc */
  async createManualInvoice(tenantId: string, dto: CreateManualInvoiceDto) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new BadRequestException('Workspace not provisioned');

    const lease = await this.prisma.workspaceLease.findFirst({
      where: { id: dto.leaseId, tenantId, status: 'ACTIVE' },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    if (!lease) throw new NotFoundException('Active lease not found');

    const billingMonth = dto.billingMonth;
    const existing = await this.prisma.workspaceInvoice.findUnique({
      where: {
        tenantId_leaseId_billingMonth_invoiceCategory: {
          tenantId,
          leaseId: dto.leaseId,
          billingMonth,
          invoiceCategory: 'LEASE',
        },
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Invoice already exists for ${billingMonth} — ${existing.invoiceNo}. Pick another month or delete the existing invoice.`,
      );
    }

    const { periodFrom, periodTo } = monthBounds(billingMonth);
    let dueDate = dueDateForMonth(billingMonth, settings.invoiceDueDay);
    if (dto.dueDate) {
      dueDate = new Date(dto.dueDate);
      if (Number.isNaN(dueDate.getTime())) {
        throw new BadRequestException('Invalid due date');
      }
    }

    const interState = isInterState(settings.state, lease.lessee.state);
    const gstExempt = isUnregisteredGstLessee(lease.lessee);
    const gstPercent = gstExempt ? 0 : dto.gstPercent ?? DEFAULT_GST_PERCENT;
    const taxable = round2(dto.taxableAmount);
    const tax = computeLineTax(taxable, gstPercent, interState);
    const subtotal = taxable;
    const total = tax.lineTotal;

    const billingGstin = lease.billingGstin ?? lease.unit.billingGstin;
    const invoiceNo = await this.nextInvoiceNoForBillingGstin(
      tenantId,
      settings,
      billingGstin,
    );

    const lesseeDisplay =
      lease.lessee.companyName && lease.lessee.lesseeType === 'B2B'
        ? lease.lessee.companyName
        : lease.lessee.name;

    const issueNow = dto.issueImmediately ?? true;

    const invoice = await this.prisma.workspaceInvoice.create({
      data: {
        tenantId,
        invoiceNo,
        leaseId: lease.id,
        lesseeId: lease.lessee.id,
        billingMonth,
        periodFrom,
        periodTo,
        invoiceKind: lease.lessee.lesseeType,
        status: issueNow ? 'ISSUED' : 'DRAFT',
        dueDate,
        lessorName: (() => {
          const p = resolveLessorBillingParty({
            displayName: settings.propertyName,
            primaryGstin: settings.gstin,
            primaryLegalName: settings.legalName,
            registrations: settings.gstRegistrations as Array<{
              state: string;
              gstin: string;
              legalName?: string;
            }> | null,
            propertyState: settings.state,
            lesseeState: lease.lessee.state,
            unitBillingGstin: lease.billingGstin ?? lease.unit.billingGstin,
          });
          return p.legalName;
        })(),
        lessorGstin: resolveLessorBillingParty({
          displayName: settings.propertyName,
          primaryGstin: settings.gstin,
          primaryLegalName: settings.legalName,
          registrations: settings.gstRegistrations as Array<{
            state: string;
            gstin: string;
            legalName?: string;
          }> | null,
          propertyState: settings.state,
          lesseeState: lease.lessee.state,
          unitBillingGstin: lease.billingGstin ?? lease.unit.billingGstin,
        }).gstin,
        lessorAddress: settings.address,
        lessorState: settings.state,
        lesseeName: lesseeDisplay,
        lesseeGstin: lease.lessee.gstin,
        lesseePan: lease.lessee.pan,
        lesseeAddress: lease.lessee.billingAddress,
        lesseeState: lease.lessee.state,
        lesseeMobile: lease.lessee.mobile,
        placeOfSupply: lease.lessee.state ?? settings.state,
        subtotal,
        taxableAmount: subtotal,
        cgstAmount: tax.cgst,
        sgstAmount: tax.sgst,
        igstAmount: tax.igst,
        total,
        amountPaid: 0,
        balanceDue: total,
        unitNo: lease.unit.unitNo,
        buildingName: lease.unit.building.name,
        gstExempt,
        issuedAt: issueNow ? new Date() : null,
        lines: {
          create: [
            {
              lineType: 'OTHER',
              description: dto.description.trim(),
              sacCode: RENT_SAC_CODE,
              quantity: 1,
              unitLabel: 'LUMP',
              unitPrice: taxable,
              gstPercent,
              taxable,
              cgst: tax.cgst,
              sgst: tax.sgst,
              igst: tax.igst,
              lineTotal: tax.lineTotal,
            },
          ],
        },
      },
      include: { lines: true, lessee: true, lease: true },
    });

    if (issueNow) {
      await this.refreshOverdueStatuses(tenantId);
    }

    return {
      invoiceNo,
      invoice: serializeInvoice(invoice as unknown as Record<string, unknown>),
    };
  }

  private async applyGstToExemptInvoice(tenantId: string, invoiceId: string) {
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: {
        lines: true,
        lease: true,
        lessee: true,
      },
    });
    if (!invoice || !invoice.gstExempt) return invoice;

    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Workspace not provisioned');

    const unit = await this.prisma.workspaceUnit.findFirst({
      where: { id: invoice.lease.unitId, tenantId },
    });

    const interState = isInterState(settings.state, invoice.lessee.state);
    const gst = gstPolicyFromSettings(
      settings,
      unit?.gstPercentOverride,
    );

    const computed = invoice.lines.map((line) => {
      const taxable = round2(Number(line.taxable));
      const gstPercent = lineGstPercent(line.lineType, gst);
      const tax = computeLineTax(taxable, gstPercent, interState);
      return {
        id: line.id,
        gstPercent,
        taxable,
        cgst: tax.cgst,
        sgst: tax.sgst,
        igst: tax.igst,
        lineTotal: tax.lineTotal,
      };
    });

    const subtotal = round2(computed.reduce((s, l) => s + l.taxable, 0));
    const cgstAmount = round2(computed.reduce((s, l) => s + l.cgst, 0));
    const sgstAmount = round2(computed.reduce((s, l) => s + l.sgst, 0));
    const igstAmount = round2(computed.reduce((s, l) => s + l.igst, 0));
    const total = round2(subtotal + cgstAmount + sgstAmount + igstAmount);
    const amountPaid = round2(Number(invoice.amountPaid));
    const balanceDue = round2(Math.max(0, total - amountPaid));

    await this.prisma.$transaction([
      ...computed.map((l) =>
        this.prisma.workspaceInvoiceLine.update({
          where: { id: l.id },
          data: {
            gstPercent: l.gstPercent,
            taxable: l.taxable,
            cgst: l.cgst,
            sgst: l.sgst,
            igst: l.igst,
            lineTotal: l.lineTotal,
          },
        }),
      ),
      this.prisma.workspaceInvoice.update({
        where: { id: invoiceId },
        data: {
          gstExempt: false,
          subtotal,
          taxableAmount: subtotal,
          cgstAmount,
          sgstAmount,
          igstAmount,
          total,
          balanceDue,
          status:
            balanceDue <= 0.01
              ? 'PAID'
              : amountPaid > 0
                ? invoice.status === 'OVERDUE'
                  ? 'OVERDUE'
                  : 'PARTIAL'
                : invoice.status,
        },
      }),
    ]);

    return this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: { lines: true, lessee: true, lease: true },
    });
  }

  async recordPayment(tenantId: string, invoiceId: string, dto: RecordWorkspacePaymentDto) {
    let invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'VOID') {
      throw new BadRequestException('Cannot pay a void invoice');
    }

    if (invoice.gstExempt && !isCashOnlyPaymentMethod(dto.method)) {
      invoice = await this.applyGstToExemptInvoice(tenantId, invoiceId);
      if (!invoice) throw new NotFoundException('Invoice not found');
    }

    const amount = round2(dto.amount);
    if (amount <= 0) throw new BadRequestException('Payment amount must be positive');

    const balance = round2(Number(invoice.balanceDue));
    if (amount > balance + 0.01) {
      throw new BadRequestException(`Payment exceeds balance due ₹${balance}`);
    }

    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    const newPaid = round2(Number(invoice.amountPaid) + amount);
    const newBalance = round2(Number(invoice.total) - newPaid);
    let status: WorkspaceInvoiceStatus = 'PARTIAL';
    if (newBalance <= 0.01) status = 'PAID';
    else if (invoice.status === 'OVERDUE') status = 'OVERDUE';
    else if (Number(invoice.amountPaid) === 0) status = 'ISSUED';

    const [payment, updated] = await this.prisma.$transaction([
      this.prisma.workspacePayment.create({
        data: {
          tenantId,
          invoiceId,
          amount,
          method: dto.method,
          reference: dto.reference,
          paidAt,
          notes: dto.notes,
        },
      }),
      this.prisma.workspaceInvoice.update({
        where: { id: invoiceId },
        data: {
          amountPaid: newPaid,
          balanceDue: Math.max(0, newBalance),
          status,
          paidAt: status === 'PAID' ? paidAt : invoice.paidAt,
        },
        include: { lines: true, lessee: true, lease: true },
      }),
    ]);

    return {
      payment: { ...payment, amount: Number(payment.amount) },
      invoice: serializeInvoice(updated as unknown as Record<string, unknown>),
    };
  }

  async getPendingAlerts(tenantId: string) {
    await this.refreshOverdueStatuses(tenantId);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in3 = new Date(today);
    in3.setDate(in3.getDate() + 3);

    const [overdue, dueSoon, partial] = await Promise.all([
      this.prisma.workspaceInvoice.findMany({
        where: { tenantId, status: 'OVERDUE' },
        include: {
          lessee: { select: { name: true, companyName: true, mobile: true, email: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 20,
      }),
      this.prisma.workspaceInvoice.findMany({
        where: {
          tenantId,
          status: { in: ['ISSUED', 'PARTIAL'] },
          dueDate: { gte: today, lte: in3 },
        },
        include: {
          lessee: { select: { name: true, companyName: true, mobile: true, email: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 20,
      }),
      this.prisma.workspaceInvoice.count({
        where: { tenantId, status: 'PARTIAL' },
      }),
    ]);

    const mapInv = (i: typeof overdue[0]) => ({
      id: i.id,
      invoiceNo: i.invoiceNo,
      billingMonth: i.billingMonth,
      dueDate: i.dueDate,
      total: Number(i.total),
      balanceDue: Number(i.balanceDue),
      lesseeName: i.lessee.companyName || i.lessee.name,
      lesseeMobile: i.lessee.mobile,
      lesseeEmail: i.lessee.email,
      unitNo: i.unitNo,
    });

    return {
      overdue: overdue.map(mapInv),
      dueSoon: dueSoon.map(mapInv),
      counts: {
        overdue: overdue.length,
        dueSoon: dueSoon.length,
        partial,
      },
    };
  }

  async getInvoicePrintHtml(
    tenantId: string,
    id: string,
    format: 'B2B' | 'B2C' = 'B2B',
    opts?: { autoPrint?: boolean },
  ) {
    const [{ invoice }, settings] = await Promise.all([
      this.getInvoice(tenantId, id),
      this.prisma.workspaceSettings.findUnique({ where: { tenantId } }),
    ]);
    const inv = invoice as Record<string, unknown>;
    const lessee = inv.lessee as Record<string, unknown> | undefined;
    const bankFallback = {
      bankName: settings?.bankName,
      bankAccountNo: settings?.bankAccountNo,
      bankIfsc: settings?.bankIfsc,
      bankBranch: settings?.bankBranch,
      upiId: settings?.upiId,
      accountHolder: settings?.legalName ?? settings?.propertyName,
    };
    const bank = resolveBankForLessor({
      lessorGstin: inv.lessorGstin as string | null,
      lessorLegalName: inv.lessorName as string,
      primaryGstin: settings?.gstin,
      registrations: settings?.gstRegistrations as GstRegistration[] | null,
      fallback: bankFallback,
    });
    const signatory = resolveSignatoryForLessor({
      lessorGstin: inv.lessorGstin as string | null,
      lessorLegalName: inv.lessorName as string,
      primaryGstin: settings?.gstin,
      registrations: settings?.gstRegistrations as GstRegistration[] | null,
      fallback: {
        signatureUrl: settings?.invoiceSignatureUrl,
        stampUrl: settings?.invoiceStampUrl,
        authorizedSignatoryName: settings?.authorizedSignatoryName,
      },
    });
  const printData = {
      ...inv,
      lessorBrandName: settings?.propertyName,
      lesseeTradeName: lessee?.name as string | undefined,
      propertyCity: settings?.city,
    };
    return {
      html: buildWorkspaceInvoicePrintHtml(
        printData as Parameters<typeof buildWorkspaceInvoicePrintHtml>[0],
        format,
        settings
          ? {
              logoUrl: settings.logoUrl,
              primaryColor: settings.primaryColor,
              accentColor: settings.accentColor,
              phone: settings.phone,
              email: settings.email,
              bankName: bank.bankName,
              bankAccountNo: bank.bankAccountNo,
              bankIfsc: bank.bankIfsc,
              bankBranch: bank.bankBranch,
              upiId: bank.upiId,
              bankAccountHolder: bank.accountHolder,
              invoiceFooterNote: settings.invoiceFooterNote,
              invoiceTermsNote: settings.invoiceTermsNote,
              signatureUrl: signatory.signatureUrl,
              stampUrl: signatory.stampUrl,
              authorizedSignatoryName: signatory.authorizedSignatoryName,
              autoPrint: opts?.autoPrint,
            }
          : undefined,
      ),
    };
  }

  signPublicInvoicePrintUrl(invoiceId: string, tenantId: string) {
    const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const secret = derivedSecret('workspace-invoice-print', ['WORKSPACE_PRINT_SECRET', 'JWT_SECRET']);
    const sig = createHmac('sha256', secret)
      .update(`${invoiceId}:${tenantId}:${exp}`)
      .digest('hex');
    const apiBase =
      this.config.get<string>('API_PUBLIC_URL')?.trim() ||
      this.config.get<string>('WEB_URL')?.trim() ||
      'http://localhost:3001';
    const url = `${apiBase.replace(/\/$/, '')}/api/v1/workspace/public/invoice-print/${invoiceId}?exp=${exp}&sig=${sig}`;
    return { url, exp, sig };
  }

  async getPublicInvoicePrintHtml(
    invoiceId: string,
    exp: number,
    sig: string,
    format: 'B2B' | 'B2C' = 'B2B',
  ) {
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId },
      select: { tenantId: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    const payload = `${invoiceId}:${invoice.tenantId}:${exp}`;
    const secrets = [derivedSecret('workspace-invoice-print', ['WORKSPACE_PRINT_SECRET', 'JWT_SECRET'])];
    if (legacySignaturesAccepted()) secrets.push(LEGACY_SIGNING_SECRETS.workspacePrint);
    const valid = secrets.some((secret) =>
      safeEqualHex(sig, createHmac('sha256', secret).update(payload).digest('hex')),
    );
    if (!valid || Date.now() > exp) {
      throw new BadRequestException('Invalid or expired invoice link');
    }
    const { html } = await this.getInvoicePrintHtml(
      invoice.tenantId,
      invoiceId,
      format,
      { autoPrint: false },
    );
    return html;
  }

  private resolveEmailConfig(
    settings: Parameters<EmailService['buildWorkspaceEmailConfig']>[0],
  ) {
    return this.email.buildWorkspaceEmailConfig(settings);
  }

  async sendTestEmail(tenantId: string, to?: string) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Workspace not provisioned');

    const mailCfg = this.resolveEmailConfig(settings);
    if (!mailCfg) {
      throw new BadRequestException(
        'Enable email in Settings → Email. Use Resend API key (recommended on VPS) or GoDaddy SMTP user + password.',
      );
    }

    const recipient = to?.trim() || settings.email?.trim();
    if (!recipient) {
      throw new BadRequestException('Set property billing email or provide a test recipient');
    }

    await this.email.verifyConfig(mailCfg);
    const providerLabel =
      mailCfg.provider === 'resend'
        ? 'Resend API (HTTPS)'
        : `SMTP (${mailCfg.smtp?.host ?? 'smtpout.secureserver.net'})`;
    const sent = await this.email.sendWorkspaceEmail(mailCfg, {
      to: recipient,
      subject: `Test email — ${settings.propertyName}`,
      html: `
        <div style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">
          <p>Hi,</p>
          <p>Email is configured correctly for <strong>${settings.propertyName}</strong>.</p>
          <p>You can send rent invoices and payment reminders from <strong>Billing</strong>.</p>
          <p style="color:#64748b;font-size:13px">Sent via ${providerLabel}</p>
        </div>
      `,
      text: `Email test OK for ${settings.propertyName}.`,
    });

    return {
      sent: true,
      to: recipient,
      from: mailCfg.from,
      replyTo: mailCfg.replyTo,
      messageId: sent.messageId,
      provider: sent.provider,
    };
  }

  async sendInvoiceEmail(
    tenantId: string,
    invoiceId: string,
    opts?: { email?: string },
  ) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Workspace not provisioned');

    const mailCfg = this.resolveEmailConfig(settings);
    if (!mailCfg) {
      throw new BadRequestException(
        'Enable email — Resend API key or GoDaddy SMTP in Settings → Email',
      );
    }

    const { invoice } = await this.getInvoice(tenantId, invoiceId);
    const inv = invoice as Record<string, unknown>;
    const lessee = await this.prisma.workspaceLessee.findFirst({
      where: { id: String(inv.lesseeId), tenantId },
      select: { email: true },
    });
    const to = opts?.email?.trim() || lessee?.email?.trim();
    if (!to) throw new BadRequestException('Tenant email not set — add on Tenants page');

    const kind = inv.invoiceKind === 'B2B' ? 'B2B' : 'B2C';
    const { html: invoiceHtml } = await this.getInvoicePrintHtml(tenantId, invoiceId, kind);
    const total = Math.round(Number(inv.total));
    const dueStr = new Date(String(inv.dueDate)).toLocaleDateString('en-IN');

    const bodyHtml = `
      <div style="font-family:system-ui,sans-serif;color:#0f172a">
        <p>Hi ${inv.lesseeName},</p>
        <p>Your rent invoice <strong>${inv.invoiceNo}</strong> for <strong>${inv.billingMonth}</strong> from ${settings.propertyName} is below.</p>
        <p>Amount: <strong>₹${total}</strong> · Due: <strong>${dueStr}</strong> · Unit: ${inv.unitNo ?? '-'}</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0"/>
        ${invoiceHtml}
      </div>
    `;

    const sent = await this.email.sendWorkspaceEmail(mailCfg, {
      to,
      subject: `${settings.propertyName} — Invoice ${inv.invoiceNo} (${inv.billingMonth})`,
      html: bodyHtml,
      text: `Invoice ${inv.invoiceNo} from ${settings.propertyName}. Amount ₹${total}. Due ${dueStr}.`,
    });

    return { sent: true, to, messageId: sent.messageId, provider: sent.provider };
  }

  async sendInvoiceWhatsApp(
    tenantId: string,
    invoiceId: string,
    opts?: {
      mobile?: string;
      mode?: 'template' | 'message' | 'pdf' | 'both';
      message?: string;
    },
  ) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Workspace not provisioned');

    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const mobile = opts?.mobile ?? invoice.lesseeMobile;
    if (!mobile) throw new BadRequestException('Lessee mobile not set');
    const dueStr = invoice.dueDate.toLocaleDateString('en-IN');
    const monthLabel = invoice.billingMonth;
    const fallback = `Hi ${invoice.lesseeName}, rent invoice ${invoice.invoiceNo} from ${settings.propertyName} for ${monthLabel}. Amount: ₹${Math.round(Number(invoice.total))}. Due: ${dueStr}. Unit: ${invoice.unitNo ?? '-'}.`;
    const mode = opts?.mode ?? 'template';
    const customMessage = opts?.message?.trim();
    const { url: printUrl } = this.signPublicInvoicePrintUrl(invoiceId, tenantId);
    const pdfLine = `View / print invoice: ${printUrl}`;

    const creds = await this.whatsapp.resolveWorkspaceCreds(tenantId);
    if (!creds) {
      const text =
        mode === 'pdf' || mode === 'both'
          ? `${customMessage || fallback}\n\n${pdfLine}`
          : customMessage || fallback;
      return this.whatsapp.waMeLink(mobile, text);
    }

    const results: Array<Record<string, unknown>> = [];

    if (mode === 'message' || mode === 'pdf') {
      const text =
        mode === 'pdf'
          ? `${customMessage || fallback}\n\n${pdfLine}`
          : customMessage || fallback;
      try {
        const sent = await this.whatsapp.sendTextMessage({
          creds,
          to: mobile,
          text,
          previewUrl: mode === 'pdf',
        });
        results.push({ kind: 'text', ...sent });
      } catch (e) {
        return this.whatsapp.waMeLink(mobile, text);
      }
      return { sent: true, mode, results, printUrl };
    }

    if (mode === 'template' || mode === 'both') {
      const templateResult = await this.whatsapp.sendTemplateMessage({
        creds,
        to: mobile,
        key: 'rent_invoice',
        params: [
          invoice.lesseeName,
          invoice.invoiceNo,
          settings.propertyName,
          monthLabel,
          String(Math.round(Number(invoice.total))),
          dueStr,
          invoice.unitNo ?? '-',
        ],
        fallbackText: fallback,
      });
      results.push({ kind: 'template', ...templateResult });
    }

    if (mode === 'both') {
      const linkText = `${customMessage || 'Invoice PDF / print link'}\n${printUrl}`;
      try {
        const sent = await this.whatsapp.sendTextMessage({
          creds,
          to: mobile,
          text: linkText,
          previewUrl: true,
        });
        results.push({ kind: 'link', ...sent });
      } catch {
        results.push({ kind: 'link', skipped: true, printUrl });
      }
    }

    return { sent: true, mode, results, printUrl };
  }

  async sendDueReminders(tenantId: string, opts?: { overdueOnly?: boolean }) {
    const alerts = await this.getPendingAlerts(tenantId);
    const targets = opts?.overdueOnly
      ? alerts.overdue
      : [...alerts.overdue, ...alerts.dueSoon];

    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Workspace not provisioned');

    const mailCfg = this.resolveEmailConfig(settings);
    const emailResults: Array<{
      invoiceNo: string;
      sent: boolean;
      to?: string;
      messageId?: string;
      error?: string;
    }> = [];

    if (mailCfg) {
      for (const inv of targets) {
        const email = inv.lesseeEmail?.trim();
        if (!email) continue;
        const dueStr = new Date(String(inv.dueDate)).toLocaleDateString('en-IN');
        try {
          const sent = await this.email.sendWorkspaceEmail(mailCfg, {
            to: email,
            subject: `Payment reminder — ${inv.invoiceNo} · ${settings.propertyName}`,
            html: `
              <div style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">
                <p>Hi ${inv.lesseeName},</p>
                <p>Reminder: invoice <strong>${inv.invoiceNo}</strong> from ${settings.propertyName} has an outstanding balance of <strong>₹${Math.round(inv.balanceDue)}</strong>.</p>
                <p>Due date: <strong>${dueStr}</strong> · Unit: ${inv.unitNo ?? '-'} · Month: ${inv.billingMonth}</p>
                <p>Please arrange payment or contact us if you have already paid.</p>
                <p>— ${settings.propertyName}<br/>
                ${settings.phone ? `Phone: ${settings.phone}<br/>` : ''}
                ${settings.email ? `Email: ${settings.email}` : ''}</p>
              </div>
            `,
            text: `Reminder: invoice ${inv.invoiceNo} — balance ₹${Math.round(inv.balanceDue)} due ${dueStr}.`,
          });
          emailResults.push({
            invoiceNo: inv.invoiceNo,
            sent: true,
            to: email,
            messageId: sent.messageId,
          });
        } catch (e) {
          emailResults.push({
            invoiceNo: inv.invoiceNo,
            sent: false,
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }
    }

    const whatsappResults: Array<{ invoiceNo: string; result: unknown }> = [];

    if (settings.whatsappEnabled) {
      const creds = await this.whatsapp.resolveWorkspaceCreds(tenantId);

      for (const inv of targets) {
        if (!inv.lesseeMobile) continue;
        const fallback = `Hi ${inv.lesseeName}, reminder: invoice ${inv.invoiceNo} from ${settings.propertyName} — ₹${Math.round(inv.balanceDue)} due on ${new Date(String(inv.dueDate)).toLocaleDateString('en-IN')}. Unit: ${inv.unitNo ?? '-'}.`;

        if (!creds) {
          whatsappResults.push({
            invoiceNo: inv.invoiceNo,
            result: this.whatsapp.waMeLink(inv.lesseeMobile, fallback),
          });
          continue;
        }

        const sent = await this.whatsapp.sendTemplateMessage({
          creds,
          to: inv.lesseeMobile,
          key: 'rent_due_reminder',
          params: [
            inv.lesseeName,
            inv.invoiceNo,
            settings.propertyName,
            String(Math.round(inv.total)),
            new Date(String(inv.dueDate)).toLocaleDateString('en-IN'),
            String(Math.round(inv.balanceDue)),
            inv.unitNo ?? '-',
          ],
          fallbackText: fallback,
        });
        whatsappResults.push({ invoiceNo: inv.invoiceNo, result: sent });
      }
    }

    const emailSent = emailResults.filter((r) => r.sent).length;
    const waSent = whatsappResults.filter(
      (r) => (r.result as { sent?: boolean }).sent !== false,
    ).length;

    if (!mailCfg && !settings.whatsappEnabled) {
      return {
        sent: 0,
        skipped: targets.length,
        message: 'Enable email or WhatsApp in Settings',
        email: { sent: 0, total: 0, results: [] },
        whatsapp: { sent: 0, total: 0, results: [] },
      };
    }

    return {
      sent: emailSent + waSent,
      total: emailResults.length + whatsappResults.length,
      email: {
        sent: emailSent,
        total: emailResults.length,
        results: emailResults,
      },
      whatsapp: {
        sent: waSent,
        total: whatsappResults.length,
        results: whatsappResults,
      },
    };
  }

  private async createInvoiceFromLease(
    tenantId: string,
    ctx: {
      lease: {
        id: string;
        leaseNo: string;
        areaSft: { toString(): string };
        rentBillingMode?: 'PER_SFT' | 'MONTHLY_FLAT';
        rentPerSft: { toString(): string };
        rentMonthlyLumpsum?: { toString(): string };
        billingGstin?: string | null;
        maintenanceMode: 'PER_SFT' | 'LUMPSUM';
        maintenancePerSft: { toString(): string };
        maintenanceLumpsum: { toString(): string };
        powerBillingMode: 'PER_UNIT' | 'MONTHLY_FLAT';
        powerUnitRate: { toString(): string };
        powerMonthlyFlat: { toString(): string };
      };
      lessee: {
        id: string;
        lesseeType: 'B2B' | 'B2C';
        name: string;
        companyName: string | null;
        gstin: string | null;
        pan: string | null;
        billingAddress: string | null;
        state: string | null;
        mobile: string;
      };
      unit: { unitNo: string; gstPercentOverride?: { toString(): string } | null; billingGstin?: string | null };
      buildingName: string;
      billingMonth: string;
      periodFrom: Date;
      periodTo: Date;
      dueDate: Date;
      settings: {
        propertyName: string;
        gstin: string | null;
        legalName?: string | null;
        gstRegistrations?: unknown;
        address: string | null;
        state: string | null;
        invoicePrefix: string;
        defaultGstPercent?: { toString(): string };
        rentGstPercent?: { toString(): string } | null;
        maintenanceGstPercent?: { toString(): string } | null;
        powerGstPercent?: { toString(): string };
      };
      powerUnits?: number;
      issueNow: boolean;
      invoiceCategory?: WorkspaceInvoiceCategory;
      includeLineTypes?: Array<'RENT' | 'MAINTENANCE' | 'POWER'>;
    },
  ) {
    const interState = isInterState(ctx.settings.state, ctx.lessee.state);
    const gst = gstPolicyFromSettings(
      ctx.settings,
      ctx.unit.gstPercentOverride,
    );
    const lineInputs = buildLeaseInvoiceLines(
      {
        areaSft: Number(ctx.lease.areaSft),
        rentBillingMode: ctx.lease.rentBillingMode,
        rentPerSft: Number(ctx.lease.rentPerSft),
        rentMonthlyLumpsum: Number(ctx.lease.rentMonthlyLumpsum ?? 0),
        maintenanceMode: ctx.lease.maintenanceMode,
        maintenancePerSft: Number(ctx.lease.maintenancePerSft),
        maintenanceLumpsum: Number(ctx.lease.maintenanceLumpsum),
        powerBillingMode: ctx.lease.powerBillingMode,
        powerUnitRate: Number(ctx.lease.powerUnitRate),
        powerMonthlyFlat: Number(ctx.lease.powerMonthlyFlat),
      },
      ctx.unit.unitNo,
      ctx.billingMonth,
      ctx.powerUnits,
      gst,
      ctx.includeLineTypes,
    );

    if (lineInputs.length === 0) {
      throw new BadRequestException('No billable lines for this lease');
    }

    const gstExempt = isUnregisteredGstLessee(ctx.lessee);

    const computed = lineInputs.map((line) => {
      const taxable = round2(line.quantity * line.unitPrice);
      const gstPercent = gstExempt ? 0 : line.gstPercent;
      const tax = computeLineTax(taxable, gstPercent, interState);
      return { ...line, gstPercent, taxable, ...tax };
    });

    const subtotal = round2(computed.reduce((s, l) => s + l.taxable, 0));
    const cgstAmount = round2(computed.reduce((s, l) => s + l.cgst, 0));
    const sgstAmount = round2(computed.reduce((s, l) => s + l.sgst, 0));
    const igstAmount = round2(computed.reduce((s, l) => s + l.igst, 0));
    const total = round2(subtotal + cgstAmount + sgstAmount + igstAmount);

    const billingGstin = ctx.lease.billingGstin ?? ctx.unit.billingGstin;
    const invoiceNo = await this.nextInvoiceNoForBillingGstin(
      tenantId,
      ctx.settings,
      billingGstin,
    );

    const lesseeDisplay =
      ctx.lessee.companyName && ctx.lessee.lesseeType === 'B2B'
        ? ctx.lessee.companyName
        : ctx.lessee.name;

    const lessorParty = resolveLessorBillingParty({
      displayName: ctx.settings.propertyName,
      primaryGstin: ctx.settings.gstin,
      primaryLegalName: ctx.settings.legalName,
      registrations: ctx.settings.gstRegistrations as Array<{
        state: string;
        gstin: string;
        legalName?: string;
      }> | null,
      propertyState: ctx.settings.state,
      lesseeState: ctx.lessee.state,
      unitBillingGstin: ctx.lease.billingGstin ?? ctx.unit.billingGstin,
    });

    const invoice = await this.prisma.workspaceInvoice.create({
      data: {
        tenantId,
        invoiceNo,
        leaseId: ctx.lease.id,
        lesseeId: ctx.lessee.id,
        billingMonth: ctx.billingMonth,
        invoiceCategory: ctx.invoiceCategory ?? 'LEASE',
        periodFrom: ctx.periodFrom,
        periodTo: ctx.periodTo,
        invoiceKind: ctx.lessee.lesseeType,
        status: ctx.issueNow ? 'ISSUED' : 'DRAFT',
        dueDate: ctx.dueDate,
        lessorName: lessorParty.legalName,
        lessorGstin: lessorParty.gstin,
        lessorAddress: ctx.settings.address,
        lessorState: ctx.settings.state,
        lesseeName: lesseeDisplay,
        lesseeGstin: ctx.lessee.gstin,
        lesseePan: ctx.lessee.pan,
        lesseeAddress: ctx.lessee.billingAddress,
        lesseeState: ctx.lessee.state,
        lesseeMobile: ctx.lessee.mobile,
        placeOfSupply: ctx.lessee.state ?? ctx.settings.state,
        subtotal,
        taxableAmount: subtotal,
        cgstAmount,
        sgstAmount,
        igstAmount,
        total,
        amountPaid: 0,
        balanceDue: total,
        unitNo: ctx.unit.unitNo,
        buildingName: ctx.buildingName,
        gstExempt,
        issuedAt: ctx.issueNow ? new Date() : null,
        lines: {
          create: computed.map((l) => ({
            lineType: l.lineType,
            description: l.description,
            sacCode: l.sacCode,
            quantity: l.quantity,
            unitLabel: l.unitLabel,
            unitPrice: l.unitPrice,
            gstPercent: l.gstPercent,
            taxable: l.taxable,
            cgst: l.cgst,
            sgst: l.sgst,
            igst: l.igst,
            lineTotal: l.lineTotal,
          })),
        },
      },
      include: { lines: true, lessee: true, lease: true },
    });

    return {
      invoiceNo,
      invoice: serializeInvoice(invoice as unknown as Record<string, unknown>),
    };
  }

  /** Add or replace electricity line on an issued invoice (meter reading optional at generate time). */
  async addPowerReadingToInvoice(
    tenantId: string,
    invoiceId: string,
    dto: AddPowerReadingDto,
  ) {
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: {
        lines: true,
        lease: true,
        lessee: true,
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (invoice.lease.powerBillingMode !== 'PER_UNIT') {
      throw new BadRequestException('This lease is not billed per meter reading');
    }

    if (dto.closingReading < dto.openingReading) {
      throw new BadRequestException('Closing reading must be ≥ opening reading');
    }

    const powerUnits = round2(dto.closingReading - dto.openingReading);
    if (powerUnits <= 0) {
      throw new BadRequestException('Units consumed must be greater than zero');
    }

    const unit = await this.prisma.workspaceUnit.findFirst({
      where: { id: invoice.lease.unitId, tenantId },
    });
    if (!unit) throw new NotFoundException('Unit not found');

    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new BadRequestException('Workspace not provisioned');

    const interState = isInterState(settings.state, invoice.lessee.state);
    const gst = gstPolicyFromSettings(settings, unit.gstPercentOverride);
    const powerLines = buildLeaseInvoiceLines(
      {
        areaSft: Number(invoice.lease.areaSft),
        rentBillingMode: invoice.lease.rentBillingMode,
        rentPerSft: Number(invoice.lease.rentPerSft),
        rentMonthlyLumpsum: Number(invoice.lease.rentMonthlyLumpsum ?? 0),
        maintenanceMode: invoice.lease.maintenanceMode,
        maintenancePerSft: Number(invoice.lease.maintenancePerSft),
        maintenanceLumpsum: Number(invoice.lease.maintenanceLumpsum),
        powerBillingMode: invoice.lease.powerBillingMode,
        powerUnitRate: Number(invoice.lease.powerUnitRate),
        powerMonthlyFlat: Number(invoice.lease.powerMonthlyFlat),
      },
      unit.unitNo,
      invoice.billingMonth,
      powerUnits,
      gst,
    ).filter((l) => l.lineType === 'POWER');

    if (!powerLines.length) {
      throw new BadRequestException('Could not compute power line for this lease');
    }

    const powerInput = powerLines[0];
    const taxable = round2(powerInput.quantity * powerInput.unitPrice);
    const tax = computeLineTax(taxable, powerInput.gstPercent, interState);
    const powerComputed = { ...powerInput, taxable, ...tax };

    const existingPower = invoice.lines.find((l) => l.lineType === 'POWER');
    if (existingPower) {
      await this.prisma.workspaceInvoiceLine.delete({ where: { id: existingPower.id } });
    }

    await this.prisma.workspaceInvoiceLine.create({
      data: {
        invoiceId: invoice.id,
        lineType: powerComputed.lineType,
        description: powerComputed.description,
        sacCode: powerComputed.sacCode,
        quantity: powerComputed.quantity,
        unitLabel: powerComputed.unitLabel,
        unitPrice: powerComputed.unitPrice,
        gstPercent: powerComputed.gstPercent,
        taxable: powerComputed.taxable,
        cgst: powerComputed.cgst,
        sgst: powerComputed.sgst,
        igst: powerComputed.igst,
        lineTotal: powerComputed.lineTotal,
      },
    });

    const allLines = await this.prisma.workspaceInvoiceLine.findMany({
      where: { invoiceId: invoice.id },
    });

    const subtotal = round2(allLines.reduce((s, l) => s + Number(l.taxable), 0));
    const cgstAmount = round2(allLines.reduce((s, l) => s + Number(l.cgst), 0));
    const sgstAmount = round2(allLines.reduce((s, l) => s + Number(l.sgst), 0));
    const igstAmount = round2(allLines.reduce((s, l) => s + Number(l.igst), 0));
    const total = round2(subtotal + cgstAmount + sgstAmount + igstAmount);
    const balanceDue = round2(total - Number(invoice.amountPaid));

    const updated = await this.prisma.workspaceInvoice.update({
      where: { id: invoice.id },
      data: {
        subtotal,
        taxableAmount: subtotal,
        cgstAmount,
        sgstAmount,
        igstAmount,
        total,
        balanceDue,
        status:
          balanceDue <= 0 && Number(invoice.amountPaid) > 0
            ? 'PAID'
            : Number(invoice.amountPaid) > 0
              ? 'PARTIAL'
              : invoice.status,
      },
      include: { lines: true, lessee: true, lease: true },
    });

    await this.prisma.workspaceUnit.update({
      where: { id: unit.id },
      data: { meterLastClosingReading: dto.closingReading },
    });

    return {
      powerUnits,
      invoice: serializeInvoice(updated as unknown as Record<string, unknown>),
    };
  }

  async updateInvoice(
    tenantId: string,
    invoiceId: string,
    dto: UpdateWorkspaceInvoiceDto,
  ) {
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'VOID') {
      throw new BadRequestException('Cannot edit a void invoice');
    }

    let dueDate = invoice.dueDate;
    if (dto.dueDate) {
      dueDate = new Date(dto.dueDate);
      if (Number.isNaN(dueDate.getTime())) {
        throw new BadRequestException('Invalid due date');
      }
    }

    const updated = await this.prisma.workspaceInvoice.update({
      where: { id: invoiceId },
      data: {
        dueDate,
        notes: dto.notes !== undefined ? dto.notes : invoice.notes,
        lesseeMobile: dto.lesseeMobile?.trim() || invoice.lesseeMobile,
        lesseeAddress: dto.lesseeAddress?.trim() || invoice.lesseeAddress,
      },
      include: { lines: true, lessee: true, lease: true, payments: true },
    });

    await this.refreshOverdueStatuses(tenantId);

    return {
      invoice: serializeInvoice(updated as unknown as Record<string, unknown>),
    };
  }

  async regenerateInvoice(
    tenantId: string,
    invoiceId: string,
    dto?: RegenerateWorkspaceInvoiceDto,
  ) {
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: {
        lines: true,
        payments: true,
        lease: true,
        lessee: true,
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'VOID') {
      throw new BadRequestException('Cannot regenerate a void invoice');
    }
    if (Number(invoice.amountPaid) > 0 || invoice.payments.length > 0) {
      throw new BadRequestException(
        'Invoice has payments — void or adjust payments before regenerating',
      );
    }

    const unit = await this.prisma.workspaceUnit.findFirst({
      where: { id: invoice.lease.unitId, tenantId },
      include: { building: true },
    });
    if (!unit) throw new NotFoundException('Unit not found');

    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new BadRequestException('Workspace not provisioned');

    let powerUnits = dto?.powerUnits;
    if (
      invoice.invoiceCategory === 'POWER' &&
      dto?.closingReading != null &&
      dto?.openingReading != null
    ) {
      powerUnits = round2(dto.closingReading - dto.openingReading);
    }
    if (invoice.invoiceCategory === 'POWER' && powerUnits == null) {
      const powerLine = invoice.lines.find((l) => l.lineType === 'POWER');
      if (powerLine) powerUnits = Number(powerLine.quantity);
    }

    const includeLineTypes = lineTypesForInvoiceCategory(invoice.invoiceCategory);
    const interState = isInterState(settings.state, invoice.lessee.state);
    const gst = gstPolicyFromSettings(settings, unit.gstPercentOverride);
    const gstExempt = isUnregisteredGstLessee(invoice.lessee);

    const lineInputs = buildLeaseInvoiceLines(
      {
        areaSft: Number(invoice.lease.areaSft),
        rentBillingMode: invoice.lease.rentBillingMode,
        rentPerSft: Number(invoice.lease.rentPerSft),
        rentMonthlyLumpsum: Number(invoice.lease.rentMonthlyLumpsum ?? 0),
        maintenanceMode: invoice.lease.maintenanceMode,
        maintenancePerSft: Number(invoice.lease.maintenancePerSft),
        maintenanceLumpsum: Number(invoice.lease.maintenanceLumpsum),
        powerBillingMode: invoice.lease.powerBillingMode,
        powerUnitRate: Number(invoice.lease.powerUnitRate),
        powerMonthlyFlat: Number(invoice.lease.powerMonthlyFlat),
      },
      unit.unitNo,
      invoice.billingMonth,
      powerUnits,
      gst,
      includeLineTypes,
    );

    if (lineInputs.length === 0) {
      throw new BadRequestException('No billable lines for this lease / category');
    }

    const computed = lineInputs.map((line) => {
      const taxable = round2(line.quantity * line.unitPrice);
      const gstPercent = gstExempt ? 0 : line.gstPercent;
      const tax = computeLineTax(taxable, gstPercent, interState);
      return { ...line, gstPercent, taxable, ...tax };
    });

    const subtotal = round2(computed.reduce((s, l) => s + l.taxable, 0));
    const cgstAmount = round2(computed.reduce((s, l) => s + l.cgst, 0));
    const sgstAmount = round2(computed.reduce((s, l) => s + l.sgst, 0));
    const igstAmount = round2(computed.reduce((s, l) => s + l.igst, 0));
    const total = round2(subtotal + cgstAmount + sgstAmount + igstAmount);

    await this.prisma.$transaction([
      this.prisma.workspaceInvoiceLine.deleteMany({ where: { invoiceId } }),
      this.prisma.workspaceInvoiceLine.createMany({
        data: computed.map((l) => ({
          invoiceId,
          lineType: l.lineType,
          description: l.description,
          sacCode: l.sacCode,
          quantity: l.quantity,
          unitLabel: l.unitLabel,
          unitPrice: l.unitPrice,
          gstPercent: l.gstPercent,
          taxable: l.taxable,
          cgst: l.cgst,
          sgst: l.sgst,
          igst: l.igst,
          lineTotal: l.lineTotal,
        })),
      }),
      this.prisma.workspaceInvoice.update({
        where: { id: invoiceId },
        data: {
          gstExempt,
          subtotal,
          taxableAmount: subtotal,
          cgstAmount,
          sgstAmount,
          igstAmount,
          total,
          amountPaid: 0,
          balanceDue: total,
          status: invoice.status === 'DRAFT' ? 'DRAFT' : 'ISSUED',
          issuedAt: invoice.issuedAt ?? new Date(),
        },
      }),
    ]);

    if (
      dto?.closingReading != null &&
      invoice.lease.powerBillingMode === 'PER_UNIT'
    ) {
      await this.prisma.workspaceUnit.update({
        where: { id: unit.id },
        data: { meterLastClosingReading: dto.closingReading },
      });
    }

    const updated = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: { lines: true, lessee: true, lease: true },
    });

    return {
      invoiceNo: updated!.invoiceNo,
      invoice: serializeInvoice(updated as unknown as Record<string, unknown>),
      message: 'Invoice regenerated from current lease tariffs',
    };
  }

  async voidInvoice(tenantId: string, invoiceId: string, reason?: string) {
    const invoice = await this.prisma.workspaceInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: { payments: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'VOID') {
      throw new BadRequestException('Invoice is already cancelled');
    }
    if (invoice.payments.length > 0 || Number(invoice.amountPaid) > 0) {
      throw new BadRequestException(
        'Invoice has payments — remove payments before cancelling',
      );
    }

    const reasonNote = reason?.trim();
    const notes = reasonNote
      ? [invoice.notes?.trim(), `[Cancelled] ${reasonNote}`].filter(Boolean).join('\n')
      : invoice.notes;

    const updated = await this.prisma.workspaceInvoice.update({
      where: { id: invoiceId },
      data: {
        status: 'VOID',
        balanceDue: 0,
        notes,
      },
      include: { lines: true, lessee: true, lease: true, payments: true },
    });

    await this.refreshOverdueStatuses(tenantId);

    return {
      invoice: serializeInvoice(updated as unknown as Record<string, unknown>),
      message: 'Invoice cancelled',
    };
  }

  private async nextInvoiceNoForBillingGstin(
    tenantId: string,
    settings: {
      invoicePrefix: string;
      gstin: string | null;
      gstRegistrations?: unknown;
    },
    billingGstin?: string | null,
  ): Promise<string> {
    const prefix = resolveInvoicePrefix({
      defaultPrefix: settings.invoicePrefix,
      primaryGstin: settings.gstin,
      registrations: settings.gstRegistrations as GstRegistration[] | null,
      unitBillingGstin: billingGstin,
    });
    const year = new Date().getFullYear();
    const count = await this.prisma.workspaceInvoice.count({
      where: {
        tenantId,
        invoiceNo: { startsWith: `${prefix}-INV-${year}-` },
      },
    });
    return nextInvoiceNo(prefix, count);
  }

  private async refreshOverdueStatuses(tenantId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    await this.prisma.workspaceInvoice.updateMany({
      where: {
        tenantId,
        status: { in: ['ISSUED', 'PARTIAL'] },
        dueDate: { lt: today },
        balanceDue: { gt: 0 },
      },
      data: { status: 'OVERDUE' },
    });
  }
}

function safeEqualHex(a: string | undefined, b: string): boolean {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
