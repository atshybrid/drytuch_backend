import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufactureEmployeeBranchMovementStatus,
  ManufactureEmployeeBranchMovementType,
  ManufactureRetailBranchStaffRole,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { istCalendarDate, parseIstCalendarDate } from './manufacturing-date.util';
import { assertSingleBranchManagerSlot } from './manufacturing-branch-handover.util';
import { syncUserOrgFromEmployee } from './manufacturing-hrm-org-sync.util';

@Injectable()
export class ManufacturingEmployeeMovementService {
  constructor(private readonly prisma: PrismaService) {}

  async listMovements(
    tenantId: string,
    filters?: { status?: string; employeeId?: string; movementType?: string },
  ) {
    const rows = await this.prisma.manufactureEmployeeBranchMovement.findMany({
      where: {
        tenantId,
        ...(filters?.status
          ? { status: filters.status as ManufactureEmployeeBranchMovementStatus }
          : {}),
        ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
        ...(filters?.movementType
          ? { movementType: filters.movementType as ManufactureEmployeeBranchMovementType }
          : {}),
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, mobile: true } },
        fromRetailBranch: { select: { id: true, code: true, name: true } },
        toRetailBranch: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { movements: rows.map((r) => this.mapRow(r)) };
  }

  async createMovement(
    tenantId: string,
    userId: string,
    dto: {
      movementType: 'TRANSFER' | 'DEPUTATION';
      employeeId: string;
      fromRetailBranchId?: string;
      toRetailBranchId: string;
      staffRole: ManufactureRetailBranchStaffRole;
      toLegalEntityId?: string;
      startDate: string;
      endDate?: string;
      notes?: string;
    },
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: dto.employeeId, tenantId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const toBranch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: dto.toRetailBranchId, tenantId },
    });
    if (!toBranch) throw new NotFoundException('Destination retail branch not found');

    const movementType =
      dto.movementType === 'DEPUTATION'
        ? ManufactureEmployeeBranchMovementType.DEPUTATION
        : ManufactureEmployeeBranchMovementType.TRANSFER;

    if (movementType === ManufactureEmployeeBranchMovementType.DEPUTATION && !dto.endDate) {
      throw new BadRequestException('Deputation requires an end date');
    }
    if (movementType === ManufactureEmployeeBranchMovementType.TRANSFER && dto.endDate) {
      throw new BadRequestException('Transfer does not use an end date — use deputation for temporary assignment');
    }

    let fromRetailBranchId = dto.fromRetailBranchId?.trim() || null;
    if (!fromRetailBranchId) {
      const home = await this.prisma.manufactureRetailBranchStaff.findFirst({
        where: {
          tenantId,
          employeeId: dto.employeeId,
          approvalStatus: 'ACTIVE',
        },
        orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
      });
      fromRetailBranchId = home?.retailBranchId ?? null;
    }

    if (fromRetailBranchId === dto.toRetailBranchId) {
      throw new BadRequestException('From and to branch must differ');
    }

    if (dto.staffRole === 'MANAGER') {
      const slot = await assertSingleBranchManagerSlot(
        this.prisma,
        tenantId,
        dto.toRetailBranchId,
        dto.employeeId,
      );
      if (!slot.ok) throw new ConflictException(slot.message);
    }

    const row = await this.prisma.manufactureEmployeeBranchMovement.create({
      data: {
        tenantId,
        movementType,
        employeeId: dto.employeeId,
        fromRetailBranchId,
        toRetailBranchId: dto.toRetailBranchId,
        staffRole: dto.staffRole,
        toLegalEntityId: dto.toLegalEntityId?.trim() || null,
        startDate: parseIstCalendarDate(dto.startDate),
        endDate: dto.endDate ? parseIstCalendarDate(dto.endDate) : null,
        status: ManufactureEmployeeBranchMovementStatus.PENDING,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, mobile: true } },
        fromRetailBranch: { select: { id: true, code: true, name: true } },
        toRetailBranch: { select: { id: true, code: true, name: true } },
      },
    });

    return { movement: this.mapRow(row) };
  }

  async approveMovement(tenantId: string, movementId: string, userId: string) {
    const row = await this.prisma.manufactureEmployeeBranchMovement.findFirst({
      where: { id: movementId, tenantId },
    });
    if (!row) throw new NotFoundException('Movement not found');
    if (row.status !== ManufactureEmployeeBranchMovementStatus.PENDING) {
      throw new BadRequestException(`Movement is ${row.status}`);
    }

    if (row.movementType === ManufactureEmployeeBranchMovementType.TRANSFER) {
      await this.applyPermanentTransfer(tenantId, row, userId);
    }

    const updated = await this.prisma.manufactureEmployeeBranchMovement.update({
      where: { id: movementId },
      data: {
        status: ManufactureEmployeeBranchMovementStatus.APPROVED,
        approvedBy: userId,
        approvedAt: new Date(),
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, mobile: true } },
        fromRetailBranch: { select: { id: true, code: true, name: true } },
        toRetailBranch: { select: { id: true, code: true, name: true } },
      },
    });

    return { movement: this.mapRow(updated) };
  }

  async rejectMovement(tenantId: string, movementId: string, reason: string, userId: string) {
    const row = await this.prisma.manufactureEmployeeBranchMovement.findFirst({
      where: { id: movementId, tenantId },
    });
    if (!row) throw new NotFoundException('Movement not found');
    if (row.status !== ManufactureEmployeeBranchMovementStatus.PENDING) {
      throw new BadRequestException(`Movement is ${row.status}`);
    }

    const updated = await this.prisma.manufactureEmployeeBranchMovement.update({
      where: { id: movementId },
      data: {
        status: ManufactureEmployeeBranchMovementStatus.REJECTED,
        rejectedReason: reason.trim(),
        approvedBy: userId,
        approvedAt: new Date(),
      },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, mobile: true } },
        fromRetailBranch: { select: { id: true, code: true, name: true } },
        toRetailBranch: { select: { id: true, code: true, name: true } },
      },
    });

    return { movement: this.mapRow(updated) };
  }

  private async applyPermanentTransfer(
    tenantId: string,
    row: {
      employeeId: string;
      fromRetailBranchId: string | null;
      toRetailBranchId: string;
      staffRole: ManufactureRetailBranchStaffRole;
      toLegalEntityId: string | null;
    },
    userId: string,
  ) {
    if (row.fromRetailBranchId) {
      await this.prisma.manufactureRetailBranchStaff.deleteMany({
        where: { tenantId, retailBranchId: row.fromRetailBranchId, employeeId: row.employeeId },
      });
    } else {
      await this.prisma.manufactureRetailBranchStaff.deleteMany({
        where: { tenantId, employeeId: row.employeeId },
      });
    }

    const dest = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: row.toRetailBranchId, tenantId },
      select: { branchId: true },
    });
    const identityBranch = dest
      ? await this.prisma.branch.findFirst({
          where: { id: dest.branchId, tenantId },
          select: { legalEntityId: true },
        })
      : null;

    if (row.staffRole === 'MANAGER') {
      const slot = await assertSingleBranchManagerSlot(
        this.prisma,
        tenantId,
        row.toRetailBranchId,
        row.employeeId,
      );
      if (!slot.ok) throw new ConflictException(slot.message);
    }

    await this.prisma.manufactureRetailBranchStaff.upsert({
      where: {
        tenantId_retailBranchId_employeeId: {
          tenantId,
          retailBranchId: row.toRetailBranchId,
          employeeId: row.employeeId,
        },
      },
      create: {
        tenantId,
        retailBranchId: row.toRetailBranchId,
        employeeId: row.employeeId,
        staffRole: row.staffRole,
        isPrimary: true,
        approvalStatus: 'ACTIVE',
        approvedBy: userId,
        approvedAt: new Date(),
        createdBy: userId,
      },
      update: {
        staffRole: row.staffRole,
        isPrimary: true,
        approvalStatus: 'ACTIVE',
        approvedBy: userId,
        approvedAt: new Date(),
      },
    });

    const legalEntityId = row.toLegalEntityId ?? identityBranch?.legalEntityId ?? null;
    await this.prisma.manufactureEmployee.update({
      where: { id: row.employeeId },
      data: {
        workPlacement: 'TRADE_BRANCH',
        ...(legalEntityId ? { legalEntityId } : {}),
      },
    });
    await syncUserOrgFromEmployee(this.prisma, tenantId, row.employeeId);
  }

  /** Active deputation covering today (IST). */
  async findActiveDeputation(tenantId: string, employeeId: string, onDate = istCalendarDate()) {
    const day = parseIstCalendarDate(onDate);
    return this.prisma.manufactureEmployeeBranchMovement.findFirst({
      where: {
        tenantId,
        employeeId,
        movementType: ManufactureEmployeeBranchMovementType.DEPUTATION,
        status: ManufactureEmployeeBranchMovementStatus.APPROVED,
        startDate: { lte: day },
        OR: [{ endDate: null }, { endDate: { gte: day } }],
      },
      orderBy: { startDate: 'desc' },
    });
  }

  private mapRow(row: {
    id: string;
    movementType: ManufactureEmployeeBranchMovementType;
    employeeId: string;
    fromRetailBranchId: string | null;
    toRetailBranchId: string;
    staffRole: ManufactureRetailBranchStaffRole;
    toLegalEntityId: string | null;
    startDate: Date;
    endDate: Date | null;
    status: ManufactureEmployeeBranchMovementStatus;
    notes: string | null;
    rejectedReason: string | null;
    approvedAt: Date | null;
    createdAt: Date;
    employee: { id: string; fullName: string; employeeCode: string; mobile: string | null };
    fromRetailBranch: { id: string; code: string; name: string } | null;
    toRetailBranch: { id: string; code: string; name: string };
  }) {
    return {
      id: row.id,
      movementType: row.movementType,
      employeeId: row.employeeId,
      employee: row.employee,
      fromRetailBranchId: row.fromRetailBranchId,
      fromRetailBranch: row.fromRetailBranch,
      toRetailBranchId: row.toRetailBranchId,
      toRetailBranch: row.toRetailBranch,
      staffRole: row.staffRole,
      toLegalEntityId: row.toLegalEntityId,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate?.toISOString().slice(0, 10) ?? null,
      status: row.status,
      notes: row.notes,
      rejectedReason: row.rejectedReason,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
