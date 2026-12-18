import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  WorkspaceLandlordDto,
  UpdateWorkspaceLandlordDto,
} from './dto/workspace.dto';

@Injectable()
export class WorkspaceLandlordService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string) {
    const landlords = await this.prisma.workspaceLandlord.findMany({
      where: { tenantId, deletedAt: null },
      include: {
        buildings: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
            ownershipType: true,
            landlordMonthlyRent: true,
          },
        },
      },
      orderBy: { companyName: 'asc' },
    });

    const payments = await this.prisma.workspaceExpense.findMany({
      where: { tenantId, deletedAt: null, category: 'LANDLORD_RENT' },
      orderBy: { expenseDate: 'desc' },
      take: 200,
      include: { building: { select: { name: true } } },
    });

    return {
      landlords: landlords.map((l) => ({
        id: l.id,
        companyName: l.companyName,
        gstin: l.gstin,
        pan: l.pan,
        contactName: l.contactName,
        mobile: l.mobile,
        email: l.email,
        address: l.address,
        monthlyRent: Number(l.monthlyRent),
        gstPercent: Number(l.gstPercent),
        issuesGstInvoice: l.issuesGstInvoice,
        notes: l.notes,
        buildings: l.buildings.map((b) => ({
          id: b.id,
          name: b.name,
          ownershipType: b.ownershipType,
          monthlyRent: Number(b.landlordMonthlyRent),
        })),
      })),
      recentPayments: payments.map((p) => ({
        id: p.id,
        description: p.description,
        total: Number(p.total),
        expenseDate: p.expenseDate,
        buildingName: p.building?.name,
        reference: p.reference,
        paymentMethod: p.paymentMethod,
      })),
    };
  }

  async create(tenantId: string, dto: WorkspaceLandlordDto) {
    const landlord = await this.prisma.workspaceLandlord.create({
      data: {
        tenantId,
        companyName: dto.companyName.trim(),
        gstin: dto.gstin?.trim() || null,
        pan: dto.pan?.trim() || null,
        contactName: dto.contactName?.trim() || null,
        mobile: dto.mobile?.trim() || null,
        email: dto.email?.trim() || null,
        address: dto.address?.trim() || null,
        monthlyRent: dto.monthlyRent ?? 0,
        gstPercent: dto.gstPercent ?? 18,
        issuesGstInvoice: dto.issuesGstInvoice ?? true,
        notes: dto.notes?.trim() || null,
      },
    });
    if (dto.buildingIds?.length) {
      await this.linkBuildings(tenantId, landlord.id, dto.buildingIds);
    }
    return { landlord };
  }

  async update(tenantId: string, id: string, dto: UpdateWorkspaceLandlordDto) {
    await this.require(tenantId, id);
    const landlord = await this.prisma.workspaceLandlord.update({
      where: { id },
      data: {
        ...(dto.companyName !== undefined ? { companyName: dto.companyName.trim() } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin?.trim() || null } : {}),
        ...(dto.pan !== undefined ? { pan: dto.pan?.trim() || null } : {}),
        ...(dto.contactName !== undefined
          ? { contactName: dto.contactName?.trim() || null }
          : {}),
        ...(dto.mobile !== undefined ? { mobile: dto.mobile?.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.monthlyRent != null ? { monthlyRent: dto.monthlyRent } : {}),
        ...(dto.gstPercent != null ? { gstPercent: dto.gstPercent } : {}),
        ...(dto.issuesGstInvoice != null ? { issuesGstInvoice: dto.issuesGstInvoice } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
    });
    if (dto.buildingIds) {
      await this.prisma.workspaceBuilding.updateMany({
        where: { tenantId, landlordId: id },
        data: { landlordId: null },
      });
      await this.linkBuildings(tenantId, id, dto.buildingIds);
    }
    return { landlord };
  }

  async remove(tenantId: string, id: string) {
    await this.require(tenantId, id);
    await this.prisma.workspaceBuilding.updateMany({
      where: { landlordId: id },
      data: { landlordId: null },
    });
    await this.prisma.workspaceLandlord.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { ok: true };
  }

  private async linkBuildings(tenantId: string, landlordId: string, buildingIds: string[]) {
    for (const buildingId of buildingIds) {
      const b = await this.prisma.workspaceBuilding.findFirst({
        where: { id: buildingId, tenantId, deletedAt: null },
      });
      if (!b) continue;
      await this.prisma.workspaceBuilding.update({
        where: { id: buildingId },
        data: {
          landlordId,
          ownershipType: 'LEASED',
          landlordName: null,
          landlordGstin: null,
        },
      });
    }
  }

  private async require(tenantId: string, id: string) {
    const row = await this.prisma.workspaceLandlord.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Landlord not found');
    return row;
  }
}
