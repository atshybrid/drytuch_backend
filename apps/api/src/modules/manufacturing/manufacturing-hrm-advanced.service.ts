import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ManufactureAdvanceRecoveryMode,
  ManufactureAdvanceStatus,
  ManufactureAttendanceStatus,
  ManufactureDeductionSchedule,
  ManufactureDeductionType,
  ManufactureExitClearanceStatus,
  ManufactureLeaveRequestStatus,
  ManufactureWageType,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { planAdvancePayrollDeduction } from './manufacturing-hrm-payroll-advance.util';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Counter biller + branch manager leave — HR approves on web; not branch desk mobile. */
const HR_ONLY_LEAVE_ROLE_CODES = new Set(['MFG_EMPLOYEE', 'MFG_BRANCH_MANAGER']);

const DEFAULT_LEAVE_TYPES = [
  { code: 'CL', name: 'Casual Leave', annualDays: 12, isPaid: true },
  { code: 'SL', name: 'Sick Leave', annualDays: 7, isPaid: true },
  { code: 'EL', name: 'Earned Leave', annualDays: 15, isPaid: true },
  { code: 'LOP', name: 'Loss of Pay', annualDays: 0, isPaid: false },
];

const DEFAULT_POLICY_TEMPLATES = [
  {
    code: 'BRANCH_STAFF',
    name: 'Branch / counter staff',
    isDefault: true,
    days: { CL: 12, SL: 7, EL: 15, LOP: 0 },
  },
  {
    code: 'BRANCH_MANAGER',
    name: 'Branch manager',
    isDefault: false,
    days: { CL: 15, SL: 7, EL: 18, LOP: 0 },
  },
  {
    code: 'HQ_FIELD',
    name: 'HQ / field / plant',
    isDefault: false,
    days: { CL: 12, SL: 6, EL: 20, LOP: 0 },
  },
] as const;

const DEFAULT_ROLE_POLICY_RULES = [
  { roleCode: 'MFG_BRANCH_MANAGER', policyCode: 'BRANCH_MANAGER' },
  { roleCode: 'MFG_EMPLOYEE', policyCode: 'BRANCH_STAFF' },
] as const;

export const EXIT_CHECKLIST_TEMPLATE = [
  { key: 'handover', label: 'Work handover completed' },
  { key: 'assets', label: 'Company assets returned (ID card, tools, uniform)' },
  { key: 'it_access', label: 'System / app access revoked' },
  { key: 'dues', label: 'Outstanding advances & fines settled' },
  { key: 'fnf', label: 'Full & final settlement processed' },
  { key: 'experience_letter', label: 'Experience / relieving letter issued' },
  { key: 'exit_interview', label: 'Exit interview completed' },
];

@Injectable()
export class ManufacturingHrmAdvancedService {
  constructor(private readonly prisma: PrismaService) {}

  private currentYear() {
    const ist = new Date(Date.now() + 5.5 * 3600000);
    return ist.getUTCFullYear();
  }

  async ensureLeaveTypes(tenantId: string) {
    const count = await this.prisma.manufactureLeaveType.count({ where: { tenantId } });
    if (count === 0) {
      await this.prisma.manufactureLeaveType.createMany({
        data: DEFAULT_LEAVE_TYPES.map((t) => ({
          tenantId,
          code: t.code,
          name: t.name,
          annualDays: t.annualDays,
          isPaid: t.isPaid,
        })),
        skipDuplicates: true,
      });
    }
  }

  // ─── Leave policies (role + designation) ───────────────────────────────────

  async ensureLeavePolicies(tenantId: string) {
    await this.ensureLeaveTypes(tenantId);
    const count = await this.prisma.manufactureLeavePolicy.count({ where: { tenantId } });
    if (count > 0) return;

    const types = await this.prisma.manufactureLeaveType.findMany({ where: { tenantId } });
    const typeByCode = new Map(types.map((t) => [t.code, t]));

    for (const template of DEFAULT_POLICY_TEMPLATES) {
      const policy = await this.prisma.manufactureLeavePolicy.create({
        data: {
          tenantId,
          code: template.code,
          name: template.name,
          isDefault: template.isDefault,
        },
      });
      for (const [code, days] of Object.entries(template.days)) {
        const lt = typeByCode.get(code);
        if (!lt) continue;
        await this.prisma.manufactureLeavePolicyLine.create({
          data: { policyId: policy.id, leaveTypeId: lt.id, annualDays: days },
        });
      }
    }

    const policies = await this.prisma.manufactureLeavePolicy.findMany({ where: { tenantId } });
    const policyByCode = new Map(policies.map((p) => [p.code, p.id]));
    for (const rule of DEFAULT_ROLE_POLICY_RULES) {
      const policyId = policyByCode.get(rule.policyCode);
      if (!policyId) continue;
      await this.prisma.manufactureLeavePolicyRoleRule.create({
        data: { tenantId, policyId, roleCode: rule.roleCode },
      });
    }
  }

