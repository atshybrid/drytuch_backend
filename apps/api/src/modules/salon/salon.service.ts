import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  SalonAppointmentSource,
  SalonAppointmentStatus,
  SalonInvoiceStatus,
  SalonPaymentMethod,
  SalonRoomStatus,
  SalonStaffRole,
  SalonVisitServiceStatus,
  SalonVisitStatus,
} from '@prisma/client';
import type { SalonSettings } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  AddSalonVisitServiceDto,
  BulkAddSalonVisitServicesDto,
  CreateSalonInvoiceDto,
  PublicBookDto,
  SalonAppointmentDto,
  SalonCategoryDto,
  SalonClientDto,
  SalonCouponDto,
  SalonMembershipDto,
  SalonPackageDto,
  SalonPayrollPeriodDto,
  SalonAttendanceDto,
  SalonRoomDto,
  SellSalonPackageDto,
  SalonServiceDto,
  SalonStaffDto,
  StartSalonVisitDto,
  UpdateSalonAppointmentStatusDto,
  UpdateSalonCategoryDto,
  UpdateSalonClientDto,
  UpdateSalonCouponDto,
  UpdateSalonPackageDto,
  UpdateSalonRoomDto,
  UpdateSalonServiceDto,
  UpdateSalonSettingsDto,
  UpdateSalonStaffDto,
} from './dto/salon.dto';
import {
  DEFAULT_WHATSAPP_INVOICE_TEMPLATE,
  formatInvoiceLinesForMessage,
  maskSecret,
  renderInvoiceTemplate,
} from './salon-billing.util';
import { WhatsAppService } from '../whatsapp/whatsapp.service';

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function istDayRange(dateStr?: string) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00+05:30`) : new Date();
  const start = new Date(base);
  start.setHours(0, 0, 0, 0);
  const end = new Date(base);
  end.setHours(23, 59, 59, 999);
  const label = start.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { start, end, label };
}

function istPeriodRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59.999+05:30`);
  const days =
    Math.max(
      1,
      Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
    );
  return { start, end, days };
}

