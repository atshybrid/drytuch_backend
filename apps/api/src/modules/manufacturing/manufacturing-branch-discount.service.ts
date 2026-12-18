import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@gumasta/database';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  addIstCalendarDays,
  businessDateFromDb,
  istCalendarDate,
  parseIstCalendarDate,
  retailSaleCalendarDay,
} from './manufacturing-date.util';

function normalizeMobile(m?: string | null) {
  const d = String(m ?? '').replace(/\D/g, '').slice(-10);
  return d.length === 10 ? d : '';
}

function generateCode() {
  return randomBytes(4).toString('hex').toUpperCase();
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class ManufacturingBranchDiscountService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveEmployeeIdForUser(tenantId: string, userId: string) {
    const emp = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      select: { id: true },
    });
    return emp?.id ?? null;
  }

  private parseDiscountFields(row: {
    discountPercent: Prisma.Decimal;
    discountAmount: Prisma.Decimal | null;
  }) {
    const flat = row.discountAmount != null ? Number(row.discountAmount) : 0;
    const pct = Number(row.discountPercent);
    if (flat > 0) {
      return { discountPercent: 0, discountAmount: round2(flat) };
    }
    return { discountPercent: pct, discountAmount: 0 };
  }

  /** Partner mobile when sale desk sends partnerId only (POS / branch sale). */
  private async resolveSaleCustomerMobile(
    tenantId: string,
    partnerId?: string,
    customerMobile?: string,
  ): Promise<string> {
    let mobile = normalizeMobile(customerMobile);
    if (mobile) return mobile;
    const pid = partnerId?.trim();
    if (!pid) return '';
    const partner = await this.prisma.businessPartner.findFirst({
      where: { tenantId, id: pid },
      select: { mobile: true },
    });
    return normalizeMobile(partner?.mobile);
  }

  private saleCustomerReady(opts: {
    walkIn?: boolean;
    partnerId?: string;
    customerMobile?: string;
  }) {
    if (opts.walkIn === true) return false;
    const mobile = normalizeMobile(opts.customerMobile);
    return mobile.length === 10;
  }

  /** Sale desk: employee codes (not on walk-in) + customer codes matching selected partner/mobile. */
  async listForSaleDesk(
    tenantId: string,
    branchId: string,
    actorUserId: string,
    opts: {
      partnerId?: string;
      customerMobile?: string;
      walkIn?: boolean;
      permissions?: string[];
    },
  ) {
    const walkIn = opts.walkIn === true;
    const partnerId = opts.partnerId?.trim() || undefined;
    const mobile = await this.resolveSaleCustomerMobile(
      tenantId,
      partnerId,
      opts.customerMobile,
    );
    const customerReady = this.saleCustomerReady({
      walkIn,
      partnerId,
      customerMobile: mobile,
    });
    const branchOr = [{ retailBranchId: null }, { retailBranchId: branchId }] as const;

    type DeskCode = {
      id: string;
      code: string;
      discountPercent: number;
      discountAmount: number;
      customerName?: string | null;
      employeeName?: string | null;
      notes?: string | null;
      usesRemaining: number;
      kind: 'employee' | 'customer';
    };

    const mapRow = (
      r: {
        id: string;
        code: string;
        discountPercent: Prisma.Decimal;
        discountAmount: Prisma.Decimal | null;
        customerName: string | null;
        notes: string | null;
        maxUses: number;
        useCount: number;
      },
      kind: 'employee' | 'customer',
      employeeName?: string | null,
    ): DeskCode => {
      const parsed = this.parseDiscountFields(r);
      return {
        id: r.id,
        code: r.code,
        discountPercent: parsed.discountPercent,
        discountAmount: parsed.discountAmount,
        customerName: r.customerName,
        employeeName: employeeName ?? null,
        notes: r.notes,
        usesRemaining: r.maxUses - r.useCount,
        kind,
      };
    };

    const byId = new Map<string, DeskCode>();
    const actorEmployeeId = customerReady
      ? await this.resolveEmployeeIdForUser(tenantId, actorUserId)
      : null;

    const attachEmployeeNames = async (
      rows: Array<{ id: string; employeeId: string | null } & Parameters<typeof mapRow>[0]>,
      kind: 'employee' | 'customer',
    ) => {
      const empIds = [...new Set(rows.map((r) => r.employeeId).filter(Boolean))] as string[];
      const emps = empIds.length
        ? await this.prisma.manufactureEmployee.findMany({
            where: { tenantId, id: { in: empIds }, isActive: true },
            select: { id: true, fullName: true, employeeCode: true },
          })
        : [];
      const empById = new Map(emps.map((e) => [e.id, e]));
      for (const r of rows) {
        if (r.useCount >= r.maxUses) continue;
        const emp = r.employeeId ? empById.get(r.employeeId) : undefined;
        const employeeName = emp
          ? [emp.employeeCode, emp.fullName].filter(Boolean).join(' · ')
          : null;
        byId.set(r.id, mapRow(r, kind, employeeName));
      }
    };

    if (actorEmployeeId) {
      const empRows = await this.prisma.manufactureRetailDiscountCode.findMany({
        where: {
          tenantId,
          employeeId: actorEmployeeId,
          OR: [...branchOr],
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
      await attachEmployeeNames(empRows, 'employee');
    }

    if (!walkIn && (partnerId || mobile)) {
      const customerMatch: Prisma.ManufactureRetailDiscountCodeWhereInput[] = [];
      if (partnerId) customerMatch.push({ customerPartnerId: partnerId });
      if (mobile) customerMatch.push({ customerMobile: mobile });
      const custRows = await this.prisma.manufactureRetailDiscountCode.findMany({
        where: {
          tenantId,
          OR: [...branchOr],
          AND: [
            { OR: customerMatch },
            { OR: [{ customerPartnerId: { not: null } }, { customerMobile: { not: null } }] },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
      for (const r of custRows) {
        if (r.useCount >= r.maxUses) continue;
        if (r.employeeId) {
          if (!actorEmployeeId || r.employeeId !== actorEmployeeId) {
            continue;
          }
        }
        if (r.customerPartnerId && partnerId && r.customerPartnerId !== partnerId) continue;
        if (r.customerMobile && mobile && r.customerMobile !== mobile) continue;
        if (r.customerPartnerId && !partnerId) continue;
        if (r.customerMobile && !mobile) continue;
        const emp = r.employeeId
          ? await this.prisma.manufactureEmployee.findFirst({
              where: { tenantId, id: r.employeeId, isActive: true },
              select: { fullName: true, employeeCode: true },
            })
          : null;
        const employeeName = emp
          ? [emp.employeeCode, emp.fullName].filter(Boolean).join(' · ')
          : null;
        const existing = byId.get(r.id);
        byId.set(
          r.id,
          existing
            ? { ...existing, kind: 'customer', employeeName: existing.employeeName ?? employeeName }
            : mapRow(r, 'customer', employeeName),
        );
      }
    }

    return {
      codes: [...byId.values()],
      staffDiscountRequiresCustomer: !customerReady,
    };
  }

  async list(tenantId: string, opts: { branchId?: string; includeUsed?: boolean }) {
    const rows = await this.prisma.manufactureRetailDiscountCode.findMany({
      where: {
        tenantId,
        ...(opts.branchId ? { retailBranchId: opts.branchId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const filtered = opts.includeUsed ? rows : rows.filter((r) => r.useCount < r.maxUses);
    return {
      codes: filtered.map((r) => {
        const parsed = this.parseDiscountFields(r);
        return {
        id: r.id,
        code: r.code,
        discountPercent: parsed.discountPercent,
        discountAmount: parsed.discountAmount,
        customerPartnerId: r.customerPartnerId,
        customerMobile: r.customerMobile,
        customerName: r.customerName,
        retailBranchId: r.retailBranchId,
        employeeId: r.employeeId,
        maxUses: r.maxUses,
        useCount: r.useCount,
        usedAt: r.usedAt?.toISOString() ?? null,
        usedBillId: r.usedBillId,
        createdAt: r.createdAt.toISOString(),
        notes: r.notes,
      };
      }),
    };
  }

  async create(
    tenantId: string,
    userId: string,
    body: {
      discountPercent?: number;
      discountAmount?: number;
      customerPartnerId?: string;
      customerMobile?: string;
      customerName?: string;
      retailBranchId?: string;
      employeeId?: string;
      maxUses?: number;
      notes?: string;
    },
  ) {
    const pct = body.discountPercent != null ? Number(body.discountPercent) : 0;
    const amt = body.discountAmount != null ? Number(body.discountAmount) : 0;
    const hasPct = Number.isFinite(pct) && pct > 0;
    const hasAmt = Number.isFinite(amt) && amt > 0;
    if (hasPct && hasAmt) {
      throw new BadRequestException('Use either discount % or flat ₹ amount, not both');
    }
    if (!hasPct && !hasAmt) {
      throw new BadRequestException('Enter discount % or flat ₹ amount');
    }
    if (hasPct && pct > 100) {
      throw new BadRequestException('Discount percent must be between 0 and 100');
    }
    if (hasAmt && amt <= 0) {
      throw new BadRequestException('Discount amount must be greater than zero');
    }
    const mobile = normalizeMobile(body.customerMobile);
    const maxUses = Math.max(1, Math.min(9999, Number(body.maxUses ?? 1)));
    if (!body.customerPartnerId && !mobile && !body.employeeId) {
      throw new BadRequestException('Link discount to a customer, mobile, or staff employee');
    }
    if (body.employeeId) {
      const emp = await this.prisma.manufactureEmployee.findFirst({
        where: { id: body.employeeId, tenantId, isActive: true },
      });
      if (!emp) throw new NotFoundException('Employee not found');
    }
    if (body.retailBranchId) {
      const br = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: body.retailBranchId, tenantId, status: 'ACTIVE' },
      });
      if (!br) throw new NotFoundException('Retail branch not found');
    }
    let code = generateCode();
    for (let i = 0; i < 5; i++) {
      const exists = await this.prisma.manufactureRetailDiscountCode.findFirst({
        where: { tenantId, code },
      });
      if (!exists) break;
      code = generateCode();
    }
    const row = await this.prisma.manufactureRetailDiscountCode.create({
      data: {
        tenantId,
        code,
        discountPercent: hasPct ? pct : 0,
        discountAmount: hasAmt ? round2(amt) : null,
        customerPartnerId: body.customerPartnerId ?? null,
        customerMobile: mobile || null,
        customerName: body.customerName?.trim() || null,
        retailBranchId: body.retailBranchId ?? null,
        employeeId: body.employeeId ?? null,
        maxUses,
        useCount: 0,
        createdByUserId: userId,
        notes: body.notes?.trim() || null,
      },
    });
    return {
      code: {
        id: row.id,
        code: row.code,
        ...this.parseDiscountFields(row),
        customerMobile: row.customerMobile,
        customerName: row.customerName,
        employeeId: row.employeeId,
        maxUses: row.maxUses,
        useCount: row.useCount,
      },
    };
  }

  async validateForSale(
    tenantId: string,
    branchId: string,
    codeRaw: string,
    opts: {
      partnerId?: string;
      customerMobile?: string;
      actorUserId?: string;
      permissions?: string[];
    },
  ) {
    const code = codeRaw.trim().toUpperCase();
    if (!code) throw new BadRequestException('Enter discount code');
    const row = await this.prisma.manufactureRetailDiscountCode.findFirst({
      where: { tenantId, code },
    });
    if (!row) throw new NotFoundException('Invalid discount code');
    if (row.useCount >= row.maxUses) {
      throw new BadRequestException('This discount code has reached its usage limit');
    }
    if (row.retailBranchId && row.retailBranchId !== branchId) {
      throw new BadRequestException('Discount code is not valid for this branch');
    }
    const partnerId = opts.partnerId?.trim() || undefined;
    const mobile = await this.resolveSaleCustomerMobile(
      tenantId,
      partnerId,
      opts.customerMobile,
    );
    if (row.employeeId) {
      if (mobile.length !== 10) {
        throw new BadRequestException(
          'Staff discount needs a registered customer with mobile — not walk-in',
        );
      }
      if (!opts.actorUserId) {
        throw new BadRequestException('Sign in as the assigned employee to use this code');
      }
      const actorEmpId = await this.resolveEmployeeIdForUser(tenantId, opts.actorUserId);
      if (!actorEmpId || actorEmpId !== row.employeeId) {
        throw new BadRequestException('This discount is assigned to another employee');
      }
    }
    if (row.customerPartnerId && opts.partnerId && row.customerPartnerId !== opts.partnerId) {
      throw new BadRequestException('Discount code is for another customer');
    }
    if (row.customerPartnerId && !partnerId) {
      throw new BadRequestException('Select the customer this code was issued for');
    }
    if (row.customerMobile) {
      if (!mobile) {
        throw new BadRequestException('Select the customer with mobile this code was issued for');
      }
      if (row.customerMobile !== mobile) {
        throw new BadRequestException('Discount code is for another mobile number');
      }
    }
    const parsed = this.parseDiscountFields(row);
    if (parsed.discountAmount <= 0 && parsed.discountPercent <= 0) {
      throw new BadRequestException('Discount code is misconfigured');
    }
    return {
      valid: true,
      codeId: row.id,
      code: row.code,
      discountPercent: parsed.discountPercent,
      discountAmount: parsed.discountAmount,
      customerName: row.customerName,
      customerMobile: row.customerMobile,
      maxUses: row.maxUses,
      useCount: row.useCount,
      usesRemaining: row.maxUses - row.useCount,
    };
  }

  async discountReport(
    tenantId: string,
    params: {
      branchId?: string;
      from?: string;
      to?: string;
      createdBy?: string;
      employeeId?: string;
      partnerId?: string;
    },
  ) {
    const today = istCalendarDate();
    const fromStr = params.from?.slice(0, 10) ?? `${today.slice(0, 7)}-01`;
    const toStr = params.to?.slice(0, 10) ?? today;
    const rangeStartTs = parseIstCalendarDate(fromStr);
    const rangeEndTs = parseIstCalendarDate(addIstCalendarDays(toStr, 1));

    let createdBy = params.createdBy;
    if (params.employeeId) {
      const emp = await this.prisma.manufactureEmployee.findFirst({
        where: { id: params.employeeId, tenantId, isActive: true },
        select: { userId: true },
      });
      if (!emp?.userId) {
        return {
          period: { from: fromStr, to: toStr },
          summary: { billCount: 0, discountTotal: 0, grossBeforeDiscount: 0 },
          byBranch: [],
          byEmployee: [],
          byCustomer: [],
          lines: [],
          codesIssued: [],
        };
      }
      createdBy = emp.userId;
    }

    const billsRaw = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: params.branchId ? params.branchId : { not: null },
        ...(createdBy ? { createdBy } : {}),
        ...(params.partnerId ? { partnerId: params.partnerId } : {}),
        OR: [{ cashDiscountTotal: { gt: 0 } }, { cashDiscountPercent: { gt: 0 } }],
      },
      select: {
        id: true,
        billNo: true,
        billDate: true,
        createdAt: true,
        customerName: true,
        partnerId: true,
        retailBranchId: true,
        createdBy: true,
        subtotal: true,
        taxAmount: true,
        grandTotal: true,
        cashDiscountPercent: true,
        cashDiscountTotal: true,
        cashDiscountTaxable: true,
        invoiceGrandTotal: true,
        notes: true,
      },
      orderBy: { billDate: 'desc' },
    });

    const bills = billsRaw.filter((b) => {
      if (!b.retailBranchId) {
        const day = businessDateFromDb(b.billDate);
        return day >= fromStr && day <= toStr;
      }
      const day = retailSaleCalendarDay(b.billDate, b.createdAt);
      return day >= fromStr && day <= toStr;
    });

    const billIds = bills.map((b) => b.id);
    const codesOnBills = billIds.length
      ? await this.prisma.manufactureRetailDiscountCode.findMany({
          where: { tenantId, usedBillId: { in: billIds } },
        })
      : [];
    const codeByBillId = new Map(codesOnBills.map((c) => [c.usedBillId!, c]));

    const branchIds = [...new Set(bills.map((b) => b.retailBranchId).filter(Boolean))] as string[];
    const branches = branchIds.length
      ? await this.prisma.manufactureRetailBranch.findMany({
          where: { id: { in: branchIds }, tenantId },
          select: { id: true, code: true, name: true },
        })
      : [];
    const brMap = new Map(branches.map((b) => [b.id, b]));

    const creatorIds = [...new Set(bills.map((b) => b.createdBy).filter(Boolean))] as string[];
    const sellerEmployees = creatorIds.length
      ? await this.prisma.manufactureEmployee.findMany({
          where: { tenantId, userId: { in: creatorIds } },
          select: { id: true, userId: true, fullName: true, employeeCode: true },
        })
      : [];
    const sellerByUserId = new Map(
      sellerEmployees.filter((e) => e.userId).map((e) => [e.userId!, e]),
    );

    const partnerIds = [...new Set(bills.map((b) => b.partnerId).filter(Boolean))] as string[];
    const partners = partnerIds.length
      ? await this.prisma.businessPartner.findMany({
          where: { id: { in: partnerIds }, tenantId },
          select: { id: true, displayName: true, mobile: true },
        })
      : [];
    const partnerMap = new Map(partners.map((p) => [p.id, p]));

    type Agg = { key: string; label: string; billCount: number; discountTotal: number; grossBefore: number };
    const byBranch = new Map<string, Agg>();
    const byEmployee = new Map<string, Agg>();
    const byCustomer = new Map<string, Agg>();

    const lines = bills.map((b) => {
      const discountTotal = Number(b.cashDiscountTotal ?? 0);
      const grossBefore =
        b.invoiceGrandTotal != null
          ? Number(b.invoiceGrandTotal)
          : round2(Number(b.grandTotal) + discountTotal);
      const emp = b.createdBy ? sellerByUserId.get(b.createdBy) : undefined;
      const code = codeByBillId.get(b.id);
      const partner = b.partnerId ? partnerMap.get(b.partnerId) : undefined;
      const customerKey = b.partnerId ?? `walkin:${(b.customerName ?? '').trim().toLowerCase()}`;
      const customerLabel =
        partner?.displayName ?? b.customerName?.trim() ?? 'Walk-in customer';

      if (b.retailBranchId) {
        const brKey = b.retailBranchId;
        const br = brMap.get(brKey);
        const row = byBranch.get(brKey) ?? {
          key: brKey,
          label: br?.name ?? brKey,
          billCount: 0,
          discountTotal: 0,
          grossBefore: 0,
        };
        row.billCount += 1;
        row.discountTotal = round2(row.discountTotal + discountTotal);
        row.grossBefore = round2(row.grossBefore + grossBefore);
        byBranch.set(brKey, row);
      }

      const empKey = b.createdBy ?? 'unknown';
      const empRow = byEmployee.get(empKey) ?? {
        key: empKey,
        label: emp?.fullName ?? (b.createdBy ? 'Staff' : '—'),
        billCount: 0,
        discountTotal: 0,
        grossBefore: 0,
      };
      empRow.billCount += 1;
      empRow.discountTotal = round2(empRow.discountTotal + discountTotal);
      empRow.grossBefore = round2(empRow.grossBefore + grossBefore);
      byEmployee.set(empKey, empRow);

      const custRow = byCustomer.get(customerKey) ?? {
        key: customerKey,
        label: customerLabel,
        billCount: 0,
        discountTotal: 0,
        grossBefore: 0,
      };
      custRow.billCount += 1;
      custRow.discountTotal = round2(custRow.discountTotal + discountTotal);
      custRow.grossBefore = round2(custRow.grossBefore + grossBefore);
      byCustomer.set(customerKey, custRow);

      return {
        billId: b.id,
        billNo: b.billNo,
        billDate: b.retailBranchId
          ? retailSaleCalendarDay(b.billDate, b.createdAt)
          : businessDateFromDb(b.billDate),
        branchId: b.retailBranchId,
        branch: b.retailBranchId ? brMap.get(b.retailBranchId) ?? null : null,
        soldByUserId: b.createdBy,
        soldByName: emp?.fullName ?? null,
        soldByCode: emp?.employeeCode ?? null,
        employeeId: emp?.id ?? null,
        partnerId: b.partnerId,
        customerName: customerLabel,
        customerMobile: partner?.mobile ?? null,
        discountPercent: b.cashDiscountPercent != null ? Number(b.cashDiscountPercent) : null,
        discountTotal,
        grossBeforeDiscount: grossBefore,
        netTotal: Number(b.grandTotal),
        discountCode: code?.code ?? null,
        codeNotes: code?.notes ?? null,
      };
    });

    const codesIssued = await this.prisma.manufactureRetailDiscountCode.findMany({
      where: {
        tenantId,
        ...(params.branchId ? { retailBranchId: params.branchId } : {}),
        ...(params.employeeId ? { employeeId: params.employeeId } : {}),
        ...(params.partnerId ? { customerPartnerId: params.partnerId } : {}),
        createdAt: { gte: rangeStartTs, lt: rangeEndTs },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    const summaryDiscount = lines.reduce((s, l) => s + l.discountTotal, 0);
    const summaryGross = lines.reduce((s, l) => s + l.grossBeforeDiscount, 0);

    return {
      period: { from: fromStr, to: toStr },
      summary: {
        billCount: lines.length,
        discountTotal: round2(summaryDiscount),
        grossBeforeDiscount: round2(summaryGross),
      },
      byBranch: [...byBranch.values()]
        .map((r) => ({
          ...r,
          branch: brMap.get(r.key) ?? null,
          avgDiscountPct:
            r.grossBefore > 0 ? round2((r.discountTotal / r.grossBefore) * 100) : 0,
        }))
        .sort((a, b) => b.discountTotal - a.discountTotal),
      byEmployee: [...byEmployee.values()]
        .map((r) => ({
          ...r,
          employeeId: sellerByUserId.get(r.key)?.id ?? null,
          employeeCode: sellerByUserId.get(r.key)?.employeeCode ?? null,
          avgDiscountPct:
            r.grossBefore > 0 ? round2((r.discountTotal / r.grossBefore) * 100) : 0,
        }))
        .sort((a, b) => b.discountTotal - a.discountTotal),
      byCustomer: [...byCustomer.values()]
        .map((r) => ({
          ...r,
          avgDiscountPct:
            r.grossBefore > 0 ? round2((r.discountTotal / r.grossBefore) * 100) : 0,
        }))
        .sort((a, b) => b.discountTotal - a.discountTotal),
      lines,
      codesIssued: codesIssued.map((c) => ({
        id: c.id,
        code: c.code,
        discountPercent: Number(c.discountPercent),
        customerName: c.customerName,
        customerMobile: c.customerMobile,
        retailBranchId: c.retailBranchId,
        employeeId: c.employeeId,
        maxUses: c.maxUses,
        useCount: c.useCount,
        usedBillId: c.usedBillId,
        createdAt: c.createdAt.toISOString(),
        notes: c.notes,
      })),
    };
  }

  exportDiscountReportCsv(
    payload: Awaited<ReturnType<ManufacturingBranchDiscountService['discountReport']>>,
  ) {
    const header = [
      'Bill',
      'Date',
      'Branch',
      'Employee',
      'Customer',
      'Code',
      'Discount %',
      'Discount ₹',
      'Before discount',
      'Net total',
    ];
    const rows = payload.lines.map((l) =>
      [
        l.billNo,
        l.billDate,
        l.branch?.name ?? '',
        l.soldByName ?? '',
        l.customerName,
        l.discountCode ?? '',
        l.discountPercent ?? '',
        l.discountTotal,
        l.grossBeforeDiscount,
        l.netTotal,
      ].join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    return {
      csv,
      filename: `discount-report-${payload.period.from}-${payload.period.to}.csv`,
    };
  }

  async markUsed(
    tx: Prisma.TransactionClient,
    tenantId: string,
    codeId: string,
    billId: string,
    branchId: string,
  ) {
    const row = await tx.manufactureRetailDiscountCode.findFirst({
      where: { id: codeId, tenantId },
    });
    if (!row) throw new BadRequestException('Discount code is no longer valid');
    if (row.useCount >= row.maxUses) {
      throw new BadRequestException('Discount code has reached its usage limit');
    }
    const nextCount = row.useCount + 1;
    await tx.manufactureRetailDiscountCode.update({
      where: { id: codeId },
      data: {
        useCount: nextCount,
        usedAt: nextCount >= row.maxUses ? new Date() : row.usedAt,
        usedBillId: billId,
        usedBranchId: branchId,
      },
    });
    return row;
  }
}
