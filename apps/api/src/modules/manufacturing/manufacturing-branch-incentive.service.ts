import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufacturePayrollStatus,
  ManufactureRetailBranchStaffRole,
  ManufactureRetailBranchType,
  ManufactureRetailIncentiveRunStatus,
  ManufactureWageType,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingHrmService } from './manufacturing-hrm.service';
import {
  assertSplitTotals,
  computeSalesIncentivePool,
  distributeIncentives,
  incentiveConfigToJson,
  parseIncentiveConfig,
  resolveSalesIncentivePercent,
  round2,
  type MfgBranchIncentiveConfig,
} from './manufacturing-branch-incentive.util';

@Injectable()
export class ManufacturingBranchIncentiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branches: ManufacturingBranchService,
    private readonly hrm: ManufacturingHrmService,
  ) {}

  async getIncentiveConfig(tenantId: string, branchId: string) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const row = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
      select: { incentiveConfig: true, commissionPct: true, branchType: true },
    });
    return {
      incentiveConfig: parseIncentiveConfig(row?.incentiveConfig),
      commissionPct: row?.commissionPct != null ? Number(row.commissionPct) : null,
      branchType: row?.branchType,
    };
  }

  async updateIncentiveConfig(
    tenantId: string,
    branchId: string,
    dto: Partial<MfgBranchIncentiveConfig> & { commissionPct?: number },
  ) {
    const existing = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!existing) throw new NotFoundException('Retail branch not found');

    const current = parseIncentiveConfig(existing.incentiveConfig);
    const next: MfgBranchIncentiveConfig = {
      ...current,
      ...(dto.schemeName !== undefined ? { schemeName: dto.schemeName } : {}),
      ...(dto.salesPercent !== undefined ? { salesPercent: dto.salesPercent } : {}),
      ...(dto.salesSlabs !== undefined ? { salesSlabs: dto.salesSlabs } : {}),
      ...(dto.itemRules !== undefined ? { itemRules: dto.itemRules } : {}),
      ...(dto.split !== undefined ? { split: dto.split } : {}),
      ...(dto.eligibleMode !== undefined ? { eligibleMode: dto.eligibleMode } : {}),
      ...(dto.eligibleEmployeeIds !== undefined ? { eligibleEmployeeIds: dto.eligibleEmployeeIds } : {}),
      ...(dto.damageDeductionTarget !== undefined
        ? { damageDeductionTarget: dto.damageDeductionTarget }
        : {}),
    };
    try {
      assertSplitTotals(next.split);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : 'Invalid incentive split');
    }

    await this.prisma.manufactureRetailBranch.update({
      where: { id: branchId },
      data: {
        incentiveConfig: incentiveConfigToJson(next),
        ...(dto.commissionPct !== undefined ? { commissionPct: dto.commissionPct } : {}),
      },
    });

    return this.getIncentiveConfig(tenantId, branchId);
  }

  private monthRange(month: string) {
    const [y, m] = month.split('-').map(Number);
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59, 999);
    return { start, end, periodMonth: new Date(y, m - 1, 1) };
  }

  async listIncentiveRuns(tenantId: string, branchId: string) {
    const runs = await this.prisma.manufactureRetailBranchIncentiveRun.findMany({
      where: { tenantId, retailBranchId: branchId },
      orderBy: { periodMonth: 'desc' },
      include: {
        lines: {
          include: {
            employee: { select: { id: true, fullName: true, employeeCode: true } },
          },
        },
      },
    });
    return {
      runs: runs.map((r) => this.mapRun(r)),
    };
  }

  async getIncentiveRun(tenantId: string, runId: string) {
    const run = await this.prisma.manufactureRetailBranchIncentiveRun.findFirst({
      where: { id: runId, tenantId },
      include: {
        lines: {
          include: {
            employee: { select: { id: true, fullName: true, employeeCode: true } },
          },
        },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });
    if (!run) throw new NotFoundException('Incentive run not found');
    return { run: this.mapRun(run) };
  }

  async calculateIncentiveRun(
    tenantId: string,
    branchId: string,
    month: string,
    userId?: string,
  ) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
      include: {
        staff: {
          include: {
            employee: { select: { id: true, fullName: true, incentiveEligible: true } },
          },
        },
      },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const config = parseIncentiveConfig(branch.incentiveConfig);
    const { start, end, periodMonth } = this.monthRange(month);

    const existing = await this.prisma.manufactureRetailBranchIncentiveRun.findUnique({
      where: {
        tenantId_retailBranchId_periodMonth: { tenantId, retailBranchId: branchId, periodMonth },
      },
    });
    if (existing?.status === ManufactureRetailIncentiveRunStatus.FINALIZED) {
      throw new BadRequestException('Month is finalized — cannot recalculate');
    }

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        billDate: { gte: start, lte: end },
      },
      include: { lines: true },
    });

    const totalSales = round2(bills.reduce((s, b) => s + Number(b.grandTotal), 0));
    const salesMeta = resolveSalesIncentivePercent(totalSales, config);
    const salesIncentive = computeSalesIncentivePool(totalSales, config);

    const itemRuleMap = new Map(config.itemRules.map((r) => [r.variantId, r.amountPerUnit]));
    let itemIncentivePool = 0;
    for (const bill of bills) {
      for (const line of bill.lines) {
        const rate = itemRuleMap.get(line.tenantProductVariantId);
        if (rate) itemIncentivePool += Number(line.quantity) * rate;
      }
    }
    itemIncentivePool = round2(itemIncentivePool);

    const deductions = await this.collectDeductions(tenantId, branchId, start, end, config);

    const staff = branch.staff
      .filter((s) => s.employee.incentiveEligible !== false)
      .map((s) => ({
        employeeId: s.employeeId,
        staffRole: s.staffRole,
        fullName: s.employee.fullName,
      }));

    const lines = distributeIncentives({
      config,
      staff,
      salesIncentivePool: salesIncentive,
      itemIncentivePool,
      salesMeta: {
        appliedPercent: salesMeta.percent,
        matchedSlabMinSales: salesMeta.matchedSlabMinSales,
      },
      deductionsByEmployee: deductions.byEmployee,
      deductionsByRole: deductions.byRole,
      branchPoolDeduction: deductions.branchPool,
    });

    const grossIncentive = round2(lines.reduce((s, l) => s + l.grossIncentive, 0));
    const totalDeductions = round2(lines.reduce((s, l) => s + l.deductionAmount, 0));
    const netIncentive = round2(lines.reduce((s, l) => s + l.netIncentive, 0));

    const run = await this.prisma.$transaction(async (tx) => {
      const upserted = await tx.manufactureRetailBranchIncentiveRun.upsert({
        where: {
          tenantId_retailBranchId_periodMonth: { tenantId, retailBranchId: branchId, periodMonth },
        },
        create: {
          tenantId,
          retailBranchId: branchId,
          periodMonth,
          status: ManufactureRetailIncentiveRunStatus.DRAFT,
          totalSales,
          salesIncentive,
          itemIncentive: itemIncentivePool,
          grossIncentive,
          totalDeductions,
          netIncentive,
          notes: JSON.stringify({
            appliedSalesPercent: salesMeta.percent,
            matchedSlabMinSales: salesMeta.matchedSlabMinSales,
            split: config.split,
          }),
          createdBy: userId,
        },
        update: {
          totalSales,
          salesIncentive,
          itemIncentive: itemIncentivePool,
          grossIncentive,
          totalDeductions,
          netIncentive,
          status: ManufactureRetailIncentiveRunStatus.DRAFT,
          notes: JSON.stringify({
            appliedSalesPercent: salesMeta.percent,
            matchedSlabMinSales: salesMeta.matchedSlabMinSales,
            split: config.split,
          }),
        },
      });

      await tx.manufactureRetailBranchIncentiveLine.deleteMany({ where: { runId: upserted.id } });
      if (lines.length) {
        await tx.manufactureRetailBranchIncentiveLine.createMany({
          data: lines.map((l) => ({
            tenantId,
            runId: upserted.id,
            employeeId: l.employeeId,
            staffRole: l.staffRole,
            salesIncentive: l.salesIncentive,
            itemIncentive: l.itemIncentive,
            grossIncentive: l.grossIncentive,
            deductionAmount: l.deductionAmount,
            netIncentive: l.netIncentive,
            breakdown: l.breakdown as Prisma.InputJsonValue,
          })),
        });
      }

      return upserted;
    });

    return this.getIncentiveRun(tenantId, run.id);
  }

  async finalizeIncentiveRun(tenantId: string, runId: string) {
    const run = await this.prisma.manufactureRetailBranchIncentiveRun.findFirst({
      where: { id: runId, tenantId },
    });
    if (!run) throw new NotFoundException('Incentive run not found');
    if (run.status !== ManufactureRetailIncentiveRunStatus.DRAFT) {
      throw new BadRequestException('Only draft runs can be finalized');
    }

    await this.prisma.manufactureRetailBranchIncentiveRun.update({
      where: { id: runId },
      data: {
        status: ManufactureRetailIncentiveRunStatus.FINALIZED,
        finalizedAt: new Date(),
      },
    });

    return this.getIncentiveRun(tenantId, runId);
  }

  async pushIncentivesToPayroll(tenantId: string, runId: string, userId?: string) {
    const run = await this.prisma.manufactureRetailBranchIncentiveRun.findFirst({
      where: { id: runId, tenantId },
      include: {
        lines: true,
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });
    if (!run) throw new NotFoundException('Incentive run not found');
    if (run.status !== ManufactureRetailIncentiveRunStatus.FINALIZED) {
      throw new BadRequestException('Only finalized runs can be pushed to payroll');
    }
    if (run.payrollRunId) {
      throw new BadRequestException('Incentives already pushed to payroll');
    }

    const month = run.periodMonth.toISOString().slice(0, 7);
    const [y, m] = month.split('-').map(Number);
    const from = `${month}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${month}-${String(lastDay).padStart(2, '0')}`;

    let payrollRun = await this.prisma.manufacturePayrollRun.findFirst({
      where: {
        tenantId,
        status: ManufacturePayrollStatus.DRAFT,
        periodFrom: new Date(from),
        periodTo: new Date(to),
      },
      include: { lines: true },
    });

    if (!payrollRun) {
      const created = await this.hrm.createPayrollRun(tenantId, { from, to, notes: `Auto-created for branch incentives ${month}` }, userId);
      payrollRun = await this.prisma.manufacturePayrollRun.findFirst({
        where: { id: (created.run as { id: string }).id, tenantId },
        include: { lines: true },
      });
    }
    if (!payrollRun) throw new BadRequestException('Could not create payroll run');

    if (payrollRun.status !== ManufacturePayrollStatus.DRAFT) {
      throw new BadRequestException('Payroll run for this month is not in draft — cannot add incentives');
    }

    const branchLabel = `${run.retailBranch.code} ${month}`;
    const pushed: Array<{ employeeId: string; amount: number }> = [];

    for (const line of run.lines) {
      const amount = Number(line.netIncentive);
      if (amount <= 0) continue;

      const existing = payrollRun.lines.find((l) => l.employeeId === line.employeeId);
      if (existing) {
        const newBranchIncentive = round2(Number(existing.branchIncentive) + amount);
        await this.hrm.updatePayrollLine(tenantId, payrollRun.id, existing.id, {
          branchIncentive: newBranchIncentive,
          incentiveNotes: `Branch ${branchLabel}: +${amount}`,
        });
      } else {
        const employee = await this.prisma.manufactureEmployee.findFirst({
          where: { id: line.employeeId, tenantId },
        });
        if (!employee) continue;

        const wageType = employee.wageType ?? ManufactureWageType.MONTHLY;
        const employeeFull = await this.prisma.manufactureEmployee.findFirst({
          where: { id: line.employeeId, tenantId },
        });
        const paySeparate = employeeFull?.incentivePaySeparately ?? false;
        await this.prisma.manufacturePayrollLine.create({
          data: {
            payrollRunId: payrollRun.id,
            employeeId: line.employeeId,
            wageType,
            daysPresent: 0,
            baseAmount: 0,
            branchIncentive: amount,
            incentives: 0,
            deductions: 0,
            netPay: paySeparate ? 0 : amount,
            incentiveNotes: `Branch ${branchLabel}`,
          },
        });
      }
      pushed.push({ employeeId: line.employeeId, amount });
    }

    const allLines = await this.prisma.manufacturePayrollLine.findMany({
      where: { payrollRunId: payrollRun.id },
    });
    const totalGross = round2(allLines.reduce((s, l) => s + Number(l.baseAmount) + Number(l.incentives), 0));
    const totalDeductions = round2(allLines.reduce((s, l) => s + Number(l.deductions), 0));
    const totalNet = round2(allLines.reduce((s, l) => s + Number(l.netPay), 0));
    await this.prisma.manufacturePayrollRun.update({
      where: { id: payrollRun.id },
      data: { totalGross, totalDeductions, totalNet },
    });

    await this.prisma.manufactureRetailBranchIncentiveRun.update({
      where: { id: runId },
      data: {
        status: ManufactureRetailIncentiveRunStatus.PAID,
        payrollRunId: payrollRun.id,
        pushedToPayrollAt: new Date(),
      },
    });

    return {
      run: (await this.getIncentiveRun(tenantId, runId)).run,
      payrollRunId: payrollRun.id,
      pushedCount: pushed.length,
      pushed,
    };
  }

  async commissionStatement(tenantId: string, branchId: string, month: string, userId?: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    if (branch.branchType !== ManufactureRetailBranchType.CHANNEL_PARTNER) {
      throw new BadRequestException('Commission applies only to channel partner branches');
    }

    const commissionPct = branch.commissionPct != null ? Number(branch.commissionPct) : 0;
    const { start, end, periodMonth } = this.monthRange(month);

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        billDate: { gte: start, lte: end },
      },
      include: { lines: true },
    });

    const grossSales = round2(
      bills.reduce((s, b) => s + Number(b.grandTotal) - Number(b.taxAmount), 0),
    );

    const variantIds = [
      ...new Set(bills.flatMap((b) => b.lines.map((l) => l.tenantProductVariantId))),
    ];
    const variants = variantIds.length
      ? await this.prisma.tenantProductVariant.findMany({
          where: { id: { in: variantIds }, tenantId },
          select: { id: true, tenantProductId: true },
        })
      : [];
    const productIds = [...new Set(variants.map((v) => v.tenantProductId))];
    const profiles = productIds.length
      ? await this.prisma.manufactureProductProfile.findMany({
          where: { tenantId, tenantProductId: { in: productIds } },
          select: { tenantProductId: true, buyPrice: true },
        })
      : [];
    const profileMap = new Map(
      profiles.map((p) => [p.tenantProductId, p.buyPrice != null ? Number(p.buyPrice) : 0]),
    );
    const costMap = new Map(
      variants.map((v) => [v.id, profileMap.get(v.tenantProductId) ?? 0]),
    );

    let cogs = 0;
    for (const bill of bills) {
      for (const line of bill.lines) {
        const unitCost = costMap.get(line.tenantProductVariantId) ?? 0;
        cogs += Number(line.quantity) * unitCost;
      }
    }
    cogs = round2(cogs);

    const expenses = 0;
    const netProfit = round2(grossSales - cogs - expenses);
    const commissionAmount = round2(Math.max(0, netProfit * commissionPct / 100));
    const tdsRatePct = branch.commissionTdsPct != null ? Number(branch.commissionTdsPct) : 10;
    const tdsAmount = round2(commissionAmount * tdsRatePct / 100);
    const netPayable = round2(commissionAmount - tdsAmount);
    const partnerPan = branch.partnerPan?.trim().toUpperCase() || null;

    const stmt = await this.prisma.manufactureRetailBranchCommissionStatement.upsert({
      where: {
        tenantId_retailBranchId_periodMonth: { tenantId, retailBranchId: branchId, periodMonth },
      },
      create: {
        tenantId,
        retailBranchId: branchId,
        periodMonth,
        grossSales,
        cogs,
        expenses,
        netProfit,
        commissionPct,
        commissionAmount,
        tdsRatePct,
        tdsAmount,
        netPayable,
        partnerPan,
        createdBy: userId,
      },
      update: {
        grossSales,
        cogs,
        expenses,
        netProfit,
        commissionPct,
        commissionAmount,
        tdsRatePct,
        tdsAmount,
        netPayable,
        partnerPan,
      },
    });

    return {
      statement: {
        id: stmt.id,
        periodMonth: month,
        status: stmt.status,
        grossSales,
        cogs,
        expenses,
        netProfit,
        commissionPct,
        commissionAmount,
        tdsRatePct,
        tdsAmount,
        netPayable,
        partnerPan,
        partnerName: branch.partnerName,
        investmentAmount: branch.investmentAmount != null ? Number(branch.investmentAmount) : null,
        tdsSection: '194H',
        note: partnerPan
          ? `TDS u/s 194H @ ${tdsRatePct}% on commission. Deposit TDS and issue Form 16A to partner.`
          : 'Add partner PAN on branch profile for TDS compliance.',
      },
    };
  }

  async finalizePartnerCommission(tenantId: string, branchId: string, month: string, userId?: string) {
    const result = await this.commissionStatement(tenantId, branchId, month, userId);
    const [y, m] = month.split('-').map(Number);
    const periodMonth = new Date(y, m - 1, 1);
    await this.prisma.manufactureRetailBranchCommissionStatement.update({
      where: {
        tenantId_retailBranchId_periodMonth: { tenantId, retailBranchId: branchId, periodMonth },
      },
      data: { status: 'FINALIZED' },
    });
    return {
      ...result,
      statement: { ...result.statement, status: 'FINALIZED' },
    };
  }

  async finalizeAllPartnerCommissions(tenantId: string, month: string, userId?: string) {
    const partners = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE', branchType: 'CHANNEL_PARTNER' },
      select: { id: true, code: true, name: true },
    });

    const finalized: Array<{ branchId: string; code: string; name: string; netPayable: number }> = [];
    const skipped: Array<{ branchId: string; code: string; reason: string }> = [];

    for (const p of partners) {
      try {
        const res = await this.finalizePartnerCommission(tenantId, p.id, month, userId);
        finalized.push({
          branchId: p.id,
          code: p.code,
          name: p.name,
          netPayable: Number(res.statement.netPayable),
        });
      } catch (e) {
        skipped.push({ branchId: p.id, code: p.code, reason: String(e) });
      }
    }

    return {
      month,
      partnerCount: partners.length,
      finalized,
      skipped,
      message:
        finalized.length > 0
          ? `Finalized ${finalized.length} partner commission statement(s) for ${month}`
          : 'No partner commissions finalized',
    };
  }

  private async collectDeductions(
    tenantId: string,
    branchId: string,
    start: Date,
    end: Date,
    config: MfgBranchIncentiveConfig,
  ) {
    const audits = await this.prisma.manufactureRetailBranchStockAudit.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        status: 'APPROVED',
        auditDate: { gte: start, lte: end },
      },
      include: { lines: true },
    });

    const byEmployee = new Map<string, number>();
    const byRole = new Map<ManufactureRetailBranchStaffRole, number>();
    let branchPool = 0;

    for (const audit of audits) {
      for (const line of audit.lines) {
        const amt = Number(line.deductionAmount);
        if (amt <= 0) continue;
        const target = line.deductionTarget ?? config.damageDeductionTarget;
        if (target === 'EMPLOYEE' && line.deductionEmployeeId) {
          byEmployee.set(
            line.deductionEmployeeId,
            round2((byEmployee.get(line.deductionEmployeeId) ?? 0) + amt),
          );
        } else if (target === 'ROLE_POOL' && line.deductionEmployeeId) {
          const staff = await this.prisma.manufactureRetailBranchStaff.findFirst({
            where: { tenantId, retailBranchId: branchId, employeeId: line.deductionEmployeeId },
          });
          if (staff) {
            byRole.set(staff.staffRole, round2((byRole.get(staff.staffRole) ?? 0) + amt));
          } else {
            branchPool = round2(branchPool + amt);
          }
        } else {
          branchPool = round2(branchPool + amt);
        }
      }
    }

    return { byEmployee, byRole, branchPool };
  }

  private mapRun(run: {
    id: string;
    retailBranchId: string;
    periodMonth: Date;
    status: ManufactureRetailIncentiveRunStatus;
    totalSales: unknown;
    salesIncentive: unknown;
    itemIncentive: unknown;
    grossIncentive: unknown;
    totalDeductions: unknown;
    netIncentive: unknown;
    notes: string | null;
    finalizedAt: Date | null;
    payrollRunId?: string | null;
    pushedToPayrollAt?: Date | null;
    lines?: Array<{
      id: string;
      employeeId: string;
      staffRole: ManufactureRetailBranchStaffRole;
      salesIncentive: unknown;
      itemIncentive: unknown;
      grossIncentive: unknown;
      deductionAmount: unknown;
      netIncentive: unknown;
      breakdown: unknown;
      employee: { id: string; fullName: string; employeeCode: string };
    }>;
    retailBranch?: { id: string; code: string; name: string };
  }) {
    return {
      id: run.id,
      retailBranchId: run.retailBranchId,
      periodMonth: run.periodMonth.toISOString().slice(0, 7),
      status: run.status,
      totalSales: Number(run.totalSales),
      salesIncentive: Number(run.salesIncentive),
      itemIncentive: Number(run.itemIncentive),
      grossIncentive: Number(run.grossIncentive),
      totalDeductions: Number(run.totalDeductions),
      netIncentive: Number(run.netIncentive),
      notes: run.notes,
      finalizedAt: run.finalizedAt?.toISOString() ?? null,
      payrollRunId: run.payrollRunId ?? null,
      pushedToPayrollAt: run.pushedToPayrollAt?.toISOString() ?? null,
      branch: run.retailBranch ?? null,
      lines: (run.lines ?? []).map((l) => ({
        id: l.id,
        employeeId: l.employeeId,
        staffRole: l.staffRole,
        salesIncentive: Number(l.salesIncentive),
        itemIncentive: Number(l.itemIncentive),
        grossIncentive: Number(l.grossIncentive),
        deductionAmount: Number(l.deductionAmount),
        netIncentive: Number(l.netIncentive),
        breakdown: l.breakdown,
        employee: l.employee,
      })),
    };
  }
}
