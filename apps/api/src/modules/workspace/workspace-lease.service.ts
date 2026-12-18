import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  WorkspaceLeaseDocType,
  WorkspaceLeaseStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateWorkspaceLeaseDto,
  CreateWorkspaceLesseeDto,
  DraftWorkspaceLeaseDto,
  UpdateWorkspaceLeaseDto,
  UpdateWorkspaceLesseeDto,
} from './dto/workspace.dto';
import { nextLeaseNo, renderLeaseFromSettings } from './workspace-lease.util';

function fmtDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function serializeLease(lease: Record<string, unknown>) {
  const num = (v: unknown) => (v != null ? Number(v) : 0);
  return {
    ...lease,
    areaSft: num(lease.areaSft),
    rentPerSft: num(lease.rentPerSft),
    maintenancePerSft: num(lease.maintenancePerSft),
    maintenanceLumpsum: num(lease.maintenanceLumpsum),
    powerUnitRate: num(lease.powerUnitRate),
    powerMonthlyFlat: num(lease.powerMonthlyFlat),
    securityDeposit: num(lease.securityDeposit),
    escalationPct: lease.escalationPct != null ? num(lease.escalationPct) : null,
  };
}

@Injectable()
export class WorkspaceLeaseService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Lessees ────────────────────────────────────────────

  async listLessees(tenantId: string, q?: string) {
    const lessees = await this.prisma.workspaceLessee.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { companyName: { contains: q, mode: 'insensitive' } },
                { mobile: { contains: q } },
                { gstin: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ name: 'asc' }],
      include: {
        _count: { select: { leases: { where: { status: 'ACTIVE' } } } },
      },
    });
    return { lessees };
  }

  /** Active tenants with unit floor / building for floor-wise reporter. */
  async listTenantDirectory(
    tenantId: string,
    opts?: { q?: string; floor?: number; buildingId?: string },
  ) {
    const unitFilter: { buildingId?: string; floor?: number } = {};
    if (opts?.buildingId) unitFilter.buildingId = opts.buildingId;
    if (opts?.floor != null) unitFilter.floor = opts.floor;

    const leases = await this.prisma.workspaceLease.findMany({
      where: {
        tenantId,
        deletedAt: null,
        status: 'ACTIVE',
        ...(Object.keys(unitFilter).length ? { unit: unitFilter } : {}),
        ...(opts?.q
          ? {
              lessee: {
                OR: [
                  { name: { contains: opts.q, mode: 'insensitive' } },
                  { companyName: { contains: opts.q, mode: 'insensitive' } },
                  { mobile: { contains: opts.q } },
                  { gstin: { contains: opts.q, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      },
      include: {
        lessee: true,
        unit: { include: { building: { select: { id: true, name: true } } } },
      },
      orderBy: [
        { unit: { building: { name: 'asc' } } },
        { unit: { floor: 'asc' } },
        { unit: { unitNo: 'asc' } },
      ],
    });

    const rows = leases.map((l) => ({
      leaseId: l.id,
      leaseNo: l.leaseNo,
      lesseeId: l.lesseeId,
      lesseeType: l.lessee.lesseeType,
      name: l.lessee.name,
      companyName: l.lessee.companyName,
      displayName: l.lessee.companyName || l.lessee.name,
      mobile: l.lessee.mobile,
      email: l.lessee.email,
      gstin: l.lessee.gstin,
      city: l.lessee.city,
      state: l.lessee.state,
      unitId: l.unitId,
      unitNo: l.unit.unitNo,
      floor: l.unit.floor,
      areaSft: Number(l.unit.areaSft),
      buildingId: l.unit.building.id,
      buildingName: l.unit.building.name,
      startDate: l.startDate,
      endDate: l.endDate,
    }));

    const floors = [...new Set(rows.map((r) => r.floor))].sort((a, b) => a - b);

    return { rows, floors, total: rows.length };
  }

  async getLessee(tenantId: string, id: string) {
    const lessee = await this.requireLessee(tenantId, id);
    const leases = await this.prisma.workspaceLease.findMany({
      where: { tenantId, lesseeId: id },
      include: {
        unit: { include: { building: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return {
      lessee,
      leases: leases.map((l) => serializeLease(l as unknown as Record<string, unknown>)),
    };
  }

  async createLessee(tenantId: string, dto: CreateWorkspaceLesseeDto) {
    if (dto.lesseeType === 'B2B' && !dto.gstin?.trim()) {
      throw new BadRequestException('GSTIN is required for B2B lessees');
    }
    const lessee = await this.prisma.workspaceLessee.create({
      data: {
        tenantId,
        lesseeType: dto.lesseeType ?? 'B2B',
        name: dto.name.trim(),
        companyName: dto.companyName?.trim(),
        contactPerson: dto.contactPerson?.trim(),
        mobile: dto.mobile.trim(),
        email: dto.email?.trim(),
        gstin: dto.gstin?.toUpperCase().trim(),
        pan: dto.pan?.toUpperCase().trim(),
        billingAddress: dto.billingAddress,
        city: dto.city,
        state: dto.state,
        pincode: dto.pincode,
        notes: dto.notes,
      },
    });
    return { lessee };
  }

  async updateLessee(tenantId: string, id: string, dto: UpdateWorkspaceLesseeDto) {
    await this.requireLessee(tenantId, id);
    const lessee = await this.prisma.workspaceLessee.update({
      where: { id },
      data: {
        lesseeType: dto.lesseeType,
        name: dto.name?.trim(),
        companyName: dto.companyName?.trim(),
        contactPerson: dto.contactPerson?.trim(),
        mobile: dto.mobile?.trim(),
        email: dto.email?.trim(),
        gstin: dto.gstin?.toUpperCase().trim(),
        pan: dto.pan?.toUpperCase().trim(),
        billingAddress: dto.billingAddress,
        city: dto.city,
        state: dto.state,
        pincode: dto.pincode,
        notes: dto.notes,
        isActive: dto.isActive,
      },
    });
    return { lessee };
  }

  async deleteLessee(tenantId: string, id: string) {
    await this.requireLessee(tenantId, id);
    const active = await this.prisma.workspaceLease.count({
      where: { tenantId, lesseeId: id, status: 'ACTIVE' },
    });
    if (active > 0) {
      throw new BadRequestException('Cannot delete lessee with active leases');
    }
    await this.prisma.workspaceLessee.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { deleted: true };
  }

  // ── Leases ─────────────────────────────────────────────

  async listLeases(tenantId: string, status?: WorkspaceLeaseStatus, includeArchived?: boolean) {
    const leases = await this.prisma.workspaceLease.findMany({
      where: {
        tenantId,
        ...(includeArchived ? {} : { deletedAt: null }),
        ...(status ? { status } : {}),
      },
      include: {
        lessee: {
          select: {
            id: true,
            name: true,
            companyName: true,
            lesseeType: true,
            mobile: true,
            gstin: true,
          },
        },
        unit: {
          include: { building: { select: { id: true, name: true } } },
        },
        _count: { select: { documents: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    return {
      leases: leases.map((l) => serializeLease(l as unknown as Record<string, unknown>)),
    };
  }

  async getLease(tenantId: string, id: string) {
    const lease = await this.requireLease(tenantId, id);
    const documents = await this.prisma.workspaceLeaseDocument.findMany({
      where: { leaseId: id },
      orderBy: { uploadedAt: 'desc' },
    });
    return {
      lease: serializeLease(lease as unknown as Record<string, unknown>),
      documents,
    };
  }

  async draftLease(tenantId: string, dto: DraftWorkspaceLeaseDto) {
    const termsHtml = await this.buildTermsHtml(tenantId, dto);

    const [settings, unit] = await Promise.all([
      this.prisma.workspaceSettings.findUnique({ where: { tenantId } }),
      this.requireUnit(tenantId, dto.unitId),
    ]);

    const startDate = new Date(dto.startDate);
    const endDate = dto.endDate ? new Date(dto.endDate) : null;
    const count = await this.prisma.workspaceLease.count({ where: { tenantId } });
    const leaseNo = nextLeaseNo(count, settings?.invoicePrefix ?? 'WL');

    const lease = await this.prisma.workspaceLease.create({
      data: {
        tenantId,
        leaseNo,
        lesseeId: dto.lesseeId,
        unitId: dto.unitId,
        status: 'DRAFT',
        startDate,
        endDate,
        areaSft: unit.areaSft,
        rentPerSft: unit.rentPerSft,
        rentBillingMode: unit.rentBillingMode,
        rentMonthlyLumpsum: unit.rentMonthlyLumpsum,
        billingGstin: unit.billingGstin,
        maintenanceMode: unit.maintenanceMode,
        maintenancePerSft: unit.maintenancePerSft,
        maintenanceLumpsum: unit.maintenanceLumpsum,
        powerBillingMode: unit.powerBillingMode,
        powerUnitRate: unit.powerUnitRate,
        powerMonthlyFlat: unit.powerMonthlyFlat,
        rentGstTreatment: unit.rentGstTreatment,
        maintenanceGstTreatment: unit.maintenanceGstTreatment,
        securityDeposit: dto.securityDeposit ?? 0,
        escalationPct: dto.escalationPct,
        termsHtml,
        notes: dto.notes,
      },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });

    await this.prisma.workspaceUnit.update({
      where: { id: unit.id },
      data: { status: 'RESERVED' },
    });

    return { lease: serializeLease(lease as unknown as Record<string, unknown>) };
  }

  async createLease(tenantId: string, dto: CreateWorkspaceLeaseDto) {
    const draft = await this.draftLease(tenantId, dto);
    if (dto.activateImmediately) {
      const leaseId = String((draft.lease as Record<string, unknown>).id);
      return this.activateLease(tenantId, leaseId);
    }
    return draft;
  }

  async updateLease(tenantId: string, id: string, dto: UpdateWorkspaceLeaseDto) {
    const existing = await this.requireLease(tenantId, id);
    if (existing.status === 'TERMINATED' || existing.status === 'EXPIRED') {
      throw new BadRequestException('Cannot edit terminated or expired lease');
    }

    const lease = await this.prisma.workspaceLease.update({
      where: { id },
      data: {
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate === null ? null : dto.endDate ? new Date(dto.endDate) : undefined,
        rentPerSft: dto.rentPerSft,
        rentBillingMode: dto.rentBillingMode,
        rentMonthlyLumpsum: dto.rentMonthlyLumpsum,
        maintenanceMode: dto.maintenanceMode,
        maintenancePerSft: dto.maintenancePerSft,
        maintenanceLumpsum: dto.maintenanceLumpsum,
        powerBillingMode: dto.powerBillingMode,
        powerUnitRate: dto.powerUnitRate,
        powerMonthlyFlat: dto.powerMonthlyFlat,
        securityDeposit: dto.securityDeposit,
        escalationPct: dto.escalationPct,
        termsHtml: dto.termsHtml,
        signedAt: dto.signedAt ? new Date(dto.signedAt) : undefined,
        notes: dto.notes,
      },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    return { lease: serializeLease(lease as unknown as Record<string, unknown>) };
  }

  async activateLease(tenantId: string, id: string) {
    const lease = await this.requireLease(tenantId, id);
    if (lease.status !== 'DRAFT') {
      throw new BadRequestException('Only draft leases can be activated');
    }

    const activeOnUnit = await this.prisma.workspaceLease.findFirst({
      where: {
        tenantId,
        unitId: lease.unitId,
        status: 'ACTIVE',
        NOT: { id },
      },
    });
    if (activeOnUnit) {
      throw new BadRequestException('Unit already has an active lease');
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.workspaceLease.update({
        where: { id },
        data: {
          status: 'ACTIVE',
          activatedAt: new Date(),
        },
        include: {
          lessee: true,
          unit: { include: { building: true } },
        },
      }),
      this.prisma.workspaceUnit.update({
        where: { id: lease.unitId },
        data: { status: 'OCCUPIED' },
      }),
    ]);

    return { lease: serializeLease(updated as unknown as Record<string, unknown>) };
  }

  async terminateLease(tenantId: string, id: string) {
    const lease = await this.requireLease(tenantId, id);
    if (!['ACTIVE', 'DRAFT', 'SUSPENDED'].includes(lease.status)) {
      throw new BadRequestException('Lease cannot be ended in current status');
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.workspaceLease.update({
        where: { id },
        data: {
          status: 'TERMINATED',
          terminatedAt: new Date(),
          suspendedAt: null,
        },
        include: {
          lessee: true,
          unit: { include: { building: true } },
        },
      }),
      this.prisma.workspaceUnit.update({
        where: { id: lease.unitId },
        data: { status: 'VACANT' },
      }),
    ]);

    return { lease: serializeLease(updated as unknown as Record<string, unknown>) };
  }

  async suspendLease(tenantId: string, id: string) {
    const lease = await this.requireLease(tenantId, id);
    if (lease.status !== 'ACTIVE') {
      throw new BadRequestException('Only active leases can be suspended');
    }
    const updated = await this.prisma.workspaceLease.update({
      where: { id },
      data: { status: 'SUSPENDED', suspendedAt: new Date() },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    return { lease: serializeLease(updated as unknown as Record<string, unknown>) };
  }

  async reactivateLease(tenantId: string, id: string) {
    const lease = await this.requireLease(tenantId, id);
    if (lease.status !== 'SUSPENDED') {
      throw new BadRequestException('Only suspended leases can be reactivated');
    }
    const updated = await this.prisma.workspaceLease.update({
      where: { id },
      data: { status: 'ACTIVE', suspendedAt: null },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    return { lease: serializeLease(updated as unknown as Record<string, unknown>) };
  }

  async archiveLease(tenantId: string, id: string) {
    const lease = await this.requireLease(tenantId, id);
    if (!['TERMINATED', 'EXPIRED'].includes(lease.status)) {
      throw new BadRequestException('Only ended leases can be archived');
    }
    await this.prisma.workspaceLease.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { archived: true };
  }

  async addLeaseDocument(
    tenantId: string,
    leaseId: string,
    meta: {
      docType: WorkspaceLeaseDocType;
      fileName: string;
      fileUrl: string;
      mimeType: string;
      fileSize: number;
      notes?: string;
    },
  ) {
    await this.requireLease(tenantId, leaseId);
    const doc = await this.prisma.workspaceLeaseDocument.create({
      data: {
        tenantId,
        leaseId,
        docType: meta.docType,
        fileName: meta.fileName,
        fileUrl: meta.fileUrl,
        mimeType: meta.mimeType,
        fileSize: meta.fileSize,
        notes: meta.notes,
      },
    });
    return { document: doc };
  }

  async deleteLeaseDocument(tenantId: string, leaseId: string, docId: string) {
    await this.requireLease(tenantId, leaseId);
    const doc = await this.prisma.workspaceLeaseDocument.findFirst({
      where: { id: docId, leaseId, tenantId },
    });
    if (!doc) throw new NotFoundException('Document not found');
    await this.prisma.workspaceLeaseDocument.delete({ where: { id: docId } });
    return { deleted: true };
  }

  async getLeaseTermsPreview(
    tenantId: string,
    lesseeId: string,
    unitId: string,
    startDate?: string,
  ) {
    const termsHtml = await this.buildTermsHtml(tenantId, {
      lesseeId,
      unitId,
      startDate: startDate ?? fmtDate(new Date()),
    });
    return { termsHtml };
  }

  async regenerateLeaseTerms(tenantId: string, leaseId: string) {
    const lease = await this.requireLease(tenantId, leaseId);
    if (lease.status === 'TERMINATED' || lease.status === 'EXPIRED') {
      throw new BadRequestException('Cannot regenerate terms for closed lease');
    }
    const termsHtml = await this.buildTermsHtml(tenantId, {
      lesseeId: lease.lesseeId,
      unitId: lease.unitId,
      startDate: fmtDate(lease.startDate),
      endDate: lease.endDate ? fmtDate(lease.endDate) : undefined,
      securityDeposit: Number(lease.securityDeposit),
      escalationPct: lease.escalationPct != null ? Number(lease.escalationPct) : undefined,
      leaseNo: lease.leaseNo,
    });
    const updated = await this.prisma.workspaceLease.update({
      where: { id: leaseId },
      data: { termsHtml },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    return { lease: serializeLease(updated as unknown as Record<string, unknown>) };
  }

  private async buildTermsHtml(
    tenantId: string,
    dto: DraftWorkspaceLeaseDto & { leaseNo?: string },
  ) {
    const [settings, lessee, unit] = await Promise.all([
      this.prisma.workspaceSettings.findUnique({ where: { tenantId } }),
      this.requireLessee(tenantId, dto.lesseeId),
      this.requireUnit(tenantId, dto.unitId),
    ]);

    const startDate = new Date(dto.startDate);
    const endDate = dto.endDate ? new Date(dto.endDate) : null;

    return renderLeaseFromSettings(
      {
        propertyName: settings?.propertyName ?? 'Property Owner',
        propertyAddress: settings?.address,
        propertyCity: settings?.city,
        propertyState: settings?.state,
        propertyGstin: settings?.gstin,
        lesseeName: lessee.name,
        lesseeType: lessee.lesseeType,
        companyName: lessee.companyName,
        contactPerson: lessee.contactPerson,
        lesseeGstin: lessee.gstin,
        lesseeAddress: lessee.billingAddress,
        unitNo: unit.unitNo,
        buildingName: unit.building.name,
        areaSft: Number(unit.areaSft),
        rentPerSft: Number(unit.rentPerSft),
        rentBillingMode: unit.rentBillingMode,
        rentMonthlyLumpsum: Number(unit.rentMonthlyLumpsum),
        maintenanceMode: unit.maintenanceMode,
        maintenancePerSft: Number(unit.maintenancePerSft),
        maintenanceLumpsum: Number(unit.maintenanceLumpsum),
        powerBillingMode: unit.powerBillingMode,
        billingGstin: unit.billingGstin,
        gstPercentOverride:
          unit.gstPercentOverride != null ? Number(unit.gstPercentOverride) : null,
        startDate: fmtDate(startDate),
        endDate: endDate ? fmtDate(endDate) : null,
        securityDeposit: dto.securityDeposit ?? 0,
        escalationPct: dto.escalationPct ?? null,
        leaseNo: dto.leaseNo,
      },
      settings?.leaseTemplateHtml,
    );
  }

  private async requireLessee(tenantId: string, id: string) {
    const lessee = await this.prisma.workspaceLessee.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!lessee) throw new NotFoundException('Lessee not found');
    return lessee;
  }

  private async requireUnit(tenantId: string, id: string) {
    const unit = await this.prisma.workspaceUnit.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { building: true },
    });
    if (!unit) throw new NotFoundException('Unit not found');
    return unit;
  }

  private async requireLease(tenantId: string, id: string) {
    const lease = await this.prisma.workspaceLease.findFirst({
      where: { id, tenantId },
      include: {
        lessee: true,
        unit: { include: { building: true } },
      },
    });
    if (!lease) throw new NotFoundException('Lease not found');
    return lease;
  }
}
