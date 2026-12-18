import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EntityStatus, UserType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

const SALON_INDUSTRY_CODE = 'SPA_SALON';

const SALON_MODULE_CODES = [
  'salon',
  'appointments',
  'memberships',
  'partner',
  'ai',
  'accounting',
];

const SALON_PERMS = [
  'salon.read',
  'salon.manage',
  'salon.billing',
  'master.gst.read',
  'master.sac.read',
  'master.category.read',
  'partner.read',
  'partner.create',
  'partner.update',
  'tenant.read',
  'tenant.update',
  'accounting.gstr1.read',
  'accounting.gstr1.export',
  'accounting.ca.manage',
  'identity.user.create',
  'identity.user.read',
];

export type ProvisionSalonDto = {
  slug?: string;
  adminMobile: string;
  adminMpin: string;
  adminFirstName?: string;
  adminLastName?: string;
  adminEmail?: string;
  seedStarterMenu?: boolean;
  bookingEnabled?: boolean;
  customDomain?: string | null;
  tagline?: string;
  primaryColor?: string;
  accentColor?: string;
};

export type UpdateSalonPlatformDto = {
  salonName?: string;
  slug?: string;
  customDomain?: string | null;
  tagline?: string;
  description?: string;
  phone?: string;
  email?: string;
  bookingEnabled?: boolean;
  primaryColor?: string;
  accentColor?: string;
  whatsappNumber?: string;
  openTime?: string;
  closeTime?: string;
};

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

@Injectable()
export class SalonPlatformService {
  constructor(private readonly prisma: PrismaService) {}

  async listSalons() {
    const rows = await this.prisma.salonSettings.findMany({
      orderBy: { salonName: 'asc' },
    });
    const tenantIds = rows.map((s) => s.tenantId);
    const tenants = await this.prisma.tenant.findMany({
      where: { id: { in: tenantIds } },
      select: {
        id: true,
        businessName: true,
        mobile: true,
        email: true,
        status: true,
        industry: { select: { id: true, name: true, code: true } },
        subscription: {
          select: {
            id: true,
            status: true,
            plan: { select: { id: true, name: true, code: true, price: true } },
          },
        },
      },
    });
    const byId = Object.fromEntries(tenants.map((t) => [t.id, t]));

    const admins = await this.prisma.user.findMany({
      where: {
        tenantId: { in: tenantIds },
        deletedAt: null,
        mpinHash: { not: null },
      },
      select: { tenantId: true, mobile: true, firstName: true, lastName: true },
      orderBy: { createdAt: 'asc' },
    });
    const adminByTenant = Object.fromEntries(
      admins.filter((a) => a.tenantId).map((a) => [a.tenantId!, a]),
    );

    return {
      salons: rows.map((s) => ({
        tenantId: s.tenantId,
        salonName: s.salonName,
        slug: s.slug,
        customDomain: s.customDomain,
        bookingEnabled: s.bookingEnabled,
        primaryColor: s.primaryColor,
        tenant: byId[s.tenantId] ?? null,
        admin: adminByTenant[s.tenantId] ?? null,
        deskUrl: '/salon/login',
        bookingUrl: `/book/${s.slug}`,
      })),
    };
  }

