import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import {
  UpdateWorkspaceBuildingDto,
  UpdateWorkspaceSettingsDto,
  UpdateWorkspaceUnitDto,
  WorkspaceBuildingDto,
  WorkspaceUnitDto,
} from './dto/workspace.dto';
import { monthlyBillEstimate, monthlyRentOnly } from './workspace-billing.util';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

const SETTINGS_STRING_LIMITS: Record<string, number> = {
  propertyName: 255,
  tagline: 255,
  phone: 20,
  email: 255,
  pincode: 10,
  gstin: 15,
  legalName: 255,
  pan: 10,
  logoUrl: 500,
  faviconUrl: 500,
  primaryColor: 20,
  accentColor: 20,
  invoicePrefix: 10,
  whatsappNumber: 20,
  whatsappPhoneNumberId: 100,
  whatsappBusinessAccountId: 100,
  whatsappApiVersion: 20,
  defaultBillFormat: 20,
  bankName: 150,
  bankAccountNo: 30,
  bankIfsc: 20,
  bankBranch: 150,
  upiId: 100,
  metaPixelId: 50,
  googleAdsId: 50,
  smtpHost: 255,
  smtpUser: 255,
  smtpPassword: 500,
  smtpFromName: 255,
  emailProvider: 20,
  resendApiKey: 500,
};

