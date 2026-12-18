import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ManufactureRetailAuditStatus,
  ManufactureRetailAuditVarianceType,
  ManufactureRetailDamageDeductionTarget,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufactureDeductionType } from '@prisma/client';
import { round2 } from './manufacturing-branch-incentive.util';

@Injectable()
export class ManufacturingBranchAuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branches: ManufacturingBranchService,
    private readonly inventory: InventoryRepository,
  ) {}

  async listAuditsForAuditor(tenantId: string, auditorEmployeeId: string, limit = 40) {
    const audits = await this.prisma.manufactureRetailBranchStockAudit.findMany({
      where: { tenantId, auditorEmployeeId },
      include: {
        auditor: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
        lines: { select: { id: true } },
      },
      orderBy: { auditDate: 'desc' },
      take: limit,
    });
    return {
      audits: audits.map((a) => ({
        id: a.id,
        retailBranchId: a.retailBranchId,
        auditDate: a.auditDate.toISOString().slice(0, 10),
        status: a.status,
        totalVarianceValue: Number(a.totalVarianceValue),
        totalDeduction: Number(a.totalDeduction),
        lineCount: a.lines.length,
        branch: a.retailBranch,
      })),
    };
  }

  async listPendingApprovals(tenantId: string, stage: 'accounts' | 'owner') {
    const status =
      stage === 'accounts'
        ? ManufactureRetailAuditStatus.SUBMITTED
        : ManufactureRetailAuditStatus.ACCOUNTANT_APPROVED;
    const audits = await this.prisma.manufactureRetailBranchStockAudit.findMany({
      where: { tenantId, status },
      include: {
        auditor: { select: { id: true, fullName: true, employeeCode: true } },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
      orderBy: { submittedAt: 'asc' },
      take: 100,
    });
    return {
      audits: audits.map((a) => ({
        id: a.id,
        retailBranchId: a.retailBranchId,
        auditDate: a.auditDate.toISOString().slice(0, 10),
        status: a.status,
        totalVarianceValue: Number(a.totalVarianceValue),
        totalDeduction: Number(a.totalDeduction),
        submittedAt: a.submittedAt?.toISOString() ?? null,
        auditor: a.auditor,
        branch: a.retailBranch,
      })),
    };
  }

  async listAudits(tenantId: string, branchId: string) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const audits = await this.prisma.manufactureRetailBranchStockAudit.findMany({
      where: { tenantId, retailBranchId: branchId },
      include: {
        auditor: { select: { id: true, fullName: true, employeeCode: true } },
        lines: true,
      },
      orderBy: { auditDate: 'desc' },
    });
    return { audits: audits.map((a) => this.mapAudit(a)) };
  }

  async getAudit(tenantId: string, auditId: string) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
      include: {
        auditor: { select: { id: true, fullName: true, employeeCode: true } },
        lines: true,
        retailBranch: { select: { id: true, code: true, name: true, warehouseId: true } },
      },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    return { audit: this.mapAudit(audit) };
  }

  async createAudit(
    tenantId: string,
    branchId: string,
    dto: { auditorEmployeeId: string; auditDate?: string; notes?: string },
    userId?: string,
  ) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const auditor = await this.prisma.manufactureEmployee.findFirst({
      where: { id: dto.auditorEmployeeId, tenantId, isActive: true },
    });
    if (!auditor) throw new NotFoundException('Auditor employee not found');
    const warehouseId = await this.branches.ensureRetailBranchWarehouse(
      tenantId,
      branchId,
      userId,
    );

    const balances = await this.prisma.stockBalance.findMany({
      where: { tenantId, warehouseId, quantityOnHand: { gt: 0 } },
      include: {
        tenantProductVariant: {
          include: { tenantProduct: { select: { name: true } } },
        },
      },
    });

    const audit = await this.prisma.manufactureRetailBranchStockAudit.create({
      data: {
        tenantId,
        retailBranchId: branchId,
        warehouseId,
        auditorEmployeeId: dto.auditorEmployeeId,
        auditDate: dto.auditDate ? new Date(dto.auditDate) : new Date(),
        notes: dto.notes?.trim() || null,
        createdBy: userId,
        lines: {
          create: balances.map((b) => ({
            tenantId,
            tenantProductVariantId: b.tenantProductVariantId,
            productName: b.tenantProductVariant.tenantProduct.name,
            systemQty: Number(b.quantityOnHand),
            physicalQty: Number(b.quantityOnHand),
            varianceQty: 0,
          })),
        },
      },
      include: {
        auditor: { select: { id: true, fullName: true, employeeCode: true } },
        lines: true,
      },
    });

    return { audit: this.mapAudit(audit) };
  }

  async updateAuditLines(
    tenantId: string,
    auditId: string,
    lines: Array<{
      id: string;
      physicalQty?: number;
      varianceType?: ManufactureRetailAuditVarianceType;
      unitCost?: number;
      photoUrl?: string;
      notes?: string;
      deductionTarget?: ManufactureRetailDamageDeductionTarget;
      deductionEmployeeId?: string | null;
      deductionAmount?: number;
    }>,
  ) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    if (audit.status !== ManufactureRetailAuditStatus.DRAFT) {
      throw new BadRequestException('Only draft audits can be edited');
    }

    for (const line of lines) {
      const existing = await this.prisma.manufactureRetailBranchStockAuditLine.findFirst({
        where: { id: line.id, auditId, tenantId },
      });
      if (!existing) continue;

      const physicalQty = line.physicalQty ?? Number(existing.physicalQty);
      const systemQty = Number(existing.systemQty);
      const varianceQty = round2(physicalQty - systemQty);
      const unitCost = line.unitCost ?? (existing.unitCost != null ? Number(existing.unitCost) : 0);
      const varianceValue = round2(Math.abs(varianceQty) * unitCost);
      const deductionAmount = line.deductionAmount ?? Number(existing.deductionAmount);

      await this.prisma.manufactureRetailBranchStockAuditLine.update({
        where: { id: line.id },
        data: {
          physicalQty,
          varianceQty,
          varianceType: line.varianceType ?? existing.varianceType,
          unitCost,
          varianceValue,
          photoUrl: line.photoUrl ?? existing.photoUrl,
          notes: line.notes ?? existing.notes,
          deductionTarget: line.deductionTarget ?? existing.deductionTarget,
          deductionEmployeeId:
            line.deductionEmployeeId !== undefined
              ? line.deductionEmployeeId
              : existing.deductionEmployeeId,
          deductionAmount,
        },
      });
    }

    await this.recalcAuditTotals(auditId);
    return this.getAudit(tenantId, auditId);
  }

  async setLinePhotoUrl(
    tenantId: string,
    auditId: string,
    lineId: string,
    photoUrl: string,
  ) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    if (audit.status !== ManufactureRetailAuditStatus.DRAFT) {
      throw new BadRequestException('Only draft audits can be edited');
    }

    const line = await this.prisma.manufactureRetailBranchStockAuditLine.findFirst({
      where: { id: lineId, auditId, tenantId },
    });
    if (!line) throw new NotFoundException('Audit line not found');

    await this.prisma.manufactureRetailBranchStockAuditLine.update({
      where: { id: lineId },
      data: { photoUrl },
    });

    return this.getAudit(tenantId, auditId);
  }

  async submitAudit(tenantId: string, auditId: string) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
      include: { lines: true },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    if (audit.status !== ManufactureRetailAuditStatus.DRAFT) {
      throw new BadRequestException('Only draft audits can be submitted');
    }
    if (!audit.lines.length) throw new BadRequestException('Audit has no lines');

    await this.prisma.manufactureRetailBranchStockAudit.update({
      where: { id: auditId },
      data: { status: ManufactureRetailAuditStatus.SUBMITTED, submittedAt: new Date() },
    });

    return this.getAudit(tenantId, auditId);
  }

  async approveAuditAccountant(
    tenantId: string,
    auditId: string,
    userId?: string,
    opts?: { waiveDeduction?: boolean },
  ) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
      include: { lines: true },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    if (audit.status !== ManufactureRetailAuditStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted audits await accounts approval');
    }

    for (const line of audit.lines) {
      const varianceQty = Number(line.varianceQty);
      if (varianceQty === 0) continue;
      if (!line.varianceType) {
        throw new BadRequestException(`Set variance type for ${line.productName}`);
      }
      if (varianceQty < 0 && Number(line.deductionAmount) > 0) {
        if (!line.deductionTarget) {
          throw new BadRequestException(`Set deduction target for ${line.productName}`);
        }
        if (line.deductionTarget === 'EMPLOYEE' && !line.deductionEmployeeId) {
          throw new BadRequestException(`Pick employee for deduction on ${line.productName}`);
        }
      }
      if (varianceQty < 0 && !line.photoUrl?.trim()) {
        throw new BadRequestException(`Photo proof required for shortage: ${line.productName}`);
      }
    }

    await this.prisma.manufactureRetailBranchStockAudit.update({
      where: { id: auditId },
      data: {
        status: ManufactureRetailAuditStatus.ACCOUNTANT_APPROVED,
        accountantApprovedAt: new Date(),
        accountantApprovedBy: userId,
        waiveDeduction: opts?.waiveDeduction ?? audit.waiveDeduction,
      },
    });

    const totalDeduction = Number(audit.totalDeduction);
    if (totalDeduction <= 0 || opts?.waiveDeduction) {
      return this.approveAuditOwner(tenantId, auditId, userId, { skipOwnerGate: true });
    }

    return this.getAudit(tenantId, auditId);
  }

  /** Final approval — stock adjustment + payroll deductions for EMPLOYEE targets */
  async approveAuditOwner(
    tenantId: string,
    auditId: string,
    userId?: string,
    opts?: { skipOwnerGate?: boolean },
  ) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
      include: { lines: true },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    if (!opts?.skipOwnerGate && audit.status !== ManufactureRetailAuditStatus.ACCOUNTANT_APPROVED) {
      throw new BadRequestException('Accounts must approve before owner sign-off');
    }
    if (audit.status === ManufactureRetailAuditStatus.APPROVED) {
      throw new BadRequestException('Already approved');
    }
    if (
      audit.status !== ManufactureRetailAuditStatus.ACCOUNTANT_APPROVED &&
      audit.status !== ManufactureRetailAuditStatus.SUBMITTED &&
      !opts?.skipOwnerGate
    ) {
      throw new BadRequestException('Invalid audit status for approval');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const line of audit.lines) {
        const varianceQty = Number(line.varianceQty);
        if (varianceQty === 0 || line.stockAdjusted) continue;

        const absQty = Math.abs(varianceQty);
        if (varianceQty < 0) {
          await this.inventory.postAdjustment({
            tenantId,
            warehouseId: audit.warehouseId,
            variantId: line.tenantProductVariantId,
            quantityDelta: -absQty,
            entryDate: audit.auditDate,
            unitCost: line.unitCost != null ? Number(line.unitCost) : undefined,
            notes: `Branch stock audit ${auditId} — ${line.varianceType ?? 'SHORTAGE'}`,
            createdBy: userId,
          });
        } else {
          await this.inventory.postAdjustment({
            tenantId,
            warehouseId: audit.warehouseId,
            variantId: line.tenantProductVariantId,
            quantityDelta: absQty,
            entryDate: audit.auditDate,
            unitCost: line.unitCost != null ? Number(line.unitCost) : undefined,
            notes: `Branch stock audit ${auditId} — OVERAGE`,
            createdBy: userId,
          });
        }

        await tx.manufactureRetailBranchStockAuditLine.update({
          where: { id: line.id },
          data: { stockAdjusted: true },
        });
      }

      if (!audit.waiveDeduction) {
        for (const line of audit.lines) {
          const amt = Number(line.deductionAmount);
          if (amt <= 0 || line.deductionTarget !== 'EMPLOYEE' || !line.deductionEmployeeId) continue;
          await tx.manufactureEmployeeDeduction.create({
            data: {
              tenantId,
              employeeId: line.deductionEmployeeId,
              deductionType: ManufactureDeductionType.FINE,
              amount: amt,
              reason: `Stock audit ${auditId.slice(0, 8)} — ${line.productName}`,
              deductionDate: audit.auditDate,
              createdBy: userId,
            },
          });
        }
      }

      await tx.manufactureRetailBranchStockAudit.update({
        where: { id: auditId },
        data: {
          status: ManufactureRetailAuditStatus.APPROVED,
          approvedAt: new Date(),
          approvedBy: userId,
          ownerApprovedAt: new Date(),
          ownerApprovedBy: userId,
        },
      });
    });

    return this.getAudit(tenantId, auditId);
  }

  /** @deprecated Use approveAuditAccountant + approveAuditOwner */
  async approveAudit(tenantId: string, auditId: string, userId?: string) {
    await this.approveAuditAccountant(tenantId, auditId, userId);
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
    });
    if (audit?.status === ManufactureRetailAuditStatus.ACCOUNTANT_APPROVED) {
      return this.approveAuditOwner(tenantId, auditId, userId);
    }
    return this.getAudit(tenantId, auditId);
  }

  async rejectAudit(tenantId: string, auditId: string, notes?: string) {
    const audit = await this.prisma.manufactureRetailBranchStockAudit.findFirst({
      where: { id: auditId, tenantId },
    });
    if (!audit) throw new NotFoundException('Stock audit not found');
    if (audit.status !== ManufactureRetailAuditStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted audits can be rejected');
    }

    await this.prisma.manufactureRetailBranchStockAudit.update({
      where: { id: auditId },
      data: {
        status: ManufactureRetailAuditStatus.REJECTED,
        notes: notes?.trim() || audit.notes,
      },
    });

    return this.getAudit(tenantId, auditId);
  }

  private async recalcAuditTotals(auditId: string) {
    const lines = await this.prisma.manufactureRetailBranchStockAuditLine.findMany({
      where: { auditId },
    });
    const totalVarianceValue = round2(lines.reduce((s, l) => s + Number(l.varianceValue), 0));
    const totalDeduction = round2(lines.reduce((s, l) => s + Number(l.deductionAmount), 0));
    await this.prisma.manufactureRetailBranchStockAudit.update({
      where: { id: auditId },
      data: { totalVarianceValue, totalDeduction },
    });
  }

  private mapAudit(audit: {
    id: string;
    retailBranchId: string;
    warehouseId: string;
    auditorEmployeeId: string;
    auditDate: Date;
    status: ManufactureRetailAuditStatus;
    notes: string | null;
    totalVarianceValue: unknown;
    totalDeduction: unknown;
    submittedAt: Date | null;
    accountantApprovedAt: Date | null;
    ownerApprovedAt: Date | null;
    waiveDeduction: boolean;
    approvedAt: Date | null;
    createdAt: Date;
    auditor: { id: string; fullName: string; employeeCode: string };
    lines: Array<{
      id: string;
      tenantProductVariantId: string;
      productName: string;
      systemQty: unknown;
      physicalQty: unknown;
      varianceQty: unknown;
      varianceType: ManufactureRetailAuditVarianceType | null;
      unitCost: unknown;
      varianceValue: unknown;
      photoUrl: string | null;
      notes: string | null;
      deductionTarget: ManufactureRetailDamageDeductionTarget | null;
      deductionEmployeeId: string | null;
      deductionAmount: unknown;
      stockAdjusted: boolean;
    }>;
    retailBranch?: { id: string; code: string; name: string; warehouseId: string | null };
  }) {
    return {
      id: audit.id,
      retailBranchId: audit.retailBranchId,
      warehouseId: audit.warehouseId,
      auditorEmployeeId: audit.auditorEmployeeId,
      auditDate: audit.auditDate.toISOString().slice(0, 10),
      status: audit.status,
      notes: audit.notes,
      totalVarianceValue: Number(audit.totalVarianceValue),
      totalDeduction: Number(audit.totalDeduction),
      submittedAt: audit.submittedAt?.toISOString() ?? null,
      accountantApprovedAt: audit.accountantApprovedAt?.toISOString() ?? null,
      ownerApprovedAt: audit.ownerApprovedAt?.toISOString() ?? null,
      waiveDeduction: audit.waiveDeduction,
      approvedAt: audit.approvedAt?.toISOString() ?? null,
      createdAt: audit.createdAt.toISOString(),
      auditor: audit.auditor,
      branch: audit.retailBranch ?? null,
      lines: audit.lines.map((l) => ({
        id: l.id,
        variantId: l.tenantProductVariantId,
        productName: l.productName,
        systemQty: Number(l.systemQty),
        physicalQty: Number(l.physicalQty),
        varianceQty: Number(l.varianceQty),
        varianceType: l.varianceType,
        unitCost: l.unitCost != null ? Number(l.unitCost) : null,
        varianceValue: Number(l.varianceValue),
        photoUrl: l.photoUrl,
        notes: l.notes,
        deductionTarget: l.deductionTarget,
        deductionEmployeeId: l.deductionEmployeeId,
        deductionAmount: Number(l.deductionAmount),
        stockAdjusted: l.stockAdjusted,
      })),
    };
  }
}
