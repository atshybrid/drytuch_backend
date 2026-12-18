import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EntityStatus, UserType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

const WORKSPACE_INDUSTRY_CODE = 'WORKSPACE_RENT';

const WORKSPACE_MODULE_CODES = [
  'workspace',
  'leases',
  'billing',
  'partner',
  'ai',
  'accounting',
];

const WORKSPACE_PERMS = [
  'workspace.read',
  'workspace.manage',
  'workspace.billing',
  'workspace.leases',
  'master.gst.read',
  'master.sac.read',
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

export type ProvisionWorkspaceDto = {
  slug?: string;
  adminMobile: string;
  adminMpin: string;
  adminFirstName?: string;
  adminLastName?: string;
  adminEmail?: string;
  seedStarterUnits?: boolean;
  customDomain?: string | null;
  tagline?: string;
  primaryColor?: string;
  accentColor?: string;
};

export type UpdateWorkspacePlatformDto = {
  propertyName?: string;
  slug?: string;
  customDomain?: string | null;
  tagline?: string;
  description?: string;
  phone?: string;
  email?: string;
  primaryColor?: string;
  accentColor?: string;
};

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

@Injectable()
export class WorkspacePlatformService {
  constructor(private readonly prisma: PrismaService) {}

  async listWorkspaces() {
    const rows = await this.prisma.workspaceSettings.findMany({
      orderBy: { propertyName: 'asc' },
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
      workspaces: rows.map((s) => ({
        tenantId: s.tenantId,
        propertyName: s.propertyName,
        slug: s.slug,
        customDomain: s.customDomain,
        primaryColor: s.primaryColor,
        tenant: byId[s.tenantId] ?? null,
        admin: adminByTenant[s.tenantId] ?? null,
        deskUrl: '/workspace/login',
        publicUrl: s.customDomain
          ? `https://${s.customDomain}`
          : `/workspace?slug=${s.slug}`,
      })),
    };
  }

  async getWorkspace(tenantId: string) {
    await this.requireWorkspaceTenant(tenantId);
    const settings = await this.prisma.workspaceSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) {
      return {
        provisioned: false,
        tenantId,
        message: 'Workspace not provisioned yet — run Provision from Super Admin',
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
      this.prisma.workspaceBuilding.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.workspaceUnit.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.workspaceUnit.count({
        where: { tenantId, deletedAt: null, status: 'OCCUPIED' },
      }),
      this.prisma.workspaceUnit.count({
        where: { tenantId, deletedAt: null, status: 'VACANT' },
      }),
      this.prisma.workspaceLessee.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.workspaceLease.count({ where: { tenantId, status: 'ACTIVE' } }),
    ]);

    return {
      provisioned: true,
      settings,
      tenant,
      admin,
      stats: {
        buildings: counts[0],
        units: counts[1],
        occupied: counts[2],
        vacant: counts[3],
        lessees: counts[4],
        activeLeases: counts[5],
      },
      urls: {
        desk: '/workspace/login',
        publicConfig: `/api/v1/workspace/public/config?slug=${settings.slug}`,
        customDomain: settings.customDomain,
      },
    };
  }

  async provisionWorkspace(tenantId: string, dto: ProvisionWorkspaceDto) {
    const tenant = await this.requireWorkspaceTenant(tenantId);
    if (tenant.status === EntityStatus.SUSPENDED) {
      throw new BadRequestException('Tenant is suspended');
    }

    const industry = tenant.industry;
    if (!industry || industry.code !== WORKSPACE_INDUSTRY_CODE) {
      throw new BadRequestException(
        'Tenant industry must be Office & Workspace Lease (WORKSPACE_RENT)',
      );
    }

    await this.ensureIndustryModules(industry.id);

    const slug = await this.uniqueSlug(dto.slug ?? slugify(tenant.businessName));
    const adminEmail =
      dto.adminEmail?.trim() ||
      tenant.email ||
      `admin+${slug}@workspace.gumasta.local`;

    const mpinHash = await bcrypt.hash(dto.adminMpin, 12);
    const passwordHash = await bcrypt.hash(`Workspace@${dto.adminMpin}`, 12);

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
        firstName: dto.adminFirstName ?? 'Workspace',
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
        firstName: dto.adminFirstName ?? 'Workspace',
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

    const settings = await this.prisma.workspaceSettings.upsert({
      where: { tenantId },
      update: {
        propertyName: tenant.businessName,
        slug,
        phone: dto.adminMobile,
        email: adminEmail,
        customDomain: dto.customDomain?.trim() || undefined,
        tagline: dto.tagline ?? 'Office lease · SFT billing · GST invoices',
        primaryColor: dto.primaryColor ?? '#1E3A5F',
        accentColor: dto.accentColor ?? '#C9A227',
        whatsappNumber: dto.adminMobile,
      },
      create: {
        tenantId,
        propertyName: tenant.businessName,
        slug,
        phone: dto.adminMobile,
        email: adminEmail,
        customDomain: dto.customDomain?.trim() || undefined,
        tagline: dto.tagline ?? 'Office lease · SFT billing · GST invoices',
        primaryColor: dto.primaryColor ?? '#1E3A5F',
        accentColor: dto.accentColor ?? '#C9A227',
        whatsappNumber: dto.adminMobile,
      },
    });

    if (dto.seedStarterUnits) {
      await this.seedStarterUnits(tenantId);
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
        deskUrl: '/workspace/login',
        publicUrl: settings.customDomain
          ? `https://${settings.customDomain}`
          : `/workspace?slug=${slug}`,
      },
    };
  }

  async updateWorkspace(tenantId: string, dto: UpdateWorkspacePlatformDto) {
    await this.requireWorkspaceTenant(tenantId);
    const existing = await this.prisma.workspaceSettings.findUnique({ where: { tenantId } });
    if (!existing) throw new NotFoundException('Workspace not provisioned');

    let slug = dto.slug;
    if (slug && slug !== existing.slug) {
      slug = await this.uniqueSlug(slug, tenantId);
    }

    const settings = await this.prisma.workspaceSettings.update({
      where: { tenantId },
      data: {
        propertyName: dto.propertyName,
        slug,
        customDomain: dto.customDomain === null ? null : dto.customDomain?.trim() || undefined,
        tagline: dto.tagline,
        description: dto.description,
        phone: dto.phone,
        email: dto.email,
        primaryColor: dto.primaryColor,
        accentColor: dto.accentColor,
      },
    });

    return { settings };
  }

  async assertWorkspaceAccess(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: {
        subscription: { include: { plan: true } },
        industry: { select: { code: true } },
      },
    });
    if (!tenant) throw new BadRequestException('Tenant not found');
    if (tenant.industry?.code !== WORKSPACE_INDUSTRY_CODE) return;

    if (tenant.status === EntityStatus.SUSPENDED || tenant.status === EntityStatus.INACTIVE) {
      throw new BadRequestException(
        'Workspace account suspended — contact Gumasta support or renew subscription',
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

  private async requireWorkspaceTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: { industry: { select: { id: true, code: true, name: true } } },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  private async uniqueSlug(base: string, excludeTenantId?: string) {
    let slug = slugify(base) || `workspace-${Date.now()}`;
    let n = 0;
    while (true) {
      const hit = await this.prisma.workspaceSettings.findFirst({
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
    for (const moduleCode of WORKSPACE_MODULE_CODES) {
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
          name: 'Workspace Admin',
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
      where: { code: { in: WORKSPACE_PERMS } },
    });
    for (const perm of permissions) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: perm.id } },
        update: {},
        create: { roleId, permissionId: perm.id },
      });
    }
  }

  private async seedStarterUnits(tenantId: string) {
    const existing = await this.prisma.workspaceBuilding.count({
      where: { tenantId, deletedAt: null },
    });
    if (existing > 0) return;

    const building = await this.prisma.workspaceBuilding.create({
      data: {
        tenantId,
        name: 'Main Building',
        floors: 3,
        sortOrder: 1,
      },
    });

    const seeds = [
      { unitNo: '101', floor: 1, type: 'CABIN' as const, sft: 120, rent: 45 },
      { unitNo: '102', floor: 1, type: 'DESK' as const, sft: 80, rent: 35 },
      { unitNo: '201', floor: 2, type: 'OPEN_SEAT' as const, sft: 200, rent: 30 },
    ];

    for (let i = 0; i < seeds.length; i++) {
      const u = seeds[i];
      await this.prisma.workspaceUnit.create({
        data: {
          tenantId,
          buildingId: building.id,
          unitNo: u.unitNo,
          floor: u.floor,
          unitType: u.type,
          areaSft: u.sft,
          rentPerSft: u.rent,
          maintenanceMode: 'PER_SFT',
          maintenancePerSft: 5,
          powerBillingMode: 'PER_UNIT',
          powerUnitRate: 12,
          meterNo: `MTR-${u.unitNo}`,
          sortOrder: i + 1,
        },
      });
    }
  }
}