  async getSalon(tenantId: string) {
    await this.requireSalonTenant(tenantId);
    const settings = await this.prisma.salonSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) {
      return {
        provisioned: false,
        tenantId,
        message: 'Salon not provisioned yet — run Provision from Super Admin',
      };
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        businessName: true,
        email: true,
        mobile: true,
        status: true,
        industry: { select: { code: true, name: true } },
        subscription: {
          include: { plan: { select: { id: true, name: true, code: true, price: true } } },
        },
      },
    });

    const admin = await this.prisma.user.findFirst({
      where: { tenantId, deletedAt: null, mpinHash: { not: null } },
      select: { id: true, mobile: true, email: true, firstName: true, lastName: true },
      orderBy: { createdAt: 'asc' },
    });

    const counts = await Promise.all([
      this.prisma.salonService.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.salonStaff.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.salonClient.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.salonRoom.count({ where: { tenantId, isActive: true } }),
    ]);

    return {
      provisioned: true,
      settings,
      tenant,
      admin,
      stats: {
        services: counts[0],
        staff: counts[1],
        clients: counts[2],
        rooms: counts[3],
      },
      urls: {
        desk: '/salon/login',
        booking: `/book/${settings.slug}`,
        publicConfig: `/api/v1/salon/public/config?slug=${settings.slug}`,
      },
    };
  }

  async provisionSalon(tenantId: string, dto: ProvisionSalonDto) {
    const tenant = await this.requireSalonTenant(tenantId);
    if (tenant.status === EntityStatus.SUSPENDED) {
      throw new BadRequestException('Tenant is suspended');
    }

    const industry = tenant.industry;
    if (!industry || industry.code !== SALON_INDUSTRY_CODE) {
      throw new BadRequestException('Tenant industry must be Spa & Salon (SPA_SALON)');
    }

    await this.ensureIndustryModules(industry.id);

    const slug = await this.uniqueSlug(dto.slug ?? slugify(tenant.businessName));
    const adminEmail =
      dto.adminEmail?.trim() ||
      tenant.email ||
      `admin+${slug}@salon.gumasta.local`;

    const mpinHash = await bcrypt.hash(dto.adminMpin, 12);
    const passwordHash = await bcrypt.hash(`Salon@${dto.adminMpin}`, 12);

    const role = await this.ensureAdminRole(tenantId, tenant.businessName);
    await this.ensureRolePermissions(role.id);

    await this.prisma.user.updateMany({
      where: {
        mobile: dto.adminMobile,
        tenantId: { not: tenantId },
        deletedAt: null,
      },
      data: { mobile: null },
    });

    const user = await this.prisma.user.upsert({
      where: { email: adminEmail },
      update: {
        tenantId,
        mobile: dto.adminMobile,
        mpinHash,
        passwordHash,
        firstName: dto.adminFirstName ?? 'Salon',
        lastName: dto.adminLastName ?? 'Admin',
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
        deletedAt: null,
      },
      create: {
        email: adminEmail,
        mobile: dto.adminMobile,
        mpinHash,
        passwordHash,
        firstName: dto.adminFirstName ?? 'Salon',
        lastName: dto.adminLastName ?? 'Admin',
        tenantId,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
      },
    });

    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });

    const settings = await this.prisma.salonSettings.upsert({
      where: { tenantId },
      update: {
        salonName: tenant.businessName,
        slug,
        phone: dto.adminMobile,
        email: adminEmail,
        bookingEnabled: dto.bookingEnabled ?? true,
        customDomain: dto.customDomain?.trim() || undefined,
        tagline: dto.tagline ?? 'Book online · GST billing · Memberships',
        primaryColor: dto.primaryColor ?? '#1F4D3A',
        accentColor: dto.accentColor ?? '#C4A484',
        openTime: '10:00',
        closeTime: '21:00',
        whatsappNumber: dto.adminMobile,
      },
      create: {
        tenantId,
        salonName: tenant.businessName,
        slug,
        phone: dto.adminMobile,
        email: adminEmail,
        bookingEnabled: dto.bookingEnabled ?? true,
        customDomain: dto.customDomain?.trim() || undefined,
        tagline: dto.tagline ?? 'Book online · GST billing · Memberships',
        primaryColor: dto.primaryColor ?? '#1F4D3A',
        accentColor: dto.accentColor ?? '#C4A484',
        openTime: '10:00',
        closeTime: '21:00',
        whatsappNumber: dto.adminMobile,
      },
    });

    if (dto.seedStarterMenu) {
      await this.seedStarterMenu(tenantId);
    }

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { status: EntityStatus.ACTIVE },
    });

    return {
      provisioned: true,
      settings,
      credentials: {
        mobile: dto.adminMobile,
        mpin: dto.adminMpin,
        email: adminEmail,
        deskUrl: '/salon/login',
        bookingUrl: `/book/${slug}`,
      },
    };
  }

  async updateSalon(tenantId: string, dto: UpdateSalonPlatformDto) {
    await this.requireSalonTenant(tenantId);
    const existing = await this.prisma.salonSettings.findUnique({ where: { tenantId } });
    if (!existing) throw new NotFoundException('Salon not provisioned');

    let slug = dto.slug;
    if (slug && slug !== existing.slug) {
      slug = await this.uniqueSlug(slug, tenantId);
    }

    const settings = await this.prisma.salonSettings.update({
      where: { tenantId },
      data: {
        salonName: dto.salonName,
        slug,
        customDomain: dto.customDomain === null ? null : dto.customDomain?.trim() || undefined,
        tagline: dto.tagline,
        description: dto.description,
        phone: dto.phone,
        email: dto.email,
        bookingEnabled: dto.bookingEnabled,
        primaryColor: dto.primaryColor,
        accentColor: dto.accentColor,
        whatsappNumber: dto.whatsappNumber,
        openTime: dto.openTime,
        closeTime: dto.closeTime,
      },
    });

    return { settings, bookingUrl: `/book/${settings.slug}` };
  }

  async assertSalonAccess(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: {
        subscription: { include: { plan: true } },
        industry: { select: { code: true } },
      },
    });
    if (!tenant) throw new BadRequestException('Tenant not found');
    if (tenant.industry?.code !== SALON_INDUSTRY_CODE) return;

    if (tenant.status === EntityStatus.SUSPENDED || tenant.status === EntityStatus.INACTIVE) {
      throw new BadRequestException(
        'Salon account suspended — contact Gumasta support or renew subscription',
      );
    }

    const sub = tenant.subscription;
    if (!sub) {
      throw new BadRequestException(
        'No active subscription — ask Super Admin to assign a plan',
      );
    }
    if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
      throw new BadRequestException(
        `Subscription ${sub.status.toLowerCase()} — renew plan to continue`,
      );
    }
    if (sub.endDate && sub.endDate < new Date()) {
      throw new BadRequestException('Subscription expired — renew plan to continue');
    }
  }

  private async requireSalonTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: { industry: { select: { id: true, code: true, name: true } } },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  private async uniqueSlug(base: string, excludeTenantId?: string) {
    let slug = slugify(base) || `salon-${Date.now()}`;
    let n = 0;
    while (true) {
      const hit = await this.prisma.salonSettings.findFirst({
        where: {
          slug,
          ...(excludeTenantId ? { NOT: { tenantId: excludeTenantId } } : {}),
        },
      });
      if (!hit) return slug;
      n += 1;
      slug = `${slugify(base)}-${n}`;
    }
  }

  private async ensureIndustryModules(industryId: string) {
    for (const moduleCode of SALON_MODULE_CODES) {
      await this.prisma.industryModule.upsert({
        where: { industryId_moduleCode: { industryId, moduleCode } },
        update: { isEnabled: true, deletedAt: null },
        create: { industryId, moduleCode, isEnabled: true },
      });
    }
  }

  private async ensureAdminRole(tenantId: string, businessName: string) {
    let role = await this.prisma.role.findFirst({
      where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
    });
    if (!role) {
      role = await this.prisma.role.create({
        data: {
          tenantId,
          name: 'Salon Admin',
          code: 'TENANT_ADMIN',
          description: `Administrator for ${businessName}`,
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }
    return role;
  }

  private async ensureRolePermissions(roleId: string) {
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: SALON_PERMS } },
    });
    for (const perm of permissions) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: perm.id } },
        update: {},
        create: { roleId, permissionId: perm.id },
      });
    }
  }

  private async seedStarterMenu(tenantId: string) {
    const existing = await this.prisma.salonServiceCategory.count({
      where: { tenantId, deletedAt: null },
    });
    if (existing > 0) return;

    const gst18 = await this.prisma.gstRate.findFirst({ where: { code: 'GST18' } });
    const sac = await this.prisma.sacCode.findFirst({ where: { code: '999723' } });
    if (!gst18) return;

    const cats = [
      { name: 'Hair', slug: 'hair', sortOrder: 1 },
      { name: 'Skin', slug: 'skin', sortOrder: 2 },
      { name: 'Spa', slug: 'spa', sortOrder: 3 },
    ];
    const catIds: Record<string, string> = {};
    for (const c of cats) {
      const row = await this.prisma.salonServiceCategory.create({
        data: { tenantId, name: c.name, slug: c.slug, sortOrder: c.sortOrder },
      });
      catIds[c.slug] = row.id;
    }

    const services = [
      {
        name: 'Signature Haircut',
        slug: 'signature-haircut',
        categoryId: catIds.hair,
        durationMins: 45,
        price: 699,
        inclusions: ['Consultation', 'Hair wash', 'Cut & trim', 'Blow dry'],
      },
      {
        name: 'Glow Facial',
        slug: 'glow-facial',
        categoryId: catIds.skin,
        durationMins: 60,
        price: 1499,
        inclusions: ['Skin analysis', 'Cleanse', 'Face massage', 'Glow mask'],
      },
      {
        name: 'Aroma Massage 60',
        slug: 'aroma-massage-60',
        categoryId: catIds.spa,
        durationMins: 60,
        price: 1899,
        inclusions: ['Aroma oil', 'Full body massage', 'Hot towel'],
      },
    ];

    for (const s of services) {
      await this.prisma.salonService.create({
        data: {
          tenantId,
          categoryId: s.categoryId,
          name: s.name,
          slug: s.slug,
          durationMins: s.durationMins,
          price: s.price,
          inclusions: s.inclusions,
          gstRateId: gst18.id,
          sacId: sac?.id,
          isActive: true,
        },
      });
    }

    const rooms = [
      { name: 'Suite 1', code: 'S1' },
      { name: 'Suite 2', code: 'S2' },
    ];
    for (const [i, r] of rooms.entries()) {
      await this.prisma.salonRoom.create({
        data: { tenantId, name: r.name, code: r.code, sortOrder: i + 1 },
      });
    }
  }
}
