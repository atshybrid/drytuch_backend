import { Injectable, NotFoundException } from '@nestjs/common';
import { CafePayrollStatus, CafeWageType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CafePayrollPeriodDto } from './dto/cafe.dto';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function istPeriodRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59+05:30`);
  const msPerDay = 86400000;
  const days = Math.max(1, Math.floor((end.getTime() - start.getTime()) / msPerDay) + 1);
  return { start, end, days };
}

@Injectable()
export class CafePayrollService {
  constructor(private readonly prisma: PrismaService) {}

  private async aggregatePayroll(tenantId: string, start: Date, end: Date, periodDays: number) {
    const staff = await this.prisma.cafeStaff.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
    });

    const attendance = await this.prisma.cafeStaffAttendance.findMany({
      where: {
        tenantId,
        workDate: { gte: start, lte: end },
        checkIn: { not: null },
      },
    });

    const daysByStaff = new Map<string, number>();
    for (const a of attendance) {
      daysByStaff.set(a.staffId, (daysByStaff.get(a.staffId) ?? 0) + 1);
    }

    return staff.map((s) => {
      const daysPresent = daysByStaff.get(s.id) ?? 0;
      const wageType = s.wageType ?? CafeWageType.MONTHLY;
      let baseAmount = 0;
      let dailyRate = 0;

      if (wageType === CafeWageType.DAILY) {
        dailyRate = s.dailyWage != null ? Number(s.dailyWage) : 0;
        baseAmount = round2(dailyRate * daysPresent);
      } else {
        const monthly = s.baseSalary != null ? Number(s.baseSalary) : 0;
        baseAmount = round2((monthly / 30) * (daysPresent || periodDays));
        dailyRate = round2(monthly / 30);
      }

      const deductions = 0;
      const netPay = round2(baseAmount - deductions);

      return {
        staffId: s.id,
        name: s.name,
        role: s.role,
        wageType,
        daysPresent,
        dailyWage: dailyRate,
        baseAmount,
        deductions,
        netPay,
      };
    });
  }

  async payrollPreview(tenantId: string, from: string, to: string) {
    const { start, end, days } = istPeriodRange(from, to);
    const lines = await this.aggregatePayroll(tenantId, start, end, days);
    const totalNet = round2(lines.reduce((s, l) => s + l.netPay, 0));
    return { from, to, periodDays: days, totalNet, lines };
  }

  async createPayrollRun(tenantId: string, dto: CafePayrollPeriodDto) {
    const preview = await this.payrollPreview(tenantId, dto.from, dto.to);
    const run = await this.prisma.cafePayrollRun.create({
      data: {
        tenantId,
        periodFrom: new Date(dto.from),
        periodTo: new Date(dto.to),
        status: CafePayrollStatus.DRAFT,
        totalNet: preview.totalNet,
        notes: dto.notes,
        lines: {
          create: preview.lines.map((l) => ({
            staffId: l.staffId,
            wageType: l.wageType,
            daysPresent: l.daysPresent,
            baseAmount: l.baseAmount,
            dailyWage: l.dailyWage,
            deductions: l.deductions,
            netPay: l.netPay,
          })),
        },
      },
      include: {
        lines: { include: { staff: { select: { id: true, name: true, role: true } } } },
      },
    });
    return {
      run: {
        ...run,
        totalNet: Number(run.totalNet),
        lines: run.lines.map((l) => ({
          ...l,
          baseAmount: Number(l.baseAmount),
          dailyWage: Number(l.dailyWage),
          deductions: Number(l.deductions),
          netPay: Number(l.netPay),
        })),
      },
    };
  }

  async getPayrollRun(tenantId: string, id: string) {
    const run = await this.prisma.cafePayrollRun.findFirst({
      where: { id, tenantId },
      include: {
        lines: { include: { staff: { select: { id: true, name: true, role: true } } } },
      },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    return {
      run: {
        ...run,
        totalNet: Number(run.totalNet),
        lines: run.lines.map((l) => ({
          ...l,
          baseAmount: Number(l.baseAmount),
          dailyWage: Number(l.dailyWage),
          deductions: Number(l.deductions),
          netPay: Number(l.netPay),
        })),
      },
    };
  }

  async listPayrollRuns(tenantId: string) {
    const runs = await this.prisma.cafePayrollRun.findMany({
      where: { tenantId },
      orderBy: { periodFrom: 'desc' },
      take: 24,
      include: { _count: { select: { lines: true } } },
    });
    return {
      runs: runs.map((r) => ({
        ...r,
        totalNet: Number(r.totalNet),
        staffCount: r._count.lines,
      })),
    };
  }

  async updatePayrollStatus(tenantId: string, id: string, status: 'APPROVED' | 'PAID') {
    const run = await this.prisma.cafePayrollRun.findFirst({ where: { id, tenantId } });
    if (!run) throw new NotFoundException('Payroll run not found');
    const updated = await this.prisma.cafePayrollRun.update({
      where: { id },
      data: {
        status,
        approvedAt: status === 'APPROVED' ? new Date() : run.approvedAt,
        paidAt: status === 'PAID' ? new Date() : run.paidAt,
      },
    });
    return { run: { ...updated, totalNet: Number(updated.totalNet) } };
  }

  async laborCostForPeriod(tenantId: string, start: Date, end: Date) {
    const paidRuns = await this.prisma.cafePayrollRun.findMany({
      where: {
        tenantId,
        status: CafePayrollStatus.PAID,
        periodFrom: { lte: end },
        periodTo: { gte: start },
      },
    });
    if (paidRuns.length > 0) {
      return round2(paidRuns.reduce((s, r) => s + Number(r.totalNet), 0));
    }
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    const preview = await this.payrollPreview(tenantId, from, to);
    return preview.totalNet;
  }
}