  private async resolveLeavePolicyId(tenantId: string, employeeId: string) {
    await this.ensureLeavePolicies(tenantId);
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: employeeId, tenantId },
      select: {
        roleCode: true,
        designationId: true,
        designationRel: { select: { leavePolicyId: true } },
      },
    });
    if (!employee) return null;

    if (employee.designationRel?.leavePolicyId) {
      return employee.designationRel.leavePolicyId;
    }
    const roleCode = (employee.roleCode ?? '').trim();
    if (roleCode) {
      const rule = await this.prisma.manufactureLeavePolicyRoleRule.findFirst({
        where: { tenantId, roleCode },
        select: { policyId: true },
      });
      if (rule) return rule.policyId;
    }
    const fallback = await this.prisma.manufactureLeavePolicy.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
      select: { id: true },
    });
    return fallback?.id ?? null;
  }

  private async allottedDaysMapForEmployee(
    tenantId: string,
    employeeId: string,
    types: { id: string; code: string; annualDays: Prisma.Decimal }[],
  ) {
    const policyId = await this.resolveLeavePolicyId(tenantId, employeeId);
    const map = new Map<string, number>();
    if (!policyId) {
      for (const t of types) map.set(t.id, Number(t.annualDays));
      return map;
    }
    const lines = await this.prisma.manufactureLeavePolicyLine.findMany({
      where: { policyId },
    });
    const lineByType = new Map(lines.map((l) => [l.leaveTypeId, Number(l.annualDays)]));
    for (const t of types) {
      map.set(t.id, lineByType.get(t.id) ?? Number(t.annualDays));
    }
    return map;
  }

  async listLeavePolicies(tenantId: string) {
    await this.ensureLeavePolicies(tenantId);
    const policies = await this.prisma.manufactureLeavePolicy.findMany({
      where: { tenantId },
      include: {
        lines: { include: { leaveType: { select: { id: true, code: true, name: true } } } },
        roleRules: true,
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return {
      policies: policies.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        isDefault: p.isDefault,
        isActive: p.isActive,
        lines: p.lines.map((l) => ({
          leaveTypeId: l.leaveTypeId,
          leaveTypeCode: l.leaveType.code,
          leaveTypeName: l.leaveType.name,
          annualDays: Number(l.annualDays),
        })),
        roleRules: p.roleRules.map((r) => ({ roleCode: r.roleCode })),
      })),
    };
  }

  async updateLeavePolicy(
    tenantId: string,
    id: string,
    dto: {
      name?: string;
      description?: string;
      isDefault?: boolean;
      isActive?: boolean;
      lines?: { leaveTypeId: string; annualDays: number }[];
    },
  ) {
    const existing = await this.prisma.manufactureLeavePolicy.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Leave policy not found');

    if (dto.isDefault) {
      await this.prisma.manufactureLeavePolicy.updateMany({
        where: { tenantId, isDefault: true },
        data: { isDefault: false },
      });
    }

    await this.prisma.manufactureLeavePolicy.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        isDefault: dto.isDefault,
        isActive: dto.isActive,
      },
    });

    if (dto.lines?.length) {
      for (const line of dto.lines) {
        await this.prisma.manufactureLeavePolicyLine.upsert({
          where: { policyId_leaveTypeId: { policyId: id, leaveTypeId: line.leaveTypeId } },
          create: {
            policyId: id,
            leaveTypeId: line.leaveTypeId,
            annualDays: line.annualDays,
          },
          update: { annualDays: line.annualDays },
        });
      }
    }

    return this.listLeavePolicies(tenantId);
  }

  async createLeavePolicy(
    tenantId: string,
    dto: {
      code: string;
      name: string;
      description?: string;
      isDefault?: boolean;
      lines: { leaveTypeId: string; annualDays: number }[];
    },
  ) {
    await this.ensureLeaveTypes(tenantId);
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.manufactureLeavePolicy.findFirst({
      where: { tenantId, code },
    });
    if (existing) throw new BadRequestException(`Leave policy code ${code} already exists`);

    if (dto.isDefault) {
      await this.prisma.manufactureLeavePolicy.updateMany({
        where: { tenantId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const policy = await this.prisma.manufactureLeavePolicy.create({
      data: {
        tenantId,
        code,
        name: dto.name.trim(),
        description: dto.description?.trim(),
        isDefault: dto.isDefault ?? false,
      },
    });

    for (const line of dto.lines) {
      await this.prisma.manufactureLeavePolicyLine.create({
        data: {
          policyId: policy.id,
          leaveTypeId: line.leaveTypeId,
          annualDays: line.annualDays,
        },
      });
    }

    return this.listLeavePolicies(tenantId);
  }

  async setLeavePolicyRoleRule(tenantId: string, roleCode: string, policyId: string) {
    const policy = await this.prisma.manufactureLeavePolicy.findFirst({ where: { id: policyId, tenantId } });
    if (!policy) throw new NotFoundException('Leave policy not found');
    const code = roleCode.trim();
    await this.prisma.manufactureLeavePolicyRoleRule.upsert({
      where: { tenantId_roleCode: { tenantId, roleCode: code } },
      create: { tenantId, policyId, roleCode: code },
      update: { policyId },
    });
    return { ok: true };
  }

  async setDesignationLeavePolicy(tenantId: string, designationId: string, leavePolicyId?: string | null) {
    const desig = await this.prisma.manufactureDesignation.findFirst({ where: { id: designationId, tenantId } });
    if (!desig) throw new NotFoundException('Designation not found');
    if (leavePolicyId) {
      const policy = await this.prisma.manufactureLeavePolicy.findFirst({
        where: { id: leavePolicyId, tenantId },
      });
      if (!policy) throw new NotFoundException('Leave policy not found');
    }
    await this.prisma.manufactureDesignation.update({
      where: { id: designationId },
      data: { leavePolicyId: leavePolicyId ?? null },
    });
    return { ok: true };
  }

  async previewEmployeeLeavePolicy(tenantId: string, employeeId: string) {
    await this.ensureLeavePolicies(tenantId);
    const policyId = await this.resolveLeavePolicyId(tenantId, employeeId);
    if (!policyId) return { policy: null, lines: [] };
    const policy = await this.prisma.manufactureLeavePolicy.findFirst({
      where: { id: policyId, tenantId },
      include: {
        lines: { include: { leaveType: { select: { code: true, name: true } } } },
      },
    });
    if (!policy) return { policy: null, lines: [] };
    return {
      policy: { id: policy.id, code: policy.code, name: policy.name },
      lines: policy.lines.map((l) => ({
        code: l.leaveType.code,
        name: l.leaveType.name,
        annualDays: Number(l.annualDays),
      })),
    };
  }

  // ─── Leave types ───────────────────────────────────────────────────────────

  async listLeaveTypes(tenantId: string) {
    await this.ensureLeaveTypes(tenantId);
    const types = await this.prisma.manufactureLeaveType.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
    });
    return {
      types: types.map((t) => ({
        ...t,
        annualDays: Number(t.annualDays),
      })),
    };
  }

  async createLeaveType(
    tenantId: string,
    dto: { code: string; name: string; annualDays: number; isPaid?: boolean },
  ) {
    const type = await this.prisma.manufactureLeaveType.create({
      data: {
        tenantId,
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        annualDays: dto.annualDays,
        isPaid: dto.isPaid ?? true,
      },
    });
    return { type: { ...type, annualDays: Number(type.annualDays) } };
  }

  async updateLeaveType(
    tenantId: string,
    id: string,
    dto: Partial<{ name: string; annualDays: number; isPaid: boolean; isActive: boolean }>,
  ) {
    const existing = await this.prisma.manufactureLeaveType.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Leave type not found');
    const type = await this.prisma.manufactureLeaveType.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        annualDays: dto.annualDays,
        isPaid: dto.isPaid,
        isActive: dto.isActive,
      },
    });
    return { type: { ...type, annualDays: Number(type.annualDays) } };
  }

  async deleteLeaveType(tenantId: string, id: string) {
    const existing = await this.prisma.manufactureLeaveType.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Leave type not found');
    const used = await this.prisma.manufactureLeaveRequest.count({ where: { leaveTypeId: id } });
    if (used > 0) {
      await this.prisma.manufactureLeaveType.update({ where: { id }, data: { isActive: false } });
      return { deactivated: true };
    }
    await this.prisma.manufactureLeaveType.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Leave balances ────────────────────────────────────────────────────────

  async initEmployeeLeaveBalances(
    tenantId: string,
    employeeId: string,
    year?: number,
    opts?: { syncFromPolicy?: boolean },
  ) {
    await this.ensureLeaveTypes(tenantId);
    await this.ensureLeavePolicies(tenantId);
    const y = year ?? this.currentYear();
    const syncFromPolicy = opts?.syncFromPolicy ?? true;
    const types = await this.prisma.manufactureLeaveType.findMany({
      where: { tenantId, isActive: true },
    });
    const allottedMap = await this.allottedDaysMapForEmployee(tenantId, employeeId, types);
    for (const t of types) {
      const allotted = allottedMap.get(t.id) ?? Number(t.annualDays);
      const existing = await this.prisma.manufactureLeaveBalance.findUnique({
        where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: t.id, year: y } },
      });
      const used = existing ? Number(existing.used) : 0;
      await this.prisma.manufactureLeaveBalance.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: t.id, year: y } },
        create: {
          tenantId,
          employeeId,
          leaveTypeId: t.id,
          year: y,
          allotted,
          used: 0,
          remaining: allotted,
        },
        update: syncFromPolicy ? { allotted, remaining: Math.max(0, allotted - used) } : {},
      });
    }
  }

  async initLeaveBalancesBatch(
    tenantId: string,
    employeeId?: string,
    year?: number,
    syncFromPolicy = true,
  ) {
    const y = year ?? this.currentYear();
    const employees = employeeId
      ? await this.prisma.manufactureEmployee.findMany({
          where: { tenantId, id: employeeId, isActive: true },
          select: { id: true },
        })
      : await this.prisma.manufactureEmployee.findMany({
          where: { tenantId, isActive: true },
          select: { id: true },
        });
    for (const e of employees) {
      await this.initEmployeeLeaveBalances(tenantId, e.id, y, { syncFromPolicy });
    }
    return { year: y, employeesInitialized: employees.length, syncFromPolicy };
  }

  async updateLeaveBalance(tenantId: string, balanceId: string, allotted: number) {
    if (!Number.isFinite(allotted) || allotted < 0) {
      throw new BadRequestException('Allotted days must be a non-negative number');
    }
    const balance = await this.prisma.manufactureLeaveBalance.findFirst({
      where: { id: balanceId, tenantId },
    });
    if (!balance) throw new NotFoundException('Leave balance not found');
    const used = Number(balance.used);
    const remaining = Math.max(0, allotted - used);
    const updated = await this.prisma.manufactureLeaveBalance.update({
      where: { id: balanceId },
      data: { allotted, remaining },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        leaveType: { select: { id: true, code: true, name: true } },
      },
    });
    return {
      balance: {
        ...updated,
        allotted: Number(updated.allotted),
        used: Number(updated.used),
        remaining: Number(updated.remaining),
      },
    };
  }

  async listLeaveBalances(tenantId: string, employeeId?: string, year?: number) {
    const y = year ?? this.currentYear();
    const balances = await this.prisma.manufactureLeaveBalance.findMany({
      where: { tenantId, year: y, ...(employeeId ? { employeeId } : {}) },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        leaveType: { select: { id: true, code: true, name: true } },
      },
      orderBy: { employee: { fullName: 'asc' } },
    });
    return {
      balances: balances.map((b) => ({
        ...b,
        allotted: Number(b.allotted),
        used: Number(b.used),
        remaining: Number(b.remaining),
      })),
    };
  }

  // ─── Leave requests ──────────────────────────────────────────────────────────

  private leaveRequiresHrApproval(roleCode?: string | null) {
    const code = (roleCode ?? '').trim();
    return HR_ONLY_LEAVE_ROLE_CODES.has(code);
  }

  private async employeeIdsForRetailBranch(tenantId: string, retailBranchId: string) {
    const staff = await this.prisma.manufactureRetailBranchStaff.findMany({
      where: {
        tenantId,
        retailBranchId,
        approvalStatus: 'ACTIVE',
      },
      select: { employeeId: true },
    });
    return staff.map((s) => s.employeeId);
  }

  private async assertEmployeeOnRetailBranch(
    tenantId: string,
    retailBranchId: string,
    employeeId: string,
  ) {
    const link = await this.prisma.manufactureRetailBranchStaff.findFirst({
      where: {
        tenantId,
        retailBranchId,
        employeeId,
        approvalStatus: 'ACTIVE',
      },
    });
    if (!link) {
      throw new BadRequestException('Employee is not active staff on this branch');
    }
  }

  async listLeaveRequests(
    tenantId: string,
    status?: string,
    employeeId?: string,
    retailBranchId?: string,
  ) {
    let branchEmployeeIds: string[] | undefined;
    if (retailBranchId?.trim()) {
      const ids = await this.employeeIdsForRetailBranch(tenantId, retailBranchId.trim());
      if (!ids.length) {
        return { requests: [] };
      }
      const roleRows = await this.prisma.manufactureEmployee.findMany({
        where: { tenantId, id: { in: ids } },
        select: { id: true, roleCode: true },
      });
      branchEmployeeIds = roleRows
        .filter((e) => !this.leaveRequiresHrApproval(e.roleCode))
        .map((e) => e.id);
      if (!branchEmployeeIds.length) {
        return { requests: [] };
      }
    }

    const requests = await this.prisma.manufactureLeaveRequest.findMany({
      where: {
        tenantId,
        ...(employeeId ? { employeeId } : {}),
        ...(branchEmployeeIds ? { employeeId: { in: branchEmployeeIds } } : {}),
        ...(status ? { status: status as ManufactureLeaveRequestStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        leaveType: { select: { id: true, code: true, name: true } },
      },
    });
    return {
      requests: requests.map((r) => ({ ...r, days: Number(r.days) })),
    };
  }

  async applyLeave(
    tenantId: string,
    dto: {
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      days: number;
      reason?: string;
    },
    createdBy?: string,
  ) {
    const y = new Date(dto.fromDate).getFullYear();
    await this.initEmployeeLeaveBalances(tenantId, dto.employeeId, y);
    const balance = await this.prisma.manufactureLeaveBalance.findFirst({
      where: { tenantId, employeeId: dto.employeeId, leaveTypeId: dto.leaveTypeId, year: y },
    });
    if (balance && Number(balance.remaining) < dto.days) {
      throw new BadRequestException(`Insufficient leave balance (${balance.remaining} days left)`);
    }
    const request = await this.prisma.manufactureLeaveRequest.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        leaveTypeId: dto.leaveTypeId,
        fromDate: new Date(dto.fromDate),
        toDate: new Date(dto.toDate),
        days: dto.days,
        reason: dto.reason?.trim(),
        createdBy,
      },
      include: {
        employee: { select: { fullName: true } },
        leaveType: { select: { name: true } },
      },
    });
    return { request: { ...request, days: Number(request.days) } };
  }

  /** Employee withdraws own pending leave (no balance change — not approved yet). */
  async cancelLeaveRequestByEmployee(tenantId: string, employeeId: string, requestId: string) {
    const request = await this.prisma.manufactureLeaveRequest.findFirst({
      where: { id: requestId, tenantId, employeeId },
    });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== ManufactureLeaveRequestStatus.PENDING) {
      throw new BadRequestException('Only pending requests can be cancelled');
    }
    const updated = await this.prisma.manufactureLeaveRequest.update({
      where: { id: requestId },
      data: { status: ManufactureLeaveRequestStatus.CANCELLED },
    });
    return { request: { ...updated, days: Number(updated.days) } };
  }

  async reviewLeaveRequest(
    tenantId: string,
    id: string,
    dto: {
      status: 'APPROVED' | 'REJECTED';
      rejectionReason?: string;
      retailBranchId?: string;
    },
    approvedBy?: string,
  ) {
    const request = await this.prisma.manufactureLeaveRequest.findFirst({
      where: { id, tenantId },
      include: { leaveType: true },
    });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== ManufactureLeaveRequestStatus.PENDING) {
      throw new BadRequestException('Request already processed');
    }

    const requester = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, id: request.employeeId },
      select: { roleCode: true },
    });

    if (dto.retailBranchId?.trim()) {
      if (this.leaveRequiresHrApproval(requester?.roleCode)) {
        throw new BadRequestException(
          'Biller and branch manager leave is approved by HR on Manufacturing web (HRM → Leave), not on branch mobile.',
        );
      }
      await this.assertEmployeeOnRetailBranch(
        tenantId,
        dto.retailBranchId.trim(),
        request.employeeId,
      );
    }

    if (dto.status === 'REJECTED') {
      const updated = await this.prisma.manufactureLeaveRequest.update({
        where: { id },
        data: {
          status: ManufactureLeaveRequestStatus.REJECTED,
          rejectionReason: dto.rejectionReason?.trim(),
          approvedBy,
          approvedAt: new Date(),
        },
      });
      return { request: { ...updated, days: Number(updated.days) } };
    }

    const y = request.fromDate.getFullYear();
    const balance = await this.prisma.manufactureLeaveBalance.findFirst({
      where: {
        tenantId,
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
        year: y,
      },
    });
    const days = Number(request.days);
    if (balance && Number(balance.remaining) < days) {
      throw new BadRequestException('Insufficient leave balance');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const req = await tx.manufactureLeaveRequest.update({
        where: { id },
        data: {
          status: ManufactureLeaveRequestStatus.APPROVED,
          approvedBy,
          approvedAt: new Date(),
        },
      });
      if (balance) {
        const used = Number(balance.used) + days;
        const remaining = Number(balance.allotted) - used;
        await tx.manufactureLeaveBalance.update({
          where: { id: balance.id },
          data: { used, remaining },
        });
      }

      const from = request.fromDate;
      const to = request.toDate;
      const cursor = new Date(from);
      while (cursor <= to) {
        const workDate = new Date(cursor);
        await tx.manufactureEmployeeAttendance.upsert({
          where: {
            employeeId_workDate: { employeeId: request.employeeId, workDate },
          },
          create: {
            tenantId,
            employeeId: request.employeeId,
            workDate,
            status: ManufactureAttendanceStatus.LEAVE,
            notes: `Leave: ${request.leaveType.name}`,
            hoursWorked: 0,
          },
          update: {
            status: ManufactureAttendanceStatus.LEAVE,
            notes: `Leave: ${request.leaveType.name}`,
            hoursWorked: 0,
          },
        });
        cursor.setDate(cursor.getDate() + 1);
      }
      return req;
    });

    return { request: { ...updated, days: Number(updated.days) } };
  }

  /** Undo an approved leave — restores balance and clears leave attendance marks. */
  async revokeLeaveRequest(
    tenantId: string,
    id: string,
    reason?: string,
    revokedBy?: string,
  ) {
    const request = await this.prisma.manufactureLeaveRequest.findFirst({
      where: { id, tenantId },
      include: { leaveType: true },
    });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== ManufactureLeaveRequestStatus.APPROVED) {
      throw new BadRequestException('Only approved leave can be revoked');
    }

    const days = Number(request.days);
    const y = request.fromDate.getFullYear();
    const balance = await this.prisma.manufactureLeaveBalance.findFirst({
      where: {
        tenantId,
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
        year: y,
      },
    });

    const leaveNote = `Leave: ${request.leaveType.name}`;

    const updated = await this.prisma.$transaction(async (tx) => {
      const req = await tx.manufactureLeaveRequest.update({
        where: { id },
        data: {
          status: ManufactureLeaveRequestStatus.CANCELLED,
          rejectionReason: reason?.trim()
            ? `Revoked: ${reason.trim()}`
            : 'Revoked by HR',
          approvedBy: revokedBy ?? request.approvedBy,
          approvedAt: new Date(),
        },
      });

      if (balance) {
        const used = Math.max(0, Number(balance.used) - days);
        const remaining = Number(balance.allotted) - used;
        await tx.manufactureLeaveBalance.update({
          where: { id: balance.id },
          data: { used, remaining },
        });
      }

      const from = new Date(request.fromDate);
      const to = new Date(request.toDate);
      const cursor = new Date(from);
      while (cursor <= to) {
        const workDate = new Date(cursor);
        await tx.manufactureEmployeeAttendance.updateMany({
          where: {
            tenantId,
            employeeId: request.employeeId,
            workDate,
            status: ManufactureAttendanceStatus.LEAVE,
            notes: leaveNote,
          },
          data: {
            status: ManufactureAttendanceStatus.ABSENT,
            notes: 'Leave revoked',
            hoursWorked: 0,
          },
        });
        cursor.setDate(cursor.getDate() + 1);
      }

      return req;
    });

    return { request: { ...updated, days: Number(updated.days) } };
  }

  // ─── Advances ──────────────────────────────────────────────────────────────

  async listAdvances(tenantId: string, employeeId?: string) {
    const advances = await this.prisma.manufactureEmployeeAdvance.findMany({
      where: {
        tenantId,
        ...(employeeId ? { employeeId } : {}),
      },
      orderBy: { advanceDate: 'desc' },
      include: { employee: { select: { id: true, fullName: true, employeeCode: true } } },
    });
    return {
      advances: advances.map((a) => ({
        ...a,
        amount: Number(a.amount),
        recoveredAmount: Number(a.recoveredAmount),
        monthlyRecoveryAmount:
          a.monthlyRecoveryAmount != null ? Number(a.monthlyRecoveryAmount) : null,
        interestRatePctMonthly: Number(a.interestRatePctMonthly ?? 0),
        outstanding: round2(Number(a.amount) - Number(a.recoveredAmount)),
      })),
    };
  }

  async createAdvance(
    tenantId: string,
    dto: {
      employeeId: string;
      amount: number;
      reason?: string;
      advanceDate?: string;
      recoveryMode?: string;
      monthlyRecoveryAmount?: number;
      interestRatePctMonthly?: number;
    },
    createdBy?: string,
  ) {
    const recoveryMode =
      (dto.recoveryMode as ManufactureAdvanceRecoveryMode) ??
      ManufactureAdvanceRecoveryMode.AUTO_CAP;
    if (
      recoveryMode === ManufactureAdvanceRecoveryMode.FIXED_MONTHLY &&
      (dto.monthlyRecoveryAmount == null || dto.monthlyRecoveryAmount <= 0)
    ) {
      throw new BadRequestException('Monthly recovery amount is required for fixed monthly mode');
    }
    const advance = await this.prisma.manufactureEmployeeAdvance.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        amount: dto.amount,
        reason: dto.reason?.trim(),
        advanceDate: dto.advanceDate ? new Date(dto.advanceDate) : new Date(),
        recoveryMode,
        monthlyRecoveryAmount:
          recoveryMode === ManufactureAdvanceRecoveryMode.FIXED_MONTHLY
            ? dto.monthlyRecoveryAmount
            : null,
        interestRatePctMonthly: dto.interestRatePctMonthly ?? 0,
        createdBy,
      },
    });
    return {
      advance: {
        ...advance,
        amount: Number(advance.amount),
        recoveredAmount: Number(advance.recoveredAmount),
        monthlyRecoveryAmount:
          advance.monthlyRecoveryAmount != null ? Number(advance.monthlyRecoveryAmount) : null,
        interestRatePctMonthly: Number(advance.interestRatePctMonthly ?? 0),
      },
    };
  }

  async planAdvanceForPayroll(
    tenantId: string,
    employeeId: string,
    wageType: ManufactureWageType,
    baseForCap: number,
  ) {
    const advances = await this.prisma.manufactureEmployeeAdvance.findMany({
      where: {
        tenantId,
        employeeId,
        status: {
          in: [ManufactureAdvanceStatus.OPEN, ManufactureAdvanceStatus.PARTIALLY_RECOVERED],
        },
      },
      orderBy: { advanceDate: 'asc' },
    });
    return planAdvancePayrollDeduction(advances, wageType, baseForCap);
  }

  async getOutstandingAdvance(tenantId: string, employeeId: string) {
    const advances = await this.prisma.manufactureEmployeeAdvance.findMany({
      where: {
        tenantId,
        employeeId,
        status: { in: [ManufactureAdvanceStatus.OPEN, ManufactureAdvanceStatus.PARTIALLY_RECOVERED] },
      },
    });
    return advances.reduce(
      (sum, a) => sum + round2(Number(a.amount) - Number(a.recoveredAmount)),
      0,
    );
  }

  async recoverAdvance(
    tx: Prisma.TransactionClient,
    tenantId: string,
    employeeId: string,
    amount: number,
  ) {
    let remaining = amount;
    const advances = await tx.manufactureEmployeeAdvance.findMany({
      where: {
        tenantId,
        employeeId,
        status: { in: [ManufactureAdvanceStatus.OPEN, ManufactureAdvanceStatus.PARTIALLY_RECOVERED] },
      },
      orderBy: { advanceDate: 'asc' },
    });
    for (const adv of advances) {
      if (remaining <= 0) break;
      const outstanding = round2(Number(adv.amount) - Number(adv.recoveredAmount));
      const recover = Math.min(remaining, outstanding);
      const newRecovered = round2(Number(adv.recoveredAmount) + recover);
      const status =
        newRecovered >= Number(adv.amount)
          ? ManufactureAdvanceStatus.CLOSED
          : ManufactureAdvanceStatus.PARTIALLY_RECOVERED;
      await tx.manufactureEmployeeAdvance.update({
        where: { id: adv.id },
        data: { recoveredAmount: newRecovered, status },
      });
      remaining = round2(remaining - recover);
    }
    return round2(amount - remaining);
  }

  // ─── Fines / deductions ────────────────────────────────────────────────────

  async listDeductions(tenantId: string, employeeId?: string, pendingOnly = false) {
    const deductions = await this.prisma.manufactureEmployeeDeduction.findMany({
      where: {
        tenantId,
        ...(employeeId ? { employeeId } : {}),
        ...(pendingOnly ? { isRecovered: false } : {}),
      },
      orderBy: { deductionDate: 'desc' },
      include: { employee: { select: { id: true, fullName: true, employeeCode: true } } },
    });
    return {
      deductions: deductions.map((d) => ({
        ...d,
        amount: Number(d.amount),
        recoveredAmount: Number(d.recoveredAmount ?? 0),
        monthlyAmount: d.monthlyAmount != null ? Number(d.monthlyAmount) : null,
      })),
    };
  }

  async createDeduction(
    tenantId: string,
    dto: {
      employeeId: string;
      deductionType: string;
      amount: number;
      reason?: string;
      deductionDate?: string;
      schedule?: string;
      monthlyAmount?: number;
    },
    createdBy?: string,
  ) {
    const schedule =
      (dto.schedule as ManufactureDeductionSchedule) ?? ManufactureDeductionSchedule.ONE_TIME;
    if (
      schedule === ManufactureDeductionSchedule.MONTHLY &&
      (dto.monthlyAmount == null || dto.monthlyAmount <= 0)
    ) {
      throw new BadRequestException('Monthly amount is required for monthly deduction schedule');
    }
    const deduction = await this.prisma.manufactureEmployeeDeduction.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        deductionType: dto.deductionType as ManufactureDeductionType,
        amount: dto.amount,
        schedule,
        monthlyAmount:
          schedule === ManufactureDeductionSchedule.MONTHLY ? dto.monthlyAmount : null,
        reason: dto.reason?.trim(),
        deductionDate: dto.deductionDate ? new Date(dto.deductionDate) : new Date(),
        createdBy,
      },
    });
    return {
      deduction: {
        ...deduction,
        amount: Number(deduction.amount),
        recoveredAmount: Number(deduction.recoveredAmount ?? 0),
        monthlyAmount: deduction.monthlyAmount != null ? Number(deduction.monthlyAmount) : null,
      },
    };
  }

  /** Other / scheduled deductions (not fines) due this payroll. */
  async getOtherDeductionSlice(tenantId: string, employeeId: string) {
    const rows = await this.prisma.manufactureEmployeeDeduction.findMany({
      where: {
        tenantId,
        employeeId,
        isRecovered: false,
        deductionType: { in: [ManufactureDeductionType.OTHER, ManufactureDeductionType.ADVANCE_RECOVERY] },
      },
      orderBy: { deductionDate: 'asc' },
    });
    let total = 0;
    for (const row of rows) {
      const pending = round2(Number(row.amount) - Number(row.recoveredAmount ?? 0));
      if (pending <= 0) continue;
      if (row.schedule === ManufactureDeductionSchedule.MONTHLY) {
        const emi = row.monthlyAmount != null ? Number(row.monthlyAmount) : pending;
        total = round2(total + Math.min(emi, pending));
      } else {
        total = round2(total + pending);
      }
    }
    return total;
  }

  async recoverOtherDeductions(
    tx: Prisma.TransactionClient,
    tenantId: string,
    employeeId: string,
    maxAmount: number,
  ) {
    let remaining = maxAmount;
    const rows = await tx.manufactureEmployeeDeduction.findMany({
      where: {
        tenantId,
        employeeId,
        isRecovered: false,
        deductionType: { in: [ManufactureDeductionType.OTHER, ManufactureDeductionType.ADVANCE_RECOVERY] },
      },
      orderBy: { deductionDate: 'asc' },
    });
    let recovered = 0;
    for (const row of rows) {
      if (remaining <= 0) break;
      const pending = round2(Number(row.amount) - Number(row.recoveredAmount ?? 0));
      if (pending <= 0) continue;
      const take = Math.min(remaining, pending);
      const newRecovered = round2(Number(row.recoveredAmount ?? 0) + take);
      const closed = newRecovered >= Number(row.amount);
      await tx.manufactureEmployeeDeduction.update({
        where: { id: row.id },
        data: {
          recoveredAmount: newRecovered,
          isRecovered: closed,
        },
      });
      remaining = round2(remaining - take);
      recovered = round2(recovered + take);
    }
    return recovered;
  }

  async getPendingFines(tenantId: string, employeeId: string) {
    const rows = await this.prisma.manufactureEmployeeDeduction.findMany({
      where: {
        tenantId,
        employeeId,
        isRecovered: false,
        deductionType: ManufactureDeductionType.FINE,
      },
    });
    return rows.reduce((s, r) => s + Number(r.amount), 0);
  }

  async recoverFines(
    tx: Prisma.TransactionClient,
    tenantId: string,
    employeeId: string,
    maxAmount: number,
  ) {
    const fines = await tx.manufactureEmployeeDeduction.findMany({
      where: {
        tenantId,
        employeeId,
        isRecovered: false,
        deductionType: ManufactureDeductionType.FINE,
      },
      orderBy: { deductionDate: 'asc' },
    });
    let remaining = maxAmount;
    let recovered = 0;
    for (const fine of fines) {
      if (remaining <= 0) break;
      const amt = Number(fine.amount);
      if (amt <= remaining) {
        await tx.manufactureEmployeeDeduction.update({
          where: { id: fine.id },
          data: { isRecovered: true },
        });
        remaining = round2(remaining - amt);
        recovered = round2(recovered + amt);
      }
    }
    return recovered;
  }

  // ─── Exit clearance ────────────────────────────────────────────────────────

  async listExitClearances(tenantId: string, status?: string) {
    const rows = await this.prisma.manufactureExitClearance.findMany({
      where: {
        tenantId,
        ...(status ? { status: status as ManufactureExitClearanceStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, department: true } },
      },
    });
    return {
      clearances: rows.map((r) => ({
        ...r,
        finalSettlement: r.finalSettlement != null ? Number(r.finalSettlement) : null,
      })),
    };
  }

  async initiateExit(
    tenantId: string,
    dto: {
      employeeId: string;
      resignedAt: string;
      lastWorkingDate: string;
      noticeServedDays?: number;
      notes?: string;
    },
    createdBy?: string,
  ) {
    const checklist = EXIT_CHECKLIST_TEMPLATE.map((item) => ({
      ...item,
      done: false,
      doneAt: null,
      notes: null,
    }));
    const clearance = await this.prisma.$transaction(async (tx) => {
      await tx.manufactureEmployee.update({
        where: { id: dto.employeeId },
        data: {
          resignedAt: new Date(dto.resignedAt),
          lastWorkingDate: dto.lastWorkingDate ? new Date(dto.lastWorkingDate) : undefined,
        },
      });
      return tx.manufactureExitClearance.create({
        data: {
          tenantId,
          employeeId: dto.employeeId,
          resignedAt: new Date(dto.resignedAt),
          lastWorkingDate: new Date(dto.lastWorkingDate),
          noticeServedDays: dto.noticeServedDays,
          notes: dto.notes?.trim(),
          status: ManufactureExitClearanceStatus.IN_PROGRESS,
          checklist: checklist as Prisma.InputJsonValue,
          createdBy,
        },
        include: { employee: { select: { fullName: true, employeeCode: true } } },
      });
    });
    return {
      clearance: {
        ...clearance,
        finalSettlement: clearance.finalSettlement != null ? Number(clearance.finalSettlement) : null,
      },
    };
  }

  async updateExitChecklist(
    tenantId: string,
    id: string,
    dto: { checklist: Array<{ key: string; done: boolean; notes?: string }>; finalSettlement?: number; notes?: string },
  ) {
    const existing = await this.prisma.manufactureExitClearance.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Exit clearance not found');
    const current = (existing.checklist as Array<Record<string, unknown>>) ?? [];
    const merged = current.map((item) => {
      const upd = dto.checklist.find((c) => c.key === item.key);
      if (!upd) return item;
      return {
        ...item,
        done: upd.done,
        doneAt: upd.done ? new Date().toISOString() : null,
        notes: upd.notes ?? item.notes,
      };
    });
    const allDone = merged.every((i) => i.done);
    const clearance = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.manufactureExitClearance.update({
        where: { id },
        data: {
          checklist: merged as Prisma.InputJsonValue,
          finalSettlement: dto.finalSettlement,
          notes: dto.notes?.trim() ?? existing.notes,
          status: allDone ? ManufactureExitClearanceStatus.CLEARED : ManufactureExitClearanceStatus.IN_PROGRESS,
          clearedAt: allDone ? new Date() : null,
        },
        include: { employee: { select: { fullName: true, employeeCode: true } } },
      });
      if (allDone) {
        await tx.manufactureEmployee.update({
          where: { id: existing.employeeId },
          data: { isActive: false },
        });
      }
      return updated;
    });
    return {
      clearance: {
        ...clearance,
        finalSettlement: clearance.finalSettlement != null ? Number(clearance.finalSettlement) : null,
      },
    };
  }
}