@Injectable()
export class SalonService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  // ── Tenant resolve (public) ────────────────────────────

  async resolveTenantId(slugOrDomain?: string, host?: string): Promise<string> {
    if (slugOrDomain) {
      const bySlug = await this.prisma.salonSettings.findFirst({
        where: { slug: slugOrDomain },
      });
      if (bySlug) return bySlug.tenantId;
      const byDomain = await this.prisma.salonSettings.findFirst({
        where: { customDomain: slugOrDomain },
      });
      if (byDomain) return byDomain.tenantId;
    }
    if (host) {
      const clean = host.split(':')[0].toLowerCase();
      const byHost = await this.prisma.salonSettings.findFirst({
        where: {
          OR: [{ customDomain: clean }, { slug: clean.split('.')[0] }],
        },
      });
      if (byHost) return byHost.tenantId;
    }
    throw new NotFoundException('Salon not found');
  }

  // ── Dashboard / tools ──────────────────────────────────

  async dashboard(tenantId: string) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const monthStart = new Date(start.getFullYear(), start.getMonth(), 1);

    const [
      todayAppts,
      upcoming,
      clients,
      services,
      staff,
      todayRevenue,
      monthRevenue,
      recentInvoices,
    ] = await Promise.all([
      this.prisma.salonAppointment.count({
        where: {
          tenantId,
          startAt: { gte: start, lte: end },
          status: { notIn: ['CANCELLED'] },
        },
      }),
      this.prisma.salonAppointment.count({
        where: {
          tenantId,
          startAt: { gte: new Date() },
          status: { in: ['BOOKED', 'CONFIRMED'] },
        },
      }),
      this.prisma.salonClient.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.salonService.count({
        where: { tenantId, deletedAt: null, isActive: true },
      }),
      this.prisma.salonStaff.count({
        where: { tenantId, deletedAt: null, isActive: true },
      }),
      this.prisma.salonInvoice.aggregate({
        where: {
          tenantId,
          status: 'PAID',
          paidAt: { gte: start, lte: end },
        },
        _sum: { total: true },
      }),
      this.prisma.salonInvoice.aggregate({
        where: {
          tenantId,
          status: 'PAID',
          paidAt: { gte: monthStart },
        },
        _sum: { total: true },
      }),
      this.prisma.salonInvoice.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { client: { select: { id: true, name: true, mobile: true } } },
      }),
    ]);

    const todayBoard = await this.prisma.salonAppointment.findMany({
      where: {
        tenantId,
        startAt: { gte: start, lte: end },
        status: { notIn: ['CANCELLED'] },
      },
      orderBy: { startAt: 'asc' },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        service: { select: { id: true, name: true, durationMins: true, price: true } },
        staff: { select: { id: true, name: true, color: true } },
      },
    });

    return {
      stats: {
        todayAppointments: todayAppts,
        upcoming,
        clients,
        services,
        staff,
        todayRevenue: Number(todayRevenue._sum.total ?? 0),
        monthRevenue: Number(monthRevenue._sum.total ?? 0),
      },
      todayBoard: todayBoard.map(this.mapAppointment),
      recentInvoices: recentInvoices.map(this.mapInvoice),
    };
  }

  async businessInsights(tenantId: string) {
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const [topServicesRaw, staffPerfRaw, newClients] = await Promise.all([
      this.prisma.salonInvoiceLine.groupBy({
        by: ['serviceId', 'description'],
        where: {
          invoice: { tenantId, status: 'PAID', paidAt: { gte: since } },
          serviceId: { not: null },
        },
        _sum: { lineTotal: true, quantity: true },
      }),
      this.prisma.salonInvoiceLine.groupBy({
        by: ['staffId'],
        where: {
          invoice: { tenantId, status: 'PAID', paidAt: { gte: since } },
          staffId: { not: null },
        },
        _sum: { lineTotal: true },
      }),
      this.prisma.salonClient.count({
        where: { tenantId, createdAt: { gte: since }, deletedAt: null },
      }),
    ]);

    const topServices = topServicesRaw
      .sort((a, b) => Number(b._sum.lineTotal ?? 0) - Number(a._sum.lineTotal ?? 0))
      .slice(0, 8);
    const staffPerf = staffPerfRaw
      .sort((a, b) => Number(b._sum.lineTotal ?? 0) - Number(a._sum.lineTotal ?? 0))
      .slice(0, 8);

    const staffIds = staffPerf.map((s) => s.staffId!).filter(Boolean);
    const staffRows = await this.prisma.salonStaff.findMany({
      where: { id: { in: staffIds } },
      select: { id: true, name: true },
    });
    const staffMap = Object.fromEntries(staffRows.map((s) => [s.id, s.name]));

    return {
      periodDays: 30,
      newClients,
      topServices: topServices.map((s) => ({
        serviceId: s.serviceId,
        name: s.description,
        qty: s._sum.quantity ?? 0,
        revenue: Number(s._sum.lineTotal ?? 0),
      })),
      staffPerformance: staffPerf.map((s) => ({
        staffId: s.staffId,
        name: staffMap[s.staffId!] ?? 'Unknown',
        revenue: Number(s._sum.lineTotal ?? 0),
      })),
    };
  }

  // ── Settings ───────────────────────────────────────────

  async getSettings(tenantId: string) {
    let settings = await this.prisma.salonSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) {
      const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw new NotFoundException('Tenant not found');
      const slug = slugify(tenant.businessName) || `salon-${tenantId.slice(0, 8)}`;
      settings = await this.prisma.salonSettings.create({
        data: {
          tenantId,
          salonName: tenant.businessName,
          slug,
          phone: tenant.mobile ?? undefined,
          email: tenant.email ?? undefined,
          gstin: tenant.gstin ?? undefined,
          openTime: '10:00',
          closeTime: '20:00',
          primaryColor: '#1F4D3A',
          accentColor: '#C4A484',
        },
      });
    }
    return { settings: this.sanitizeSettings(settings) };
  }

  async updateSettings(tenantId: string, dto: UpdateSalonSettingsDto) {
    await this.getSettings(tenantId);
    const data: Prisma.SalonSettingsUpdateInput = {
      ...dto,
      customDomain: dto.customDomain === '' ? null : dto.customDomain,
    };
    // Never overwrite token when client sends masked placeholder or empty
    if (
      dto.whatsappAccessToken === undefined ||
      dto.whatsappAccessToken === '' ||
      dto.whatsappAccessToken.includes('*')
    ) {
      delete (data as { whatsappAccessToken?: string }).whatsappAccessToken;
    }
    const settings = await this.prisma.salonSettings.update({
      where: { tenantId },
      data,
    });

    // When tenant (or global) keys exist, request/sync Meta templates
    if (
      (settings.whatsappAccessToken && settings.whatsappPhoneNumberId) ||
      this.whatsapp.globalCreds()
    ) {
      void this.whatsapp.ensureTemplates('salon', tenantId).catch(() => undefined);
    }

    return { settings: this.sanitizeSettings(settings) };
  }

  async getWhatsAppTemplates(tenantId: string) {
    return this.whatsapp.getStatus('salon', tenantId);
  }

  async ensureWhatsAppTemplates(tenantId: string) {
    return this.whatsapp.ensureTemplates('salon', tenantId);
  }

  private sanitizeSettings(settings: SalonSettings) {
    const { whatsappAccessToken, ...rest } = settings;
    return {
      ...rest,
      whatsappAccessTokenConfigured: Boolean(whatsappAccessToken),
      whatsappAccessTokenPreview: maskSecret(whatsappAccessToken ?? undefined),
      whatsappInvoiceTemplate:
        settings.whatsappInvoiceTemplate ?? DEFAULT_WHATSAPP_INVOICE_TEMPLATE,
    };
  }

  async getPublicConfig(tenantId: string) {
    const { settings } = await this.getSettings(tenantId);
    const [categories, services, staff] = await Promise.all([
      this.listCategories(tenantId, true),
      this.listServices(tenantId, true),
      this.listStaff(tenantId, true),
    ]);
    return {
      salon: {
        name: settings.salonName,
        slug: settings.slug,
        tagline: settings.tagline,
        description: settings.description,
        phone: settings.phone,
        email: settings.email,
        address: settings.address,
        city: settings.city,
        state: settings.state,
        logoUrl: settings.logoUrl,
        coverUrl: settings.coverUrl,
        primaryColor: settings.primaryColor,
        accentColor: settings.accentColor,
        bookingEnabled: settings.bookingEnabled,
        openTime: settings.openTime,
        closeTime: settings.closeTime,
        slotMinutes: settings.slotMinutes,
        whatsappNumber: settings.whatsappNumber,
      },
      categories: categories.categories,
      services: services.services,
      staff: staff.staff,
    };
  }

  // ── Categories ─────────────────────────────────────────

  async listCategories(tenantId: string, activeOnly = false) {
    const categories = await this.prisma.salonServiceCategory.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { categories };
  }

  async createCategory(tenantId: string, dto: SalonCategoryDto) {
    const slug = await this.uniqueCategorySlug(tenantId, slugify(dto.name));
    const category = await this.prisma.salonServiceCategory.create({
      data: {
        tenantId,
        name: dto.name,
        slug,
        description: dto.description,
        imageUrl: dto.imageUrl,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
    return { category };
  }

  async updateCategory(tenantId: string, id: string, dto: UpdateSalonCategoryDto) {
    await this.requireCategory(tenantId, id);
    const category = await this.prisma.salonServiceCategory.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name ? { slug: await this.uniqueCategorySlug(tenantId, slugify(dto.name), id) } : {}),
      },
    });
    return { category };
  }

  async deleteCategory(tenantId: string, id: string) {
    await this.requireCategory(tenantId, id);
    await this.prisma.salonServiceCategory.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { ok: true };
  }

  // ── Services ───────────────────────────────────────────

  async listServices(tenantId: string, activeOnly = false) {
    const services = await this.prisma.salonService.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(activeOnly ? { isActive: true } : {}),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        gstRate: { select: { id: true, code: true, percentage: true } },
        sac: { select: { id: true, code: true, description: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return {
      services: services.map((s) => ({
        ...s,
        price: Number(s.price),
        gstPercent: Number(s.gstRate.percentage),
      })),
    };
  }

  async createService(tenantId: string, dto: SalonServiceDto) {
    await this.requireCategory(tenantId, dto.categoryId);
    const slug = await this.uniqueServiceSlug(tenantId, slugify(dto.name));
    const service = await this.prisma.salonService.create({
      data: {
        tenantId,
        categoryId: dto.categoryId,
        name: dto.name,
        slug,
        description: dto.description,
        inclusions: dto.inclusions ?? [],
        durationMins: dto.durationMins,
        bufferMins: dto.bufferMins ?? 0,
        price: dto.price,
        gstRateId: dto.gstRateId,
        sacId: dto.sacId,
        imageUrl: dto.imageUrl,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
        isFeatured: dto.isFeatured ?? false,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        gstRate: { select: { id: true, code: true, percentage: true } },
        sac: { select: { id: true, code: true } },
      },
    });
    return { service: { ...service, price: Number(service.price) } };
  }

  async updateService(tenantId: string, id: string, dto: UpdateSalonServiceDto) {
    await this.requireService(tenantId, id);
    if (dto.categoryId) await this.requireCategory(tenantId, dto.categoryId);
    const service = await this.prisma.salonService.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name
          ? { slug: await this.uniqueServiceSlug(tenantId, slugify(dto.name), id) }
          : {}),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        gstRate: { select: { id: true, code: true, percentage: true } },
        sac: { select: { id: true, code: true } },
      },
    });
    return { service: { ...service, price: Number(service.price) } };
  }

  async deleteService(tenantId: string, id: string) {
    await this.requireService(tenantId, id);
    await this.prisma.salonService.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { ok: true };
  }

  // ── Staff ──────────────────────────────────────────────

  async listStaff(tenantId: string, activeOnly = false) {
    const staff = await this.prisma.salonStaff.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(activeOnly ? { isActive: true } : {}),
      },
      include: {
        services: { select: { serviceId: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return {
      staff: staff.map((s) => ({
        ...s,
        commissionPct: s.commissionPct != null ? Number(s.commissionPct) : null,
        baseSalary: s.baseSalary != null ? Number(s.baseSalary) : null,
        serviceIds: s.services.map((x) => x.serviceId),
        services: undefined,
      })),
    };
  }

  async createStaff(tenantId: string, dto: SalonStaffDto) {
    const staff = await this.prisma.salonStaff.create({
      data: {
        tenantId,
        name: dto.name,
        mobile: dto.mobile,
        email: dto.email,
        role: (dto.role as SalonStaffRole) ?? SalonStaffRole.STYLIST,
        bio: dto.bio,
        specialties: dto.specialties ?? [],
        avatarUrl: dto.avatarUrl,
        color: dto.color,
        commissionPct: dto.commissionPct,
        baseSalary: dto.baseSalary,
        isActive: dto.isActive ?? true,
        ...(dto.serviceIds?.length
          ? {
              services: {
                create: dto.serviceIds.map((serviceId) => ({ serviceId })),
              },
            }
          : {}),
      },
      include: { services: { select: { serviceId: true } } },
    });
    return {
      staff: {
        ...staff,
        commissionPct: staff.commissionPct != null ? Number(staff.commissionPct) : null,
        serviceIds: staff.services.map((x) => x.serviceId),
      },
    };
  }

  async updateStaff(tenantId: string, id: string, dto: UpdateSalonStaffDto) {
    await this.requireStaff(tenantId, id);
    const { serviceIds, ...rest } = dto;
    if (serviceIds) {
      await this.prisma.salonStaffService.deleteMany({ where: { staffId: id } });
      if (serviceIds.length) {
        await this.prisma.salonStaffService.createMany({
          data: serviceIds.map((serviceId) => ({ staffId: id, serviceId })),
        });
      }
    }
    const staff = await this.prisma.salonStaff.update({
      where: { id },
      data: {
        ...rest,
        role: rest.role as SalonStaffRole | undefined,
        specialties: rest.specialties as Prisma.InputJsonValue | undefined,
      },
      include: { services: { select: { serviceId: true } } },
    });
    return {
      staff: {
        ...staff,
        commissionPct: staff.commissionPct != null ? Number(staff.commissionPct) : null,
        serviceIds: staff.services.map((x) => x.serviceId),
      },
    };
  }

  async deleteStaff(tenantId: string, id: string) {
    await this.requireStaff(tenantId, id);
    await this.prisma.salonStaff.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { ok: true };
  }

  // ── Clients (CMS) ──────────────────────────────────────

  async listClients(tenantId: string, search?: string) {
    const clients = await this.prisma.salonClient.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { mobile: { contains: search } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    return {
      clients: clients.map((c) => ({
        ...c,
        totalSpend: Number(c.totalSpend),
      })),
    };
  }

  async getClient(tenantId: string, id: string) {
    const client = await this.requireClient(tenantId, id);
    const [appointments, invoices, memberships] = await Promise.all([
      this.prisma.salonAppointment.findMany({
        where: { tenantId, clientId: id },
        orderBy: { startAt: 'desc' },
        take: 20,
        include: {
          client: { select: { id: true, name: true, mobile: true } },
          service: { select: { id: true, name: true, durationMins: true, price: true } },
          staff: { select: { id: true, name: true, color: true } },
        },
      }),
      this.prisma.salonInvoice.findMany({
        where: { tenantId, clientId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.salonMembership.findMany({
        where: { tenantId, clientId: id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      client: { ...client, totalSpend: Number(client.totalSpend) },
      appointments: appointments.map(this.mapAppointment),
      invoices: invoices.map(this.mapInvoice),
      memberships: memberships.map((m) => ({
        ...m,
        prepaidBalance: Number(m.prepaidBalance),
      })),
    };
  }

  async createClient(tenantId: string, dto: SalonClientDto) {
    const existing = await this.prisma.salonClient.findFirst({
      where: { tenantId, mobile: dto.mobile, deletedAt: null },
    });
    if (existing) throw new BadRequestException('Client with this mobile already exists');
    const client = await this.prisma.salonClient.create({
      data: {
        tenantId,
        name: dto.name,
        mobile: dto.mobile,
        email: dto.email,
        gender: dto.gender,
        dob: dto.dob ? new Date(dto.dob) : undefined,
        notes: dto.notes,
        allergies: dto.allergies,
        tags: dto.tags ?? [],
      },
    });
    return { client: { ...client, totalSpend: Number(client.totalSpend) } };
  }

  async updateClient(tenantId: string, id: string, dto: UpdateSalonClientDto) {
    await this.requireClient(tenantId, id);
    const client = await this.prisma.salonClient.update({
      where: { id },
      data: {
        ...dto,
        dob: dto.dob ? new Date(dto.dob) : undefined,
      },
    });
    return { client: { ...client, totalSpend: Number(client.totalSpend) } };
  }

  async upsertClientByMobile(
    tenantId: string,
    data: { name: string; mobile: string; email?: string },
  ) {
    const existing = await this.prisma.salonClient.findFirst({
      where: { tenantId, mobile: data.mobile, deletedAt: null },
    });
    if (existing) {
      return this.prisma.salonClient.update({
        where: { id: existing.id },
        data: {
          name: data.name || existing.name,
          email: data.email ?? existing.email,
        },
      });
    }
    return this.prisma.salonClient.create({
      data: {
        tenantId,
        name: data.name,
        mobile: data.mobile,
        email: data.email,
      },
    });
  }

  // ── Packages & memberships ─────────────────────────────

  async listPackages(tenantId: string) {
    const packages = await this.prisma.salonPackage.findMany({
      where: { tenantId, deletedAt: null },
      include: {
        gstRate: { select: { id: true, code: true, percentage: true } },
        sac: { select: { id: true, code: true } },
      },
      orderBy: { sortOrder: 'asc' },
    });
    return {
      packages: packages.map((p) => ({ ...p, price: Number(p.price) })),
    };
  }

  async createPackage(tenantId: string, dto: SalonPackageDto) {
    const pkg = await this.prisma.salonPackage.create({
      data: {
        tenantId,
        name: dto.name,
        description: dto.description,
        price: dto.price,
        validityDays: dto.validityDays ?? 90,
        items: dto.items as unknown as Prisma.InputJsonValue,
        gstRateId: dto.gstRateId,
        sacId: dto.sacId,
        isActive: dto.isActive ?? true,
      },
    });
    return { package: { ...pkg, price: Number(pkg.price) } };
  }

  async updatePackage(tenantId: string, id: string, dto: UpdateSalonPackageDto) {
    const existing = await this.prisma.salonPackage.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Package not found');
    const pkg = await this.prisma.salonPackage.update({
      where: { id },
      data: {
        ...dto,
        items: dto.items
          ? (dto.items as unknown as Prisma.InputJsonValue)
          : undefined,
      },
    });
    return { package: { ...pkg, price: Number(pkg.price) } };
  }

  async createMembership(tenantId: string, dto: SalonMembershipDto) {
    await this.requireClient(tenantId, dto.clientId);
    if (dto.packageId) {
      const pkg = await this.prisma.salonPackage.findFirst({
        where: { id: dto.packageId, tenantId, deletedAt: null },
      });
      if (!pkg) throw new NotFoundException('Package not found');
    }
    const membership = await this.prisma.salonMembership.create({
      data: {
        tenantId,
        clientId: dto.clientId,
        packageId: dto.packageId,
        name: dto.name,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        balanceSessions: dto.balanceSessions ?? 0,
        prepaidBalance: dto.prepaidBalance ?? 0,
        notes: dto.notes,
      },
    });
    return {
      membership: {
        ...membership,
        prepaidBalance: Number(membership.prepaidBalance),
      },
    };
  }

  async listMemberships(tenantId: string) {
    const memberships = await this.prisma.salonMembership.findMany({
      where: { tenantId },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        package: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return {
      memberships: memberships.map((m) => ({
        ...m,
        prepaidBalance: Number(m.prepaidBalance),
      })),
    };
  }

  // ── Appointments ───────────────────────────────────────

  async listAppointments(
    tenantId: string,
    opts: { from?: string; to?: string; staffId?: string; status?: string } = {},
  ) {
    const from = opts.from ? new Date(opts.from) : new Date();
    if (!opts.from) from.setHours(0, 0, 0, 0);
    const to = opts.to ? new Date(opts.to) : new Date(from);
    if (!opts.to) {
      to.setDate(to.getDate() + 1);
      to.setHours(23, 59, 59, 999);
    }

    const appointments = await this.prisma.salonAppointment.findMany({
      where: {
        tenantId,
        startAt: { gte: from, lte: to },
        ...(opts.staffId ? { staffId: opts.staffId } : {}),
        ...(opts.status
          ? { status: opts.status as SalonAppointmentStatus }
          : {}),
      },
      orderBy: { startAt: 'asc' },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        service: {
          select: { id: true, name: true, durationMins: true, price: true },
        },
        staff: { select: { id: true, name: true, color: true } },
      },
    });
    return { appointments: appointments.map(this.mapAppointment) };
  }

  async createAppointment(tenantId: string, dto: SalonAppointmentDto) {
    const service = await this.requireService(tenantId, dto.serviceId);
    await this.requireClient(tenantId, dto.clientId);
    if (dto.staffId) await this.requireStaff(tenantId, dto.staffId);

    const startAt = new Date(dto.startAt);
    const endAt = new Date(
      startAt.getTime() + (service.durationMins + service.bufferMins) * 60_000,
    );

    if (dto.staffId) {
      await this.assertStaffFree(tenantId, dto.staffId, startAt, endAt);
    }

    const appointment = await this.prisma.salonAppointment.create({
      data: {
        tenantId,
        clientId: dto.clientId,
        serviceId: dto.serviceId,
        staffId: dto.staffId,
        startAt,
        endAt,
        source: (dto.source as SalonAppointmentSource) ?? 'ONLINE',
        notes: dto.notes,
        price: service.price,
        status: 'BOOKED',
      },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        service: {
          select: { id: true, name: true, durationMins: true, price: true },
        },
        staff: { select: { id: true, name: true, color: true } },
      },
    });

    void this.notifyAppointmentWhatsApp(tenantId, appointment, 'confirm').catch(
      () => undefined,
    );

    return { appointment: this.mapAppointment(appointment) };
  }

  async updateAppointmentStatus(
    tenantId: string,
    id: string,
    dto: UpdateSalonAppointmentStatusDto,
  ) {
    const existing = await this.prisma.salonAppointment.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Appointment not found');

    const appointment = await this.prisma.salonAppointment.update({
      where: { id },
      data: {
        status: dto.status as SalonAppointmentStatus,
        cancelledAt: dto.status === 'CANCELLED' ? new Date() : existing.cancelledAt,
      },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        service: {
          select: { id: true, name: true, durationMins: true, price: true },
        },
        staff: { select: { id: true, name: true, color: true } },
      },
    });

    if (dto.status === 'COMPLETED') {
      await this.prisma.salonClient.update({
        where: { id: existing.clientId },
        data: {
          visitCount: { increment: 1 },
          lastVisitAt: new Date(),
        },
      });
    }

    void this.notifyAppointmentWhatsApp(tenantId, appointment, 'status').catch(
      () => undefined,
    );

    return { appointment: this.mapAppointment(appointment) };
  }

  private async notifyAppointmentWhatsApp(
    tenantId: string,
    appointment: {
      startAt: Date;
      status: string;
      client: { name: string; mobile: string };
      service: { name: string };
    },
    mode: 'confirm' | 'status',
  ) {
    const creds = await this.whatsapp.resolveSalonCreds(tenantId);
    const settings = await this.prisma.salonSettings.findUnique({
      where: { tenantId },
    });
    const salonName = settings?.salonName ?? 'Salon';
    const whenDate = appointment.startAt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const whenTime = appointment.startAt.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
    });
    const whenFull = `${whenDate} ${whenTime}`;

    if (!creds) {
      return;
    }

    if (mode === 'confirm') {
      const fallback = `Hi ${appointment.client.name}, your appointment at ${salonName} is confirmed for ${whenFull}. Service: ${appointment.service.name}. See you soon!`;
      await this.whatsapp.sendTemplateMessage({
        creds,
        to: appointment.client.mobile,
        key: 'appointment_confirm',
        params: [
          appointment.client.name,
          salonName,
          whenDate,
          whenTime,
          appointment.service.name,
        ],
        fallbackText: fallback,
      });
      return;
    }

    const fallback = `Hi ${appointment.client.name}, your appointment at ${salonName} on ${whenFull} is now ${appointment.status}.`;
    await this.whatsapp.sendTemplateMessage({
      creds,
      to: appointment.client.mobile,
      key: 'appointment_status',
      params: [
        appointment.client.name,
        salonName,
        whenFull,
        appointment.status,
      ],
      fallbackText: fallback,
    });
  }

  async publicBook(tenantId: string, dto: PublicBookDto) {
    const { settings } = await this.getSettings(tenantId);
    if (!settings.bookingEnabled) {
      throw new BadRequestException('Online booking is disabled');
    }
    const client = await this.upsertClientByMobile(tenantId, {
      name: dto.clientName,
      mobile: dto.clientMobile,
      email: dto.clientEmail,
    });
    return this.createAppointment(tenantId, {
      clientId: client.id,
      serviceId: dto.serviceId,
      staffId: dto.staffId,
      startAt: dto.startAt,
      source: 'ONLINE',
      notes: dto.notes,
    });
  }

  // ── Billing / GST invoices ─────────────────────────────

  async listInvoices(tenantId: string) {
    const invoices = await this.prisma.salonInvoice.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        lines: true,
      },
    });
    return {
      invoices: invoices.map((inv) => ({
        ...this.mapInvoice(inv),
        lines: inv.lines.map((l) => ({
          ...l,
          unitPrice: Number(l.unitPrice),
          gstPercent: Number(l.gstPercent),
          taxable: Number(l.taxable),
          cgst: Number(l.cgst),
          sgst: Number(l.sgst),
          igst: Number(l.igst),
          lineTotal: Number(l.lineTotal),
        })),
      })),
    };
  }

  async createInvoice(tenantId: string, dto: CreateSalonInvoiceDto) {
    await this.requireClient(tenantId, dto.clientId);
    const interState = dto.interState === true;

    const computed = dto.lines.map((line) => {
      const qty = line.quantity ?? 1;
      const gross = round2(line.unitPrice * qty);
      const taxable = round2(gross);
      const tax = round2((taxable * line.gstPercent) / 100);
      const half = round2(tax / 2);
      const cgst = interState ? 0 : half;
      const sgst = interState ? 0 : round2(tax - half);
      const igst = interState ? tax : 0;
      return {
        serviceId: line.serviceId,
        staffId: line.staffId,
        description: line.description,
        sacCode: line.sacCode,
        quantity: qty,
        unitPrice: line.unitPrice,
        gstPercent: line.gstPercent,
        taxable,
        cgst,
        sgst,
        igst,
        lineTotal: round2(taxable + tax),
      };
    });

    const subtotal = round2(computed.reduce((s, l) => s + l.taxable, 0));

    let couponId: string | undefined;
    let couponCode: string | undefined;
    let couponDiscount = 0;
    if (dto.couponCode?.trim()) {
      const validated = await this.computeCouponDiscount(
        tenantId,
        dto.couponCode.trim(),
        subtotal,
      );
      couponId = validated.couponId;
      couponCode = validated.code;
      couponDiscount = validated.discount;
    }

    const manualDiscount = dto.discountAmount ?? 0;
    const discount = round2(manualDiscount + couponDiscount);
    const taxableAmount = round2(Math.max(0, subtotal - discount));
    // Proportionally scale tax if discount applied
    const scale = subtotal > 0 ? taxableAmount / subtotal : 1;

    const staffIds = [
      ...new Set(dto.lines.map((l) => l.staffId).filter(Boolean)),
    ] as string[];
    const staffRows = staffIds.length
      ? await this.prisma.salonStaff.findMany({
          where: { tenantId, id: { in: staffIds } },
          select: { id: true, commissionPct: true },
        })
      : [];
    const commissionMap = new Map(
      staffRows.map((s) => [
        s.id,
        s.commissionPct != null ? Number(s.commissionPct) : 0,
      ]),
    );

    const scaled = computed.map((l) => {
      const lineTaxable = round2(l.taxable * scale);
      const lineCgst = round2(l.cgst * scale);
      const lineSgst = round2(l.sgst * scale);
      const lineIgst = round2(l.igst * scale);
      const pct = l.staffId ? (commissionMap.get(l.staffId) ?? 0) : 0;
      const commissionAmount = pct > 0 ? round2((lineTaxable * pct) / 100) : 0;
      return {
        ...l,
        taxable: lineTaxable,
        cgst: lineCgst,
        sgst: lineSgst,
        igst: lineIgst,
        lineTotal: round2(lineTaxable + lineCgst + lineSgst + lineIgst),
        commissionPct: pct > 0 ? pct : undefined,
        commissionAmount,
      };
    });

    const cgstAmount = round2(scaled.reduce((s, l) => s + l.cgst, 0));
    const sgstAmount = round2(scaled.reduce((s, l) => s + l.sgst, 0));
    const igstAmount = round2(scaled.reduce((s, l) => s + l.igst, 0));
    const tipAmount = round2(dto.tipAmount ?? 0);
    if (dto.staffTips?.length && tipAmount > 0) {
      const tipSum = round2(dto.staffTips.reduce((s, t) => s + t.amount, 0));
      if (tipSum !== tipAmount) {
        throw new BadRequestException('Tip split must equal total tip amount');
      }
    }
    const total = round2(
      taxableAmount + cgstAmount + sgstAmount + igstAmount + tipAmount,
    );

    if (dto.membershipId) {
      const membership = await this.prisma.salonMembership.findFirst({
        where: {
          id: dto.membershipId,
          tenantId,
          clientId: dto.clientId,
          status: 'ACTIVE',
        },
      });
      if (!membership) throw new BadRequestException('Active membership not found for client');
      const prepaid = Number(membership.prepaidBalance);
      if (dto.paymentMethod === SalonPaymentMethod.MEMBERSHIP && prepaid < total) {
        throw new BadRequestException(
          `Membership balance ₹${prepaid} is less than bill ₹${total}`,
        );
      }
    }

    if (dto.visitId) {
      const visit = await this.prisma.salonVisit.findFirst({
        where: {
          id: dto.visitId,
          tenantId,
          clientId: dto.clientId,
          status: { in: [SalonVisitStatus.OPEN, SalonVisitStatus.IN_SERVICE, SalonVisitStatus.CLOSED] },
        },
      });
      if (!visit) throw new BadRequestException('Visit not found or already billed');
    }

    const invoiceNo = await this.nextInvoiceNo(tenantId);
    const markPaid = dto.markPaid !== false;

    const invoice = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.salonInvoice.create({
        data: {
          tenantId,
          invoiceNo,
          clientId: dto.clientId,
          appointmentId: dto.appointmentId,
          visitId: dto.visitId,
          membershipId: dto.membershipId,
          couponId,
          couponCode,
          status: markPaid ? SalonInvoiceStatus.PAID : SalonInvoiceStatus.DRAFT,
          subtotal,
          discountAmount: discount,
          taxableAmount,
          cgstAmount,
          sgstAmount,
          igstAmount,
          total,
          tipAmount,
          staffTips: dto.staffTips?.length
            ? (dto.staffTips as unknown as Prisma.InputJsonValue)
            : undefined,
          paymentMethod: (dto.paymentMethod as SalonPaymentMethod) ?? SalonPaymentMethod.UPI,
          placeOfSupply: dto.placeOfSupply,
          notes: dto.notes,
          paidAt: markPaid ? new Date() : null,
          lines: { create: scaled },
        },
        include: {
          client: { select: { id: true, name: true, mobile: true } },
          lines: true,
        },
      });

      if (couponId) {
        await tx.salonCoupon.update({
          where: { id: couponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      if (dto.membershipId && markPaid && dto.paymentMethod === SalonPaymentMethod.MEMBERSHIP) {
        await tx.salonMembership.update({
          where: { id: dto.membershipId },
          data: { prepaidBalance: { decrement: total } },
        });
      }

      if (dto.visitId && markPaid) {
        const visit = await tx.salonVisit.findFirst({
          where: { id: dto.visitId, tenantId },
        });
        if (visit) {
          await tx.salonVisit.update({
            where: { id: dto.visitId },
            data: {
              status: SalonVisitStatus.BILLED,
              closedAt: new Date(),
            },
          });
          await tx.salonRoom.update({
            where: { id: visit.roomId },
            data: { status: SalonRoomStatus.CLEANING },
          });
        }
      }

      return inv;
    });

    if (markPaid) {
      await this.prisma.salonClient.update({
        where: { id: dto.clientId },
        data: {
          totalSpend: { increment: total },
          lastVisitAt: new Date(),
        },
      });
      if (dto.appointmentId) {
        await this.prisma.salonAppointment.updateMany({
          where: { id: dto.appointmentId, tenantId },
          data: { status: 'COMPLETED' },
        });
      }
    }

    return {
      invoice: {
        ...this.mapInvoice(invoice),
        lines: invoice.lines.map((l) => ({
          ...l,
          unitPrice: Number(l.unitPrice),
          gstPercent: Number(l.gstPercent),
          taxable: Number(l.taxable),
          cgst: Number(l.cgst),
          sgst: Number(l.sgst),
          igst: Number(l.igst),
          lineTotal: Number(l.lineTotal),
        })),
      },
    };
  }

  async sellPackage(tenantId: string, dto: SellSalonPackageDto) {
    await this.requireClient(tenantId, dto.clientId);
    const pkg = await this.prisma.salonPackage.findFirst({
      where: { id: dto.packageId, tenantId, deletedAt: null, isActive: true },
      include: { gstRate: true, sac: true },
    });
    if (!pkg) throw new NotFoundException('Package not found');

    const items = (pkg.items as Array<{ serviceId: string; qty?: number }>) ?? [];
    const sessionCount = items.reduce((s, i) => s + (i.qty ?? 1), 0);
    const price = Number(pkg.price);
    const gstPercent = Number(pkg.gstRate.percentage);
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + pkg.validityDays);

    const membership = await this.prisma.salonMembership.create({
      data: {
        tenantId,
        clientId: dto.clientId,
        packageId: pkg.id,
        name: pkg.name,
        startDate: new Date(),
        endDate,
        balanceSessions: sessionCount,
        prepaidBalance: price,
        status: 'ACTIVE',
        notes: `Sold ${new Date().toLocaleDateString('en-IN')}`,
      },
    });

    const gross = round2(price);
    const tax = round2((gross * gstPercent) / 100);
    const half = round2(tax / 2);
    const invoiceNo = await this.nextInvoiceNo(tenantId);

    const invoice = await this.prisma.salonInvoice.create({
      data: {
        tenantId,
        invoiceNo,
        clientId: dto.clientId,
        status: SalonInvoiceStatus.PAID,
        subtotal: gross,
        discountAmount: 0,
        taxableAmount: gross,
        cgstAmount: half,
        sgstAmount: round2(tax - half),
        igstAmount: 0,
        total: round2(gross + tax),
        paymentMethod:
          (dto.paymentMethod as SalonPaymentMethod) ?? SalonPaymentMethod.UPI,
        paidAt: new Date(),
        notes: `Package: ${pkg.name}`,
        lines: {
          create: [
            {
              description: pkg.name,
              sacCode: pkg.sac?.code,
              quantity: 1,
              unitPrice: price,
              gstPercent,
              taxable: gross,
              cgst: half,
              sgst: round2(tax - half),
              igst: 0,
              lineTotal: round2(gross + tax),
            },
          ],
        },
      },
      include: { client: { select: { id: true, name: true, mobile: true } } },
    });

    await this.prisma.salonClient.update({
      where: { id: dto.clientId },
      data: { totalSpend: { increment: Number(invoice.total) } },
    });

    return {
      membership: {
        ...membership,
        prepaidBalance: Number(membership.prepaidBalance),
      },
      invoice: this.mapInvoice(invoice),
    };
  }

  async staffDailyStats(tenantId: string, dateStr?: string) {
    const { start, end, label } = istDayRange(dateStr);

    const staff = await this.prisma.salonStaff.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      orderBy: { name: 'asc' },
    });

    const lines = await this.prisma.salonInvoiceLine.findMany({
      where: {
        staffId: { not: null },
        invoice: {
          tenantId,
          status: SalonInvoiceStatus.PAID,
          paidAt: { gte: start, lte: end },
        },
      },
      include: {
        invoice: { select: { staffTips: true, tipAmount: true } },
      },
    });

    const visitDone = await this.prisma.salonVisitService.groupBy({
      by: ['staffId'],
      where: {
        staffId: { not: null },
        status: 'DONE',
        endedAt: { gte: start, lte: end },
        visit: { tenantId },
      },
      _count: { id: true },
    });
    const visitCountMap = new Map(
      visitDone
        .filter((v) => v.staffId)
        .map((v) => [v.staffId!, v._count.id]),
    );

    const byStaff = new Map<
      string,
      { services: number; revenue: number; commission: number; tips: number }
    >();

    for (const s of staff) {
      byStaff.set(s.id, { services: 0, revenue: 0, commission: 0, tips: 0 });
    }

    for (const line of lines) {
      if (!line.staffId) continue;
      const row = byStaff.get(line.staffId) ?? {
        services: 0,
        revenue: 0,
        commission: 0,
        tips: 0,
      };
      row.services += line.quantity;
      row.revenue = round2(row.revenue + Number(line.taxable));
      row.commission = round2(
        row.commission + Number(line.commissionAmount ?? 0),
      );
      byStaff.set(line.staffId, row);
    }

    const invoices = await this.prisma.salonInvoice.findMany({
      where: {
        tenantId,
        status: SalonInvoiceStatus.PAID,
        paidAt: { gte: start, lte: end },
        staffTips: { not: Prisma.DbNull },
      },
      select: { staffTips: true },
    });
    for (const inv of invoices) {
      const tips = inv.staffTips as Array<{ staffId: string; amount: number }> | null;
      if (!tips) continue;
      for (const t of tips) {
        const row = byStaff.get(t.staffId);
        if (row) row.tips = round2(row.tips + Number(t.amount));
      }
    }

    return {
      date: label,
      staff: staff.map((s) => {
        const stats = byStaff.get(s.id) ?? {
          services: 0,
          revenue: 0,
          commission: 0,
          tips: 0,
        };
        const commissionPct =
          s.commissionPct != null ? Number(s.commissionPct) : 0;
        const baseSalary = s.baseSalary != null ? Number(s.baseSalary) : null;
        const dailySalary =
          baseSalary != null ? round2(baseSalary / 30) : null;
        const visitDoneCount = visitCountMap.get(s.id) ?? 0;
        return {
          id: s.id,
          name: s.name,
          role: s.role,
          color: s.color,
          commissionPct,
          baseSalary,
          dailySalary,
          today: { ...stats, visitServices: visitDoneCount },
          earningsToday: round2(
            stats.commission + stats.tips + (dailySalary ?? 0),
          ),
        };
      }),
    };
  }

  // ── HRM: payroll & attendance ─────────────────────────────

  private async aggregateStaffPayroll(
    tenantId: string,
    start: Date,
    end: Date,
    periodDays: number,
  ) {
    const staff = await this.prisma.salonStaff.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      orderBy: { name: 'asc' },
    });

    const lines = await this.prisma.salonInvoiceLine.findMany({
      where: {
        staffId: { not: null },
        invoice: {
          tenantId,
          status: SalonInvoiceStatus.PAID,
          paidAt: { gte: start, lte: end },
        },
      },
    });

    const invoices = await this.prisma.salonInvoice.findMany({
      where: {
        tenantId,
        status: SalonInvoiceStatus.PAID,
        paidAt: { gte: start, lte: end },
        staffTips: { not: Prisma.DbNull },
      },
      select: { staffTips: true },
    });

    const attendance = await this.prisma.salonStaffAttendance.findMany({
      where: {
        tenantId,
        date: { gte: start, lte: end },
        status: { in: ['PRESENT', 'HALF_DAY'] },
      },
    });

    const byStaff = new Map<
      string,
      {
        services: number;
        revenue: number;
        commission: number;
        tips: number;
        daysPresent: number;
      }
    >();

    for (const s of staff) {
      byStaff.set(s.id, {
        services: 0,
        revenue: 0,
        commission: 0,
        tips: 0,
        daysPresent: 0,
      });
    }

    for (const line of lines) {
      if (!line.staffId) continue;
      const row = byStaff.get(line.staffId)!;
      row.services += line.quantity;
      row.revenue = round2(row.revenue + Number(line.taxable));
      row.commission = round2(row.commission + Number(line.commissionAmount ?? 0));
    }

    for (const inv of invoices) {
      const tips = inv.staffTips as Array<{ staffId: string; amount: number }> | null;
      if (!tips) continue;
      for (const t of tips) {
        const row = byStaff.get(t.staffId);
        if (row) row.tips = round2(row.tips + Number(t.amount));
      }
    }

    for (const a of attendance) {
      const row = byStaff.get(a.staffId);
      if (row) row.daysPresent += 1;
    }

    return staff.map((s) => {
      const stats = byStaff.get(s.id)!;
      const baseMonthly = s.baseSalary != null ? Number(s.baseSalary) : 0;
      const daysPresent = stats.daysPresent || periodDays;
      const baseSalary = round2((baseMonthly / 30) * daysPresent);
      const netPay = round2(
        baseSalary + stats.commission + stats.tips - 0,
      );
      return {
        staffId: s.id,
        name: s.name,
        role: s.role,
        color: s.color,
        commissionPct: s.commissionPct != null ? Number(s.commissionPct) : 0,
        servicesCount: stats.services,
        revenue: stats.revenue,
        commission: stats.commission,
        tips: stats.tips,
        baseSalary,
        deductions: 0,
        netPay,
        daysPresent,
      };
    });
  }

  async payrollPreview(tenantId: string, from: string, to: string) {
    const { start, end, days } = istPeriodRange(from, to);
    const lines = await this.aggregateStaffPayroll(tenantId, start, end, days);
    const totalNet = round2(lines.reduce((s, l) => s + l.netPay, 0));
    return { from, to, periodDays: days, totalNet, lines };
  }

  async createPayrollRun(tenantId: string, dto: SalonPayrollPeriodDto) {
    const preview = await this.payrollPreview(tenantId, dto.from, dto.to);
    const run = await this.prisma.salonPayrollRun.create({
      data: {
        tenantId,
        periodFrom: new Date(dto.from),
        periodTo: new Date(dto.to),
        status: 'DRAFT',
        totalNet: preview.totalNet,
        notes: dto.notes,
        lines: {
          create: preview.lines.map((l) => ({
            staffId: l.staffId,
            servicesCount: l.servicesCount,
            revenue: l.revenue,
            commission: l.commission,
            tips: l.tips,
            baseSalary: l.baseSalary,
            deductions: l.deductions,
            netPay: l.netPay,
            daysPresent: Math.round(l.daysPresent),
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
          revenue: Number(l.revenue),
          commission: Number(l.commission),
          tips: Number(l.tips),
          baseSalary: Number(l.baseSalary),
          deductions: Number(l.deductions),
          netPay: Number(l.netPay),
        })),
      },
    };
  }

  async listPayrollRuns(tenantId: string) {
    const runs = await this.prisma.salonPayrollRun.findMany({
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

  async updatePayrollStatus(
    tenantId: string,
    id: string,
    status: 'APPROVED' | 'PAID',
  ) {
    const run = await this.prisma.salonPayrollRun.findFirst({
      where: { id, tenantId },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    const updated = await this.prisma.salonPayrollRun.update({
      where: { id },
      data: {
        status,
        approvedAt: status === 'APPROVED' ? new Date() : run.approvedAt,
        paidAt: status === 'PAID' ? new Date() : run.paidAt,
      },
    });
    return { run: { ...updated, totalNet: Number(updated.totalNet) } };
  }

  async markAttendance(tenantId: string, dto: SalonAttendanceDto) {
    await this.requireStaff(tenantId, dto.staffId);
    const date = new Date(dto.date);
    const row = await this.prisma.salonStaffAttendance.upsert({
      where: {
        tenantId_staffId_date: {
          tenantId,
          staffId: dto.staffId,
          date,
        },
      },
      create: {
        tenantId,
        staffId: dto.staffId,
        date,
        status: dto.status,
        notes: dto.notes,
        checkIn: dto.status === 'PRESENT' ? new Date() : undefined,
      },
      update: {
        status: dto.status,
        notes: dto.notes,
        checkOut: dto.status === 'ABSENT' ? null : new Date(),
      },
    });
    return { attendance: row };
  }

  async listAttendance(tenantId: string, from: string, to: string) {
    const { start, end } = istPeriodRange(from, to);
    const rows = await this.prisma.salonStaffAttendance.findMany({
      where: { tenantId, date: { gte: start, lte: end } },
      include: { staff: { select: { id: true, name: true, role: true } } },
      orderBy: [{ date: 'desc' }, { staff: { name: 'asc' } }],
    });
    return { attendance: rows };
  }

  // ── Accounting: GST reports ───────────────────────────────

  async gstSummary(tenantId: string, from?: string, to?: string) {
    const now = new Date();
    const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1);
    const f = from ?? defaultFrom.toISOString().slice(0, 10);
    const t =
      to ??
      now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const { start, end } = istPeriodRange(f, t);

    const { settings } = await this.getSettings(tenantId);

    const invoices = await this.prisma.salonInvoice.findMany({
      where: {
        tenantId,
        status: SalonInvoiceStatus.PAID,
        paidAt: { gte: start, lte: end },
      },
      include: {
        lines: true,
        client: { select: { name: true, mobile: true } },
      },
      orderBy: { paidAt: 'desc' },
    });

    const summary = invoices.reduce(
      (acc, inv) => {
        acc.invoiceCount += 1;
        acc.taxable += Number(inv.taxableAmount);
        acc.cgst += Number(inv.cgstAmount);
        acc.sgst += Number(inv.sgstAmount);
        acc.igst += Number(inv.igstAmount);
        acc.discount += Number(inv.discountAmount);
        acc.tips += Number(inv.tipAmount ?? 0);
        acc.total += Number(inv.total);
        return acc;
      },
      {
        invoiceCount: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        discount: 0,
        tips: 0,
        total: 0,
      },
    );

    const sacMap = new Map<
      string,
      { sacCode: string; taxable: number; tax: number; count: number }
    >();
    for (const inv of invoices) {
      for (const line of inv.lines) {
        const code = line.sacCode ?? '9997';
        const hit = sacMap.get(code) ?? {
          sacCode: code,
          taxable: 0,
          tax: 0,
          count: 0,
        };
        hit.taxable = round2(hit.taxable + Number(line.taxable));
        hit.tax = round2(
          hit.tax + Number(line.cgst) + Number(line.sgst) + Number(line.igst),
        );
        hit.count += line.quantity;
        sacMap.set(code, hit);
      }
    }

    const paymentBreakdown: Record<string, number> = {};
    for (const inv of invoices) {
      const m = inv.paymentMethod ?? 'UPI';
      paymentBreakdown[m] = round2(
        (paymentBreakdown[m] ?? 0) + Number(inv.total),
      );
    }

    return {
      period: { from: f, to: t },
      salon: {
        gstin: settings.gstin,
        name: settings.salonName,
        state: settings.state,
      },
      summary: {
        ...summary,
        outputTax: round2(summary.cgst + summary.sgst + summary.igst),
      },
      sacBreakdown: Array.from(sacMap.values()).sort(
        (a, b) => b.taxable - a.taxable,
      ),
      paymentBreakdown,
      invoices: invoices.map((inv) => ({
        id: inv.id,
        invoiceNo: inv.invoiceNo,
        date: inv.paidAt?.toISOString() ?? inv.createdAt.toISOString(),
        client: inv.client.name,
        taxable: Number(inv.taxableAmount),
        cgst: Number(inv.cgstAmount),
        sgst: Number(inv.sgstAmount),
        igst: Number(inv.igstAmount),
        total: Number(inv.total),
        paymentMethod: inv.paymentMethod,
      })),
    };
  }

  async getInvoice(tenantId: string, id: string) {
    const invoice = await this.prisma.salonInvoice.findFirst({
      where: { id, tenantId },
      include: {
        client: { select: { id: true, name: true, mobile: true, email: true } },
        lines: { orderBy: { description: 'asc' } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    const { settings } = await this.getSettings(tenantId);
    return {
      invoice: {
        ...this.mapInvoice(invoice),
        placeOfSupply: invoice.placeOfSupply,
        notes: invoice.notes,
        lines: invoice.lines.map((l) => ({
          ...l,
          unitPrice: Number(l.unitPrice),
          gstPercent: Number(l.gstPercent),
          taxable: Number(l.taxable),
          cgst: Number(l.cgst),
          sgst: Number(l.sgst),
          igst: Number(l.igst),
          lineTotal: Number(l.lineTotal),
        })),
      },
      salon: {
        salonName: settings.salonName,
        address: settings.address,
        city: settings.city,
        state: settings.state,
        gstin: settings.gstin,
        phone: settings.phone,
        whatsappNumber: settings.whatsappNumber,
        defaultBillFormat: settings.defaultBillFormat ?? 'A4',
      },
    };
  }

  async sendInvoiceWhatsApp(
    tenantId: string,
    invoiceId: string,
    opts?: { mobile?: string },
  ) {
    const rawSettings = await this.prisma.salonSettings.findUnique({
      where: { tenantId },
    });
    if (!rawSettings) throw new NotFoundException('Salon settings not found');

    const invoice = await this.prisma.salonInvoice.findFirst({
      where: { id: invoiceId, tenantId },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        lines: true,
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const clientMobile = opts?.mobile ?? invoice.client.mobile;
    const lines = invoice.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      lineTotal: Number(l.lineTotal),
      gstPercent: Number(l.gstPercent),
    }));

    const message = renderInvoiceTemplate(
      rawSettings.whatsappInvoiceTemplate ?? DEFAULT_WHATSAPP_INVOICE_TEMPLATE,
      {
        salonName: rawSettings.salonName,
        clientName: invoice.client.name,
        invoiceNo: invoice.invoiceNo,
        date: invoice.createdAt.toLocaleDateString('en-IN'),
        total: Math.round(Number(invoice.total)).toLocaleString('en-IN'),
        cgst: Math.round(Number(invoice.cgstAmount)).toLocaleString('en-IN'),
        sgst: Math.round(Number(invoice.sgstAmount)).toLocaleString('en-IN'),
        igst: Math.round(Number(invoice.igstAmount)).toLocaleString('en-IN'),
        paymentMethod: invoice.paymentMethod ?? 'UPI',
        lines: formatInvoiceLinesForMessage(lines),
      },
    );

    const creds = await this.whatsapp.resolveSalonCreds(tenantId);
    if (!creds) {
      return this.whatsapp.waMeLink(clientMobile, message);
    }

    return this.whatsapp.sendTemplateMessage({
      creds,
      to: clientMobile,
      key: 'salon_invoice',
      params: [
        invoice.client.name,
        rawSettings.salonName,
        invoice.invoiceNo,
        invoice.createdAt.toLocaleDateString('en-IN'),
        String(Math.round(Number(invoice.total))),
        invoice.paymentMethod ?? 'UPI',
      ],
      fallbackText: message,
    });
  }

  // ── Rooms & visits (spa flow) ───────────────────────────

  async listRooms(tenantId: string) {
    await this.ensureDefaultRooms(tenantId);
    const rooms = await this.prisma.salonRoom.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        visits: {
          where: { status: { in: [SalonVisitStatus.OPEN, SalonVisitStatus.IN_SERVICE] } },
          take: 1,
          orderBy: { openedAt: 'desc' },
          include: {
            client: { select: { id: true, name: true, mobile: true } },
            services: {
              include: {
                service: { select: { id: true, name: true, durationMins: true, price: true } },
                staff: { select: { id: true, name: true } },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
    return {
      rooms: rooms.map((r) => ({
        id: r.id,
        name: r.name,
        code: r.code,
        status: r.status,
        sortOrder: r.sortOrder,
        activeVisit: r.visits[0]
          ? this.mapVisit({
              ...r.visits[0],
              room: { id: r.id, name: r.name, code: r.code, status: r.status },
            })
          : null,
      })),
    };
  }

  async createRoom(tenantId: string, dto: SalonRoomDto) {
    const room = await this.prisma.salonRoom.create({
      data: {
        tenantId,
        name: dto.name,
        code: dto.code.toUpperCase(),
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return { room };
  }

  async updateRoom(tenantId: string, id: string, dto: UpdateSalonRoomDto) {
    const room = await this.prisma.salonRoom.findFirst({ where: { id, tenantId } });
    if (!room) throw new NotFoundException('Room not found');
    const updated = await this.prisma.salonRoom.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.code ? { code: dto.code.toUpperCase() } : {}),
      },
    });
    return { room: updated };
  }

  async listActiveVisits(tenantId: string) {
    const visits = await this.prisma.salonVisit.findMany({
      where: {
        tenantId,
        status: { in: [SalonVisitStatus.OPEN, SalonVisitStatus.IN_SERVICE, SalonVisitStatus.CLOSED] },
      },
      orderBy: { openedAt: 'desc' },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        room: { select: { id: true, name: true, code: true, status: true } },
        services: {
          include: {
            service: { select: { id: true, name: true, durationMins: true, price: true } },
            staff: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return { visits: visits.map((v) => this.mapVisit(v)) };
  }

  async startVisit(tenantId: string, dto: StartSalonVisitDto) {
    await this.requireClient(tenantId, dto.clientId);
    const room = await this.prisma.salonRoom.findFirst({
      where: { id: dto.roomId, tenantId, isActive: true },
    });
    if (!room) throw new NotFoundException('Room not found');
    if (room.status !== SalonRoomStatus.AVAILABLE) {
      throw new BadRequestException(`Room ${room.name} is ${room.status.toLowerCase()}`);
    }
    const openOnRoom = await this.prisma.salonVisit.findFirst({
      where: {
        roomId: dto.roomId,
        status: { in: [SalonVisitStatus.OPEN, SalonVisitStatus.IN_SERVICE] },
      },
    });
    if (openOnRoom) throw new BadRequestException('Room already has an active visit');

    const visit = await this.prisma.$transaction(async (tx) => {
      const v = await tx.salonVisit.create({
        data: {
          tenantId,
          clientId: dto.clientId,
          roomId: dto.roomId,
          notes: dto.notes,
          status: SalonVisitStatus.OPEN,
        },
        include: {
          client: { select: { id: true, name: true, mobile: true } },
          room: { select: { id: true, name: true, code: true, status: true } },
          services: {
            include: {
              service: { select: { id: true, name: true, durationMins: true, price: true } },
              staff: { select: { id: true, name: true } },
            },
          },
        },
      });
      await tx.salonRoom.update({
        where: { id: dto.roomId },
        data: { status: SalonRoomStatus.OCCUPIED },
      });
      return v;
    });
    return { visit: this.mapVisit(visit) };
  }

  async addVisitService(tenantId: string, visitId: string, dto: AddSalonVisitServiceDto) {
    await this.requireOpenVisit(tenantId, visitId);
    await this.requireService(tenantId, dto.serviceId);
    if (dto.staffId) await this.requireStaff(tenantId, dto.staffId);

    const line = await this.prisma.salonVisitService.create({
      data: {
        visitId,
        serviceId: dto.serviceId,
        staffId: dto.staffId,
        status: SalonVisitServiceStatus.PENDING,
      },
      include: {
        service: { select: { id: true, name: true, durationMins: true, price: true } },
        staff: { select: { id: true, name: true } },
      },
    });
    return { service: this.mapVisitServiceLine(line) };
  }

  async bulkAddVisitServices(
    tenantId: string,
    visitId: string,
    dto: BulkAddSalonVisitServicesDto,
  ) {
    await this.requireOpenVisit(tenantId, visitId);
    for (const s of dto.services) {
      await this.requireService(tenantId, s.serviceId);
      if (s.staffId) await this.requireStaff(tenantId, s.staffId);
    }

    const lines = await this.prisma.$transaction(
      dto.services.map((s) =>
        this.prisma.salonVisitService.create({
          data: {
            visitId,
            serviceId: s.serviceId,
            staffId: s.staffId,
            status: SalonVisitServiceStatus.PENDING,
          },
          include: {
            service: { select: { id: true, name: true, durationMins: true, price: true } },
            staff: { select: { id: true, name: true } },
          },
        }),
      ),
    );
    return { services: lines.map((l) => this.mapVisitServiceLine(l)) };
  }

  async startVisitService(tenantId: string, visitId: string, lineId: string) {
    await this.requireOpenVisit(tenantId, visitId);
    const line = await this.prisma.salonVisitService.findFirst({
      where: { id: lineId, visitId },
    });
    if (!line) throw new NotFoundException('Visit service not found');
    if (line.status === SalonVisitServiceStatus.DONE) {
      throw new BadRequestException('Service already completed');
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.salonVisitService.update({
        where: { id: lineId },
        data: { status: SalonVisitServiceStatus.IN_PROGRESS, startedAt: now },
      }),
      this.prisma.salonVisit.update({
        where: { id: visitId },
        data: { status: SalonVisitStatus.IN_SERVICE },
      }),
    ]);
    return { ok: true, startedAt: now.toISOString() };
  }

  async endVisitService(tenantId: string, visitId: string, lineId: string) {
    await this.requireOpenVisit(tenantId, visitId);
    const line = await this.prisma.salonVisitService.findFirst({
      where: { id: lineId, visitId },
      include: { service: { select: { durationMins: true } } },
    });
    if (!line) throw new NotFoundException('Visit service not found');

    const now = new Date();
    const started = line.startedAt ?? now;
    const durationMins = Math.max(
      1,
      Math.round((now.getTime() - started.getTime()) / 60000),
    );

    await this.prisma.salonVisitService.update({
      where: { id: lineId },
      data: {
        status: SalonVisitServiceStatus.DONE,
        endedAt: now,
        startedAt: line.startedAt ?? started,
        durationMins,
      },
    });
    return { ok: true, endedAt: now.toISOString(), durationMins };
  }

  async closeVisit(tenantId: string, visitId: string) {
    const visit = await this.requireOpenVisit(tenantId, visitId);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.salonVisit.update({
        where: { id: visitId },
        data: { status: SalonVisitStatus.CLOSED, closedAt: now },
      }),
      this.prisma.salonRoom.update({
        where: { id: visit.roomId },
        data: { status: SalonRoomStatus.CLEANING },
      }),
    ]);
    return { ok: true, closedAt: now.toISOString() };
  }

  async markRoomAvailable(tenantId: string, roomId: string) {
    const room = await this.prisma.salonRoom.findFirst({ where: { id: roomId, tenantId } });
    if (!room) throw new NotFoundException('Room not found');
    const active = await this.prisma.salonVisit.findFirst({
      where: {
        roomId,
        status: { in: [SalonVisitStatus.OPEN, SalonVisitStatus.IN_SERVICE] },
      },
    });
    if (active) throw new BadRequestException('Cannot mark available — visit still open');
    const updated = await this.prisma.salonRoom.update({
      where: { id: roomId },
      data: { status: SalonRoomStatus.AVAILABLE },
    });
    return { room: updated };
  }

  async getVisit(tenantId: string, visitId: string) {
    const visit = await this.prisma.salonVisit.findFirst({
      where: { id: visitId, tenantId },
      include: {
        client: { select: { id: true, name: true, mobile: true } },
        room: { select: { id: true, name: true, code: true, status: true } },
        services: {
          include: {
            service: { select: { id: true, name: true, durationMins: true, price: true } },
            staff: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!visit) throw new NotFoundException('Visit not found');
    return { visit: this.mapVisit(visit) };
  }

  // ── Coupons ─────────────────────────────────────────────

  async listCoupons(tenantId: string) {
    const coupons = await this.prisma.salonCoupon.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return {
      coupons: coupons.map((c) => ({
        ...c,
        value: Number(c.value),
        minBill: Number(c.minBill),
        maxDiscount: c.maxDiscount != null ? Number(c.maxDiscount) : null,
      })),
    };
  }

  async createCoupon(tenantId: string, dto: SalonCouponDto) {
    const coupon = await this.prisma.salonCoupon.create({
      data: {
        tenantId,
        code: dto.code.toUpperCase().trim(),
        name: dto.name,
        type: dto.type,
        value: dto.value,
        minBill: dto.minBill ?? 0,
        maxDiscount: dto.maxDiscount,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
        usageLimit: dto.usageLimit,
        isActive: dto.isActive ?? true,
      },
    });
    return {
      coupon: {
        ...coupon,
        value: Number(coupon.value),
        minBill: Number(coupon.minBill),
        maxDiscount: coupon.maxDiscount != null ? Number(coupon.maxDiscount) : null,
      },
    };
  }

  async updateCoupon(tenantId: string, id: string, dto: UpdateSalonCouponDto) {
    const row = await this.prisma.salonCoupon.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Coupon not found');
    const coupon = await this.prisma.salonCoupon.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.code ? { code: dto.code.toUpperCase().trim() } : {}),
        ...(dto.validFrom ? { validFrom: new Date(dto.validFrom) } : {}),
        ...(dto.validTo ? { validTo: new Date(dto.validTo) } : {}),
      },
    });
    return {
      coupon: {
        ...coupon,
        value: Number(coupon.value),
        minBill: Number(coupon.minBill),
        maxDiscount: coupon.maxDiscount != null ? Number(coupon.maxDiscount) : null,
      },
    };
  }

  async validateCoupon(tenantId: string, code: string, subtotal: number) {
    const result = await this.computeCouponDiscount(tenantId, code, subtotal);
    return {
      valid: true,
      code: result.code,
      discount: result.discount,
      couponId: result.couponId,
    };
  }

  async listClientMemberships(tenantId: string, clientId: string) {
    await this.requireClient(tenantId, clientId);
    const memberships = await this.prisma.salonMembership.findMany({
      where: { tenantId, clientId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: { package: { select: { id: true, name: true } } },
    });
    return {
      memberships: memberships.map((m) => ({
        ...m,
        prepaidBalance: Number(m.prepaidBalance),
      })),
    };
  }

  private async computeCouponDiscount(tenantId: string, code: string, subtotal: number) {
    const coupon = await this.prisma.salonCoupon.findFirst({
      where: { tenantId, code: code.toUpperCase(), isActive: true },
    });
    if (!coupon) throw new BadRequestException('Invalid coupon code');
    const now = new Date();
    if (coupon.validFrom && coupon.validFrom > now) {
      throw new BadRequestException('Coupon not yet valid');
    }
    if (coupon.validTo && coupon.validTo < now) {
      throw new BadRequestException('Coupon expired');
    }
    if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    const minBill = Number(coupon.minBill);
    if (subtotal < minBill) {
      throw new BadRequestException(`Minimum bill ₹${minBill} required for this coupon`);
    }
    let discount =
      coupon.type === 'PERCENT'
        ? round2((subtotal * Number(coupon.value)) / 100)
        : round2(Number(coupon.value));
    if (coupon.maxDiscount != null) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }
    discount = Math.min(discount, subtotal);
    return { couponId: coupon.id, code: coupon.code, discount };
  }

  private async ensureDefaultRooms(tenantId: string) {
    const count = await this.prisma.salonRoom.count({ where: { tenantId } });
    if (count > 0) return;
    const defaults = [
      { name: 'Room 1', code: 'R1', sortOrder: 1 },
      { name: 'Room 2', code: 'R2', sortOrder: 2 },
      { name: 'Room 3', code: 'R3', sortOrder: 3 },
      { name: 'Room 4', code: 'R4', sortOrder: 4 },
    ];
    await this.prisma.salonRoom.createMany({
      data: defaults.map((d) => ({ tenantId, ...d })),
    });
  }

  private async requireOpenVisit(tenantId: string, visitId: string) {
    const visit = await this.prisma.salonVisit.findFirst({
      where: {
        id: visitId,
        tenantId,
        status: { in: [SalonVisitStatus.OPEN, SalonVisitStatus.IN_SERVICE] },
      },
    });
    if (!visit) throw new NotFoundException('Active visit not found');
    return visit;
  }

  private mapVisitServiceLine(line: {
    id: string;
    status: string;
    startedAt: Date | null;
    endedAt: Date | null;
    durationMins: number | null;
    service: { id: string; name: string; durationMins: number; price: Prisma.Decimal | number };
    staff: { id: string; name: string } | null;
  }) {
    return {
      id: line.id,
      status: line.status,
      startedAt: line.startedAt?.toISOString() ?? null,
      endedAt: line.endedAt?.toISOString() ?? null,
      durationMins: line.durationMins,
      service: { ...line.service, price: Number(line.service.price) },
      staff: line.staff,
    };
  }

  private mapVisit(v: {
    id: string;
    status: string;
    openedAt: Date;
    closedAt: Date | null;
    notes: string | null;
    client: { id: string; name: string; mobile: string };
    room: { id: string; name: string; code: string; status: string };
    services: Array<{
      id: string;
      status: string;
      startedAt: Date | null;
      endedAt: Date | null;
      durationMins: number | null;
      service: { id: string; name: string; durationMins: number; price: Prisma.Decimal | number };
      staff: { id: string; name: string } | null;
    }>;
  }) {
    return {
      id: v.id,
      status: v.status,
      openedAt: v.openedAt.toISOString(),
      closedAt: v.closedAt?.toISOString() ?? null,
      notes: v.notes,
      client: v.client,
      room: v.room,
      services: v.services.map((s) => this.mapVisitServiceLine(s)),
    };
  }

  // ── Helpers ────────────────────────────────────────────

  private mapAppointment = (a: {
    id: string;
    startAt: Date;
    endAt: Date;
    status: string;
    source: string;
    notes: string | null;
    price: Prisma.Decimal | number | null;
    client: { id: string; name: string; mobile: string };
    service: { id: string; name: string; durationMins: number; price: Prisma.Decimal | number };
    staff: { id: string; name: string; color: string | null } | null;
  }) => ({
    id: a.id,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt.toISOString(),
    status: a.status,
    source: a.source,
    notes: a.notes,
    price: a.price != null ? Number(a.price) : Number(a.service.price),
    client: a.client,
    service: {
      ...a.service,
      price: Number(a.service.price),
    },
    staff: a.staff,
  });

  private mapInvoice = (inv: {
    id: string;
    invoiceNo: string;
    status: string;
    subtotal: Prisma.Decimal | number;
    discountAmount: Prisma.Decimal | number;
    taxableAmount: Prisma.Decimal | number;
    cgstAmount: Prisma.Decimal | number;
    sgstAmount: Prisma.Decimal | number;
    igstAmount: Prisma.Decimal | number;
    total: Prisma.Decimal | number;
    paymentMethod: string | null;
    paidAt: Date | null;
    createdAt: Date;
    client?: { id: string; name: string; mobile: string };
  }) => ({
    id: inv.id,
    invoiceNo: inv.invoiceNo,
    status: inv.status,
    subtotal: Number(inv.subtotal),
    discountAmount: Number(inv.discountAmount),
    taxableAmount: Number(inv.taxableAmount),
    cgstAmount: Number(inv.cgstAmount),
    sgstAmount: Number(inv.sgstAmount),
    igstAmount: Number(inv.igstAmount),
    total: Number(inv.total),
    paymentMethod: inv.paymentMethod,
    paidAt: inv.paidAt?.toISOString() ?? null,
    createdAt: inv.createdAt.toISOString(),
    client: inv.client,
  });

  private async nextInvoiceNo(tenantId: string) {
    const day = new Date();
    const y = day.getFullYear();
    const m = String(day.getMonth() + 1).padStart(2, '0');
    const d = String(day.getDate()).padStart(2, '0');
    const prefix = `SLN-${y}${m}${d}-`;
    const count = await this.prisma.salonInvoice.count({
      where: {
        tenantId,
        createdAt: {
          gte: new Date(y, day.getMonth(), day.getDate()),
          lt: new Date(y, day.getMonth(), day.getDate() + 1),
        },
      },
    });
    return `${prefix}${String(count + 1).padStart(4, '0')}`;
  }

  private async assertStaffFree(
    tenantId: string,
    staffId: string,
    startAt: Date,
    endAt: Date,
  ) {
    const clash = await this.prisma.salonAppointment.findFirst({
      where: {
        tenantId,
        staffId,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
    });
    if (clash) throw new BadRequestException('Staff already booked for this slot');
  }

  private async requireCategory(tenantId: string, id: string) {
    const row = await this.prisma.salonServiceCategory.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Category not found');
    return row;
  }

  private async requireService(tenantId: string, id: string) {
    const row = await this.prisma.salonService.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Service not found');
    return row;
  }

  private async requireStaff(tenantId: string, id: string) {
    const row = await this.prisma.salonStaff.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Staff not found');
    return row;
  }

  private async requireClient(tenantId: string, id: string) {
    const row = await this.prisma.salonClient.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Client not found');
    return row;
  }

  private async uniqueCategorySlug(tenantId: string, base: string, excludeId?: string) {
    let slug = base || 'category';
    let i = 0;
    while (true) {
      const hit = await this.prisma.salonServiceCategory.findFirst({
        where: {
          tenantId,
          slug,
          deletedAt: null,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      });
      if (!hit) return slug;
      i += 1;
      slug = `${base}-${i}`;
    }
  }

  private async uniqueServiceSlug(tenantId: string, base: string, excludeId?: string) {
    let slug = base || 'service';
    let i = 0;
    while (true) {
      const hit = await this.prisma.salonService.findFirst({
        where: {
          tenantId,
          slug,
          deletedAt: null,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      });
      if (!hit) return slug;
      i += 1;
      slug = `${base}-${i}`;
    }
  }
}
