import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ManufactureBranchAuditorTravelStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingBranchAuditService } from './manufacturing-branch-audit.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';

@Injectable()
export class ManufacturingBranchAuditorDeskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branches: ManufacturingBranchService,
    private readonly audits: ManufacturingBranchAuditService,
  ) {}

  async getMyContext(tenantId: string, userId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        roleCode: true,
        legalEntityId: true,
      },
    });
    if (!employee) throw new NotFoundException('No employee profile for your login');

    const branchRows = await this.listAuditorBranches(tenantId, employee);
    const recentVisits = await this.prisma.manufactureBranchAuditorVisit.findMany({
      where: { tenantId, employeeId: employee.id },
      orderBy: { visitedAt: 'desc' },
      take: 10,
      include: { retailBranch: { select: { id: true, code: true, name: true } } },
    });

    const openAudits = await this.prisma.manufactureRetailBranchStockAudit.count({
      where: {
        tenantId,
        auditorEmployeeId: employee.id,
        status: { in: ['DRAFT', 'SUBMITTED', 'ACCOUNTANT_APPROVED'] },
      },
    });

    return {
      employee,
      branches: branchRows,
      recentVisits: recentVisits.map((v) => ({
        id: v.id,
        visitedAt: v.visitedAt.toISOString(),
        branch: v.retailBranch,
        notes: v.notes,
      })),
      openAudits,
    };
  }

  async recordVisit(
    tenantId: string,
    userId: string,
    branchId: string,
    dto: { latitude?: number; longitude?: number; notes?: string },
  ) {
    const employee = await this.requireAuditorEmployee(tenantId, userId);
    await this.branches.getRetailBranch(tenantId, branchId);
    const visit = await this.prisma.manufactureBranchAuditorVisit.create({
      data: {
        tenantId,
        retailBranchId: branchId,
        employeeId: employee.id,
        latitude: dto.latitude,
        longitude: dto.longitude,
        notes: dto.notes?.trim()?.slice(0, 300),
      },
      include: { retailBranch: { select: { id: true, code: true, name: true } } },
    });
    return {
      visit: {
        id: visit.id,
        visitedAt: visit.visitedAt.toISOString(),
        branch: visit.retailBranch,
      },
    };
  }

  async startAudit(
    tenantId: string,
    userId: string,
    branchId: string,
    notes?: string,
    geo?: { latitude?: number; longitude?: number },
  ) {
    const employee = await this.requireAuditorEmployee(tenantId, userId);
    await this.recordVisit(tenantId, userId, branchId, {
      notes: notes?.trim() || 'Audit started',
      latitude: geo?.latitude,
      longitude: geo?.longitude,
    });
    return this.audits.createAudit(
      tenantId,
      branchId,
      { auditorEmployeeId: employee.id, notes },
      userId,
    );
  }

  async myAudits(tenantId: string, userId: string) {
    const employee = await this.requireAuditorEmployee(tenantId, userId);
    return this.audits.listAuditsForAuditor(tenantId, employee.id);
  }

  async listTravelClaims(tenantId: string, userId: string) {
    const employee = await this.requireAuditorEmployee(tenantId, userId);
    const rows = await this.prisma.manufactureBranchAuditorTravelClaim.findMany({
      where: { tenantId, employeeId: employee.id },
      orderBy: { claimDate: 'desc' },
      take: 60,
      include: { retailBranch: { select: { id: true, code: true, name: true } } },
    });
    return {
      claims: rows.map((c) => ({
        id: c.id,
        claimDate: c.claimDate.toISOString().slice(0, 10),
        taAmount: Number(c.taAmount),
        daAmount: Number(c.daAmount),
        distanceKm: c.distanceKm != null ? Number(c.distanceKm) : null,
        status: c.status,
        notes: c.notes,
        proofUrl: c.proofUrl,
        branch: c.retailBranch,
      })),
    };
  }

  async upsertTravelClaim(
    tenantId: string,
    userId: string,
    dto: {
      id?: string;
      retailBranchId?: string;
      claimDate?: string;
      taAmount?: number;
      daAmount?: number;
      distanceKm?: number;
      notes?: string;
      proofUrl?: string;
      submit?: boolean;
    },
  ) {
    const employee = await this.requireAuditorEmployee(tenantId, userId);
    const ta = Math.max(0, dto.taAmount ?? 0);
    const da = Math.max(0, dto.daAmount ?? 0);
    if (ta + da <= 0) throw new BadRequestException('Enter TA or DA amount');

    if (dto.id) {
      const existing = await this.prisma.manufactureBranchAuditorTravelClaim.findFirst({
        where: { id: dto.id, tenantId, employeeId: employee.id },
      });
      if (!existing) throw new NotFoundException('Claim not found');
      if (existing.status !== ManufactureBranchAuditorTravelStatus.DRAFT) {
        throw new BadRequestException('Only draft claims can be edited');
      }
      const updated = await this.prisma.manufactureBranchAuditorTravelClaim.update({
        where: { id: dto.id },
        data: {
          retailBranchId: dto.retailBranchId ?? existing.retailBranchId,
          claimDate: dto.claimDate ? new Date(dto.claimDate) : existing.claimDate,
          taAmount: ta,
          daAmount: da,
          distanceKm: dto.distanceKm,
          notes: dto.notes?.trim(),
          proofUrl: dto.proofUrl ?? existing.proofUrl,
          status: dto.submit ? ManufactureBranchAuditorTravelStatus.SUBMITTED : existing.status,
          submittedAt: dto.submit ? new Date() : existing.submittedAt,
        },
      });
      return { claim: updated };
    }

    const created = await this.prisma.manufactureBranchAuditorTravelClaim.create({
      data: {
        tenantId,
        employeeId: employee.id,
        retailBranchId: dto.retailBranchId,
        claimDate: dto.claimDate ? new Date(dto.claimDate) : new Date(),
        taAmount: ta,
        daAmount: da,
        distanceKm: dto.distanceKm,
        notes: dto.notes?.trim(),
        proofUrl: dto.proofUrl,
        status: dto.submit
          ? ManufactureBranchAuditorTravelStatus.SUBMITTED
          : ManufactureBranchAuditorTravelStatus.DRAFT,
        submittedAt: dto.submit ? new Date() : undefined,
        createdBy: userId,
      },
    });
    return { claim: created };
  }

  async listBranchStaff(tenantId: string, retailBranchId: string) {
    const branch = await this.branches.getRetailBranch(tenantId, retailBranchId);
    const row = branch as {
      branch?: {
        staff?: Array<{
          employee: { id: string; fullName: string; employeeCode: string };
          staffRole: string;
        }>;
      };
    };
    const staff = row.branch?.staff ?? [];
    return {
      employees: staff.map((s) => ({
        id: s.employee.id,
        fullName: s.employee.fullName,
        employeeCode: s.employee.employeeCode,
        staffRole: s.staffRole,
      })),
    };
  }

  async listPendingTravelClaims(tenantId: string) {
    const rows = await this.prisma.manufactureBranchAuditorTravelClaim.findMany({
      where: { tenantId, status: ManufactureBranchAuditorTravelStatus.SUBMITTED },
      orderBy: { submittedAt: 'asc' },
      take: 100,
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
    });
    return {
      claims: rows.map((c) => ({
        id: c.id,
        claimDate: c.claimDate.toISOString().slice(0, 10),
        taAmount: Number(c.taAmount),
        daAmount: Number(c.daAmount),
        total: Number(c.taAmount) + Number(c.daAmount),
        distanceKm: c.distanceKm != null ? Number(c.distanceKm) : null,
        notes: c.notes,
        proofUrl: c.proofUrl,
        employee: c.employee,
        branch: c.retailBranch,
      })),
    };
  }

  async approveTravelClaim(tenantId: string, claimId: string, userId: string) {
    const row = await this.prisma.manufactureBranchAuditorTravelClaim.findFirst({
      where: { id: claimId, tenantId },
    });
    if (!row) throw new NotFoundException('Claim not found');
    if (row.status !== ManufactureBranchAuditorTravelStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted claims can be approved');
    }
    await this.prisma.manufactureBranchAuditorTravelClaim.update({
      where: { id: claimId },
      data: {
        status: ManufactureBranchAuditorTravelStatus.APPROVED,
        approvedAt: new Date(),
        approvedBy: userId,
      },
    });
    return { ok: true };
  }

  async rejectTravelClaim(tenantId: string, claimId: string, userId: string, reason?: string) {
    const row = await this.prisma.manufactureBranchAuditorTravelClaim.findFirst({
      where: { id: claimId, tenantId },
    });
    if (!row) throw new NotFoundException('Claim not found');
    if (row.status !== ManufactureBranchAuditorTravelStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted claims can be rejected');
    }
    await this.prisma.manufactureBranchAuditorTravelClaim.update({
      where: { id: claimId },
      data: {
        status: ManufactureBranchAuditorTravelStatus.REJECTED,
        approvedAt: new Date(),
        approvedBy: userId,
        notes: reason?.trim() ? `${row.notes ?? ''}\nRejected: ${reason.trim()}`.trim() : row.notes,
      },
    });
    return { ok: true };
  }

  private async listAuditorBranches(
    tenantId: string,
    employee: { id: string; legalEntityId: string | null },
  ) {
    const listed = await this.branches.listRetailBranches(tenantId, 'ACTIVE');
    const rows = (listed as {
      branches: Array<{ id: string; code: string; name: string; branchId: string }>;
    }).branches;
    const mapRows = () => rows.map((b) => ({ id: b.id, code: b.code, name: b.name }));

    let legalEntityId = employee.legalEntityId;
    if (!legalEntityId) {
      const link = await this.prisma.manufactureRetailBranchStaff.findFirst({
        where: {
          tenantId,
          employeeId: employee.id,
          approvalStatus: { in: ['ACTIVE', 'PENDING_APPROVAL'] },
        },
        orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
        include: { retailBranch: { select: { branchId: true } } },
      });
      if (link?.retailBranch?.branchId) {
        const identity = await this.prisma.branch.findFirst({
          where: { id: link.retailBranch.branchId, tenantId },
          select: { legalEntityId: true },
        });
        legalEntityId = identity?.legalEntityId ?? null;
      }
    }

    if (!legalEntityId) {
      return mapRows();
    }

    const identityBranches = await this.prisma.branch.findMany({
      where: { tenantId, legalEntityId, deletedAt: null },
      select: { id: true },
    });
    const allowed = new Set(identityBranches.map((b) => b.id));
    const filtered = rows.filter((b) => allowed.has(b.branchId));
    if (!filtered.length && rows.length) {
      return mapRows();
    }
    return filtered.map((b) => ({ id: b.id, code: b.code, name: b.name }));
  }

  private async requireAuditorEmployee(tenantId: string, userId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee profile not found');
    return employee;
  }
}