function assertSettingsStringLimits(
  dto: UpdateWorkspaceSettingsDto,
  label = 'Setting',
): void {
  for (const [key, max] of Object.entries(SETTINGS_STRING_LIMITS)) {
    const raw = dto[key as keyof UpdateWorkspaceSettingsDto];
    if (typeof raw === 'string' && raw.length > max) {
      throw new BadRequestException(
        `${label} "${key}" is too long (${raw.length} characters, max ${max}). Shorten and save again.`,
      );
    }
  }
  if (dto.gstRegistrations?.length) {
    for (const row of dto.gstRegistrations) {
      if (row.gstin && row.gstin.length > 15) {
        throw new BadRequestException('GSTIN must be 15 characters or fewer.');
      }
      if (row.invoicePrefix && row.invoicePrefix.length > 10) {
        throw new BadRequestException('GST invoice prefix must be 10 characters or fewer.');
      }
      if (row.state && row.state.length > 100) {
        throw new BadRequestException('GST state name is too long.');
      }
      if (row.legalName && row.legalName.length > 255) {
        throw new BadRequestException('GST legal name is too long.');
      }
    }
  }
  if (dto.galleryImages?.length) {
    for (const url of dto.galleryImages) {
      if (url.length > 500) {
        throw new BadRequestException(
          'A gallery image URL is too long (max 500 characters). Re-upload or use a shorter link.',
        );
      }
    }
  }
}

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  async resolveTenantId(slugOrDomain?: string, host?: string): Promise<string> {
    if (slugOrDomain) {
      const bySlug = await this.prisma.workspaceSettings.findFirst({
        where: { slug: slugOrDomain },
      });
      if (bySlug) return bySlug.tenantId;
      const byDomain = await this.prisma.workspaceSettings.findFirst({
        where: { customDomain: slugOrDomain },
      });
      if (byDomain) return byDomain.tenantId;
    }
    if (host) {
      const clean = host.split(':')[0].toLowerCase();
      const byHost = await this.prisma.workspaceSettings.findFirst({
        where: {
          OR: [{ customDomain: clean }, { slug: clean.split('.')[0] }],
        },
      });
      if (byHost) return byHost.tenantId;
    }
    throw new NotFoundException('Workspace property not found');
  }

  async dashboard(tenantId: string) {
    const [buildings, units, settings, activeLeases, draftLeases, lesseeCount, pendingDue, overdueCount] =
      await Promise.all([
      this.prisma.workspaceBuilding.count({
        where: { tenantId, deletedAt: null, isActive: true },
      }),
      this.prisma.workspaceUnit.findMany({
        where: { tenantId, deletedAt: null, isActive: true },
        include: { building: { select: { id: true, name: true } } },
        orderBy: [{ buildingId: 'asc' }, { sortOrder: 'asc' }, { unitNo: 'asc' }],
      }),
      this.prisma.workspaceSettings.findUnique({ where: { tenantId } }),
      this.prisma.workspaceLease.count({ where: { tenantId, status: 'ACTIVE' } }),
      this.prisma.workspaceLease.count({ where: { tenantId, status: 'DRAFT' } }),
      this.prisma.workspaceLessee.count({ where: { tenantId, deletedAt: null, isActive: true } }),
      this.prisma.workspaceInvoice.aggregate({
        where: {
          tenantId,
          status: { in: ['ISSUED', 'PARTIAL', 'OVERDUE'] },
        },
        _sum: { balanceDue: true },
      }),
      this.prisma.workspaceInvoice.count({
        where: { tenantId, status: 'OVERDUE' },
      }),
    ]);

    const vacant = units.filter((u) => u.status === 'VACANT').length;
    const occupied = units.filter((u) => u.status === 'OCCUPIED').length;
    const maintenance = units.filter((u) => u.status === 'MAINTENANCE').length;
    const totalSft = units.reduce((sum, u) => sum + Number(u.areaSft), 0);
    const occupiedSft = units
      .filter((u) => u.status === 'OCCUPIED')
      .reduce((sum, u) => sum + Number(u.areaSft), 0);
    const estMonthlyRent = units
      .filter((u) => u.status === 'OCCUPIED')
      .reduce((sum, u) => sum + monthlyRentOnly(u), 0);
    const estMonthlyBill = units
      .filter((u) => u.status === 'OCCUPIED')
      .reduce((sum, u) => sum + monthlyBillEstimate(u), 0);

    return {
      settings,
      stats: {
        buildings,
        totalUnits: units.length,
        vacant,
        occupied,
        maintenance,
        occupancyPct:
          units.length > 0 ? round2((occupied / units.length) * 100) : 0,
        totalSft: round2(totalSft),
        occupiedSft: round2(occupiedSft),
        estMonthlyRent: round2(estMonthlyRent),
        estMonthlyBill: round2(estMonthlyBill),
        activeLeases,
        draftLeases,
        lessees: lesseeCount,
        pendingCollection: round2(Number(pendingDue._sum.balanceDue ?? 0)),
        overdueInvoices: overdueCount,
      },
      units: units.map((u) => ({
        ...u,
        areaSft: Number(u.areaSft),
        rentPerSft: Number(u.rentPerSft),
        rentBillingMode: u.rentBillingMode,
        rentMonthlyLumpsum: Number(u.rentMonthlyLumpsum),
        gstPercentOverride:
          u.gstPercentOverride != null ? Number(u.gstPercentOverride) : null,
        maintenancePerSft: Number(u.maintenancePerSft),
        maintenanceLumpsum: Number(u.maintenanceLumpsum),
        powerUnitRate: Number(u.powerUnitRate),
        powerMonthlyFlat: Number(u.powerMonthlyFlat),
        estMonthlyRent: monthlyRentOnly(u),
        estMonthlyBill: monthlyBillEstimate(u),
      })),
    };
  }

  async getSettings(tenantId: string) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) {
      throw new NotFoundException('Workspace not provisioned');
    }
    return { settings: this.sanitizeSettings(settings) };
  }

  private sanitizeSettings(
    settings: NonNullable<Awaited<ReturnType<typeof this.prisma.workspaceSettings.findUnique>>>,
  ) {
    const { smtpPassword, resendApiKey, ...rest } = settings;
    return {
      ...rest,
      smtpPasswordConfigured: Boolean(smtpPassword?.trim()),
      resendApiKeyConfigured: Boolean(resendApiKey?.trim()),
    };
  }

  async updateSettings(tenantId: string, dto: UpdateWorkspaceSettingsDto) {
    const existing = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!existing) throw new NotFoundException('Workspace not provisioned');

    assertSettingsStringLimits(dto);

    const settings = await this.prisma.workspaceSettings.update({
      where: { tenantId },
      data: {
        propertyName: dto.propertyName,
        tagline: dto.tagline,
        description: dto.description,
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        pincode: dto.pincode,
        gstin: dto.gstin?.toUpperCase(),
        legalName: dto.legalName?.trim() || null,
        invoiceSignatureUrl: dto.invoiceSignatureUrl?.trim().slice(0, 500) || null,
        invoiceStampUrl: dto.invoiceStampUrl?.trim().slice(0, 500) || null,
        authorizedSignatoryName: dto.authorizedSignatoryName?.trim().slice(0, 150) || null,
        gstRegistrations: dto.gstRegistrations?.map((r) => ({
          id: r.id?.trim() || randomUUID(),
          state: r.state.trim(),
          gstin: r.gstin.toUpperCase().trim(),
          legalName: r.legalName?.trim() || undefined,
          invoicePrefix: r.invoicePrefix?.trim().slice(0, 10) || undefined,
          bankName: r.bankName?.trim() || undefined,
          bankAccountNo: r.bankAccountNo?.trim() || undefined,
          bankIfsc: r.bankIfsc?.trim().toUpperCase() || undefined,
          bankBranch: r.bankBranch?.trim() || undefined,
          upiId: r.upiId?.trim() || undefined,
          signatureUrl: r.signatureUrl?.trim().slice(0, 500) || undefined,
          stampUrl: r.stampUrl?.trim().slice(0, 500) || undefined,
          authorizedSignatoryName: r.authorizedSignatoryName?.trim().slice(0, 150) || undefined,
        })),
        pan: dto.pan?.toUpperCase(),
        logoUrl: dto.logoUrl,
        faviconUrl: dto.faviconUrl,
        galleryImages: dto.galleryImages,
        primaryColor: dto.primaryColor,
        accentColor: dto.accentColor,
        invoicePrefix: dto.invoicePrefix,
        invoiceDueDay: dto.invoiceDueDay,
        whatsappNumber: dto.whatsappNumber,
        whatsappEnabled: dto.whatsappEnabled,
        whatsappPhoneNumberId: dto.whatsappPhoneNumberId,
        whatsappBusinessAccountId: dto.whatsappBusinessAccountId,
        whatsappAccessToken: dto.whatsappAccessToken,
        whatsappApiVersion: dto.whatsappApiVersion,
        defaultBillFormat: dto.defaultBillFormat,
        bankName: dto.bankName,
        bankAccountNo: dto.bankAccountNo,
        bankIfsc: dto.bankIfsc?.toUpperCase(),
        bankBranch: dto.bankBranch,
        upiId: dto.upiId,
        invoiceFooterNote: dto.invoiceFooterNote,
        invoiceTermsNote: dto.invoiceTermsNote,
        ...(dto.defaultGstPercent != null
          ? { defaultGstPercent: dto.defaultGstPercent }
          : {}),
        ...(dto.rentGstPercent !== undefined
          ? { rentGstPercent: dto.rentGstPercent }
          : {}),
        ...(dto.maintenanceGstPercent !== undefined
          ? { maintenanceGstPercent: dto.maintenanceGstPercent }
          : {}),
        ...(dto.powerGstPercent != null ? { powerGstPercent: dto.powerGstPercent } : {}),
        ...(dto.metaPixelId !== undefined ? { metaPixelId: dto.metaPixelId || null } : {}),
        ...(dto.googleAdsId !== undefined ? { googleAdsId: dto.googleAdsId || null } : {}),
        ...(dto.vacantAdsEnabled != null ? { vacantAdsEnabled: dto.vacantAdsEnabled } : {}),
        ...(dto.leaseTemplateHtml !== undefined
          ? { leaseTemplateHtml: dto.leaseTemplateHtml || null }
          : {}),
        ...(dto.emailEnabled != null ? { emailEnabled: dto.emailEnabled } : {}),
        ...(dto.smtpHost !== undefined ? { smtpHost: dto.smtpHost?.trim() || null } : {}),
        ...(dto.smtpPort != null ? { smtpPort: dto.smtpPort } : {}),
        ...(dto.smtpSecure != null ? { smtpSecure: dto.smtpSecure } : {}),
        ...(dto.smtpUser !== undefined ? { smtpUser: dto.smtpUser?.trim() || null } : {}),
        ...(dto.smtpPassword?.trim()
          ? { smtpPassword: dto.smtpPassword.trim() }
          : {}),
        ...(dto.smtpFromName !== undefined
          ? { smtpFromName: dto.smtpFromName?.trim() || null }
          : {}),
        ...(dto.emailProvider !== undefined
          ? { emailProvider: dto.emailProvider?.trim() || 'resend' }
          : {}),
        ...(dto.resendApiKey?.trim() ? { resendApiKey: dto.resendApiKey.trim() } : {}),
      },
    });
    return { settings: this.sanitizeSettings(settings) };
  }

  async getWhatsAppTemplates(tenantId: string) {
    return this.whatsapp.getStatus('workspace', tenantId);
  }

  async ensureWhatsAppTemplates(tenantId: string) {
    return this.whatsapp.ensureTemplates('workspace', tenantId);
  }

  async listBuildings(tenantId: string) {
    const buildings = await this.prisma.workspaceBuilding.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { units: { where: { deletedAt: null, isActive: true } } } },
      },
    });
    return { buildings };
  }

  async createBuilding(tenantId: string, dto: WorkspaceBuildingDto) {
    const building = await this.prisma.workspaceBuilding.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        address: dto.address,
        city: dto.city,
        state: dto.state,
        pincode: dto.pincode,
        floors: dto.floors ?? 1,
        sortOrder: dto.sortOrder ?? 0,
        ownershipType: dto.ownershipType ?? 'OWNED',
        landlordName: dto.landlordName?.trim() || null,
        landlordGstin: dto.landlordGstin?.trim() || null,
        landlordMonthlyRent: dto.landlordMonthlyRent ?? 0,
        landlordGstPercent: dto.landlordGstPercent ?? 18,
        landlordIssuesGstInvoice: dto.landlordIssuesGstInvoice ?? true,
      },
    });
    return { building };
  }

  async updateBuilding(
    tenantId: string,
    id: string,
    dto: UpdateWorkspaceBuildingDto,
  ) {
    await this.requireBuilding(tenantId, id);
    const building = await this.prisma.workspaceBuilding.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        address: dto.address,
        city: dto.city,
        state: dto.state,
        pincode: dto.pincode,
        floors: dto.floors,
        sortOrder: dto.sortOrder,
        ...(dto.ownershipType !== undefined ? { ownershipType: dto.ownershipType } : {}),
        ...(dto.landlordName !== undefined
          ? { landlordName: dto.landlordName?.trim() || null }
          : {}),
        ...(dto.landlordGstin !== undefined
          ? { landlordGstin: dto.landlordGstin?.trim() || null }
          : {}),
        ...(dto.landlordMonthlyRent != null ? { landlordMonthlyRent: dto.landlordMonthlyRent } : {}),
        ...(dto.landlordGstPercent != null ? { landlordGstPercent: dto.landlordGstPercent } : {}),
        ...(dto.landlordIssuesGstInvoice != null
          ? { landlordIssuesGstInvoice: dto.landlordIssuesGstInvoice }
          : {}),
      },
    });
    return { building };
  }

  async deleteBuilding(tenantId: string, id: string) {
    await this.requireBuilding(tenantId, id);
    const unitCount = await this.prisma.workspaceUnit.count({
      where: { buildingId: id, deletedAt: null },
    });
    if (unitCount > 0) {
      throw new BadRequestException(
        'Remove or reassign units before deleting this building',
      );
    }
    await this.prisma.workspaceBuilding.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { deleted: true };
  }

  async listUnits(tenantId: string, buildingId?: string) {
    const units = await this.prisma.workspaceUnit.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(buildingId ? { buildingId } : {}),
      },
      include: { building: { select: { id: true, name: true } } },
      orderBy: [{ buildingId: 'asc' }, { sortOrder: 'asc' }, { unitNo: 'asc' }],
    });
    return {
      units: units.map((u) => ({
        ...u,
        areaSft: Number(u.areaSft),
        rentPerSft: Number(u.rentPerSft),
        rentBillingMode: u.rentBillingMode,
        rentMonthlyLumpsum: Number(u.rentMonthlyLumpsum),
        gstPercentOverride:
          u.gstPercentOverride != null ? Number(u.gstPercentOverride) : null,
        maintenancePerSft: Number(u.maintenancePerSft),
        maintenanceLumpsum: Number(u.maintenanceLumpsum),
        powerUnitRate: Number(u.powerUnitRate),
        powerMonthlyFlat: Number(u.powerMonthlyFlat),
        images: Array.isArray(u.images) ? (u.images as string[]) : [],
        estMonthlyBill: monthlyBillEstimate(u),
      })),
    };
  }

  async createUnit(tenantId: string, dto: WorkspaceUnitDto) {
    await this.requireBuilding(tenantId, dto.buildingId);
    const duplicate = await this.prisma.workspaceUnit.findFirst({
      where: {
        tenantId,
        buildingId: dto.buildingId,
        unitNo: dto.unitNo.trim(),
        deletedAt: null,
      },
    });
    if (duplicate) {
      throw new BadRequestException(`Unit ${dto.unitNo} already exists in this building`);
    }

    const unit = await this.prisma.workspaceUnit.create({
      data: {
        tenantId,
        buildingId: dto.buildingId,
        unitNo: dto.unitNo.trim(),
        floor: dto.floor ?? 1,
        unitType: dto.unitType ?? 'PRIVATE_OFFICE',
        areaSft: dto.areaSft,
        status: dto.status ?? 'VACANT',
        rentPerSft: dto.rentPerSft ?? 0,
        rentBillingMode: dto.rentBillingMode ?? 'PER_SFT',
        rentMonthlyLumpsum: dto.rentMonthlyLumpsum ?? 0,
        gstPercentOverride: dto.gstPercentOverride ?? null,
        billingGstin: dto.billingGstin?.toUpperCase().trim() || null,
        maintenanceMode: dto.maintenanceMode ?? 'PER_SFT',
        maintenancePerSft: dto.maintenancePerSft ?? 0,
        maintenanceLumpsum: dto.maintenanceLumpsum ?? 0,
        powerBillingMode: dto.powerBillingMode ?? 'PER_UNIT',
        powerUnitRate: dto.powerUnitRate ?? 0,
        powerMonthlyFlat: dto.powerMonthlyFlat ?? 0,
        meterNo: dto.meterNo,
        meterOpeningReading: dto.meterOpeningReading ?? null,
        meterLastClosingReading: dto.meterLastClosingReading ?? null,
        rentGstTreatment: dto.rentGstTreatment ?? 'EXCLUSIVE',
        maintenanceGstTreatment: dto.maintenanceGstTreatment ?? 'EXCLUSIVE',
        furnishing: dto.furnishing ?? 'UNFURNISHED',
        seatCount: dto.seatCount ?? null,
        notes: dto.notes,
        amenities: (dto.amenities ?? {}) as Prisma.InputJsonValue,
        images: dto.images ?? [],
        sortOrder: dto.sortOrder ?? 0,
      },
      include: { building: { select: { id: true, name: true } } },
    });
    return { unit };
  }

  async updateUnit(tenantId: string, id: string, dto: UpdateWorkspaceUnitDto) {
    const existing = await this.requireUnit(tenantId, id);
    if (dto.buildingId && dto.buildingId !== existing.buildingId) {
      await this.requireBuilding(tenantId, dto.buildingId);
    }
    if (dto.unitNo) {
      const duplicate = await this.prisma.workspaceUnit.findFirst({
        where: {
          tenantId,
          buildingId: dto.buildingId ?? existing.buildingId,
          unitNo: dto.unitNo.trim(),
          deletedAt: null,
          NOT: { id },
        },
      });
      if (duplicate) {
        throw new BadRequestException(`Unit ${dto.unitNo} already exists`);
      }
    }

    const unit = await this.prisma.workspaceUnit.update({
      where: { id },
      data: {
        buildingId: dto.buildingId,
        unitNo: dto.unitNo?.trim(),
        floor: dto.floor,
        unitType: dto.unitType,
        areaSft: dto.areaSft,
        status: dto.status,
        rentPerSft: dto.rentPerSft,
        rentBillingMode: dto.rentBillingMode,
        rentMonthlyLumpsum: dto.rentMonthlyLumpsum,
        gstPercentOverride: dto.gstPercentOverride,
        billingGstin: dto.billingGstin?.toUpperCase().trim() || null,
        maintenanceMode: dto.maintenanceMode,
        maintenancePerSft: dto.maintenancePerSft,
        maintenanceLumpsum: dto.maintenanceLumpsum,
        powerBillingMode: dto.powerBillingMode,
        powerUnitRate: dto.powerUnitRate,
        powerMonthlyFlat: dto.powerMonthlyFlat,
        meterNo: dto.meterNo,
        ...(dto.meterOpeningReading !== undefined
          ? { meterOpeningReading: dto.meterOpeningReading }
          : {}),
        ...(dto.meterLastClosingReading !== undefined
          ? { meterLastClosingReading: dto.meterLastClosingReading }
          : {}),
        ...(dto.rentGstTreatment !== undefined
          ? { rentGstTreatment: dto.rentGstTreatment }
          : {}),
        ...(dto.maintenanceGstTreatment !== undefined
          ? { maintenanceGstTreatment: dto.maintenanceGstTreatment }
          : {}),
        ...(dto.furnishing !== undefined ? { furnishing: dto.furnishing } : {}),
        ...(dto.seatCount !== undefined ? { seatCount: dto.seatCount } : {}),
        notes: dto.notes,
        ...(dto.amenities !== undefined
          ? { amenities: dto.amenities as Prisma.InputJsonValue }
          : {}),
        ...(dto.images !== undefined ? { images: dto.images } : {}),
        sortOrder: dto.sortOrder,
      },
      include: { building: { select: { id: true, name: true } } },
    });
    return { unit };
  }

  async deleteUnit(tenantId: string, id: string) {
    await this.requireUnit(tenantId, id);
    await this.prisma.workspaceUnit.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { deleted: true };
  }

  async getPublicConfig(tenantId: string) {
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Workspace not found');

    const vacantUnits = await this.prisma.workspaceUnit.findMany({
      where: { tenantId, status: 'VACANT', deletedAt: null, isActive: true },
      include: { building: { select: { name: true, city: true } } },
      orderBy: [{ sortOrder: 'asc' }, { unitNo: 'asc' }],
      take: 20,
    });

    return {
      propertyName: settings.propertyName,
      slug: settings.slug,
      customDomain: settings.customDomain,
      tagline: settings.tagline,
      description: settings.description,
      phone: settings.phone,
      email: settings.email,
      address: settings.address,
      city: settings.city,
      state: settings.state,
      pincode: settings.pincode,
      primaryColor: settings.primaryColor,
      accentColor: settings.accentColor,
      logoUrl: settings.logoUrl,
      faviconUrl: settings.faviconUrl,
      galleryImages: Array.isArray(settings.galleryImages)
        ? (settings.galleryImages as string[])
        : [],
      metaPixelId: settings.metaPixelId,
      googleAdsId: settings.googleAdsId,
      vacantAdsEnabled: settings.vacantAdsEnabled,
      googleVacantFeedUrl: `/api/workspace/public/feeds/google-vacant.xml?slug=${settings.slug}`,
      metaVacantFeedUrl: `/api/workspace/public/feeds/meta-vacant.csv?slug=${settings.slug}`,
      vacantUnits: vacantUnits.map((u) => ({
        id: u.id,
        unitNo: u.unitNo,
        floor: u.floor,
        unitType: u.unitType,
        areaSft: Number(u.areaSft),
        rentPerSft: Number(u.rentPerSft),
        rentBillingMode: u.rentBillingMode,
        rentMonthlyLumpsum: Number(u.rentMonthlyLumpsum),
        maintenanceMode: u.maintenanceMode,
        maintenancePerSft: Number(u.maintenancePerSft),
        maintenanceLumpsum: Number(u.maintenanceLumpsum),
        building: u.building.name,
        city: u.building.city,
        estMonthlyRent: monthlyRentOnly(u),
        estMonthlyBill: monthlyBillEstimate(u),
        images: Array.isArray(u.images) ? (u.images as string[]) : [],
        amenities:
          u.amenities && typeof u.amenities === 'object' && !Array.isArray(u.amenities)
            ? (u.amenities as Record<string, unknown>)
            : {},
      })),
    };
  }

  private async requireBuilding(tenantId: string, id: string) {
    const building = await this.prisma.workspaceBuilding.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!building) throw new NotFoundException('Building not found');
    return building;
  }

  private async requireUnit(tenantId: string, id: string) {
    const unit = await this.prisma.workspaceUnit.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!unit) throw new NotFoundException('Unit not found');
    return unit;
  }
}
