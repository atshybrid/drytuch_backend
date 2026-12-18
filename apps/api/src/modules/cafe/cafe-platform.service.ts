import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

const CAFE_INDUSTRY_CODE = 'CAFE_OFFICE';

const CAFE_MODULE_CODES = ['cafe', 'billing', 'inventory', 'partner', 'ai', 'accounting'];

const CAFE_PERMS = [
  'cafe.read',
  'cafe.manage',
  'cafe.billing',
  'cafe.passes',
  'cafe.inventory',
  'cafe.staff',
  'tenant.read',
  'tenant.update',
  'identity.user.create',
  'identity.user.read',
  'partner.read',
  'accounting.gstr1.read',
  'accounting.ca.manage',
];

@Injectable()
export class CafePlatformService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCafeTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: { industry: true },
    });
    if (!tenant || tenant.industry.code !== CAFE_INDUSTRY_CODE) {
      throw new BadRequestException('Not a cafe tenant');
    }
    return tenant;
  }

  async provision(tenantId: string, opts: { slug?: string; cafeName?: string }) {
    await this.assertCafeTenant(tenantId);
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    const slug =
      opts.slug ??
      tenant!.businessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 80);

    const settings = await this.prisma.cafeSettings.upsert({
      where: { tenantId },
      create: {
        tenantId,
        cafeName: opts.cafeName ?? tenant!.businessName,
        slug,
        primaryColor: '#B45309',
        accentColor: '#F59E0B',
      },
      update: {},
    });

    await this.ensureModules(tenantId);
    await this.ensureAdminRole(tenantId);

    return { settings, deskUrl: '/cafe/login' };
  }

  private async ensureModules(_tenantId: string) {
    const industry = await this.prisma.industry.findFirst({
      where: { code: CAFE_INDUSTRY_CODE },
    });
    if (!industry) return;
    for (const moduleCode of CAFE_MODULE_CODES) {
      await this.prisma.industryModule.upsert({
        where: {
          industryId_moduleCode: { industryId: industry.id, moduleCode },
        },
        create: { industryId: industry.id, moduleCode, isEnabled: true },
        update: { isEnabled: true },
      });
    }
  }

  private async ensureAdminRole(tenantId: string) {
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: CAFE_PERMS } },
    });
    let role = await this.prisma.role.findFirst({
      where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
    });
    if (!role) {
      role = await this.prisma.role.create({
        data: { tenantId, name: 'Admin', code: 'TENANT_ADMIN', isSystem: true },
      });
    }
    for (const p of perms) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } },
        create: { roleId: role.id, permissionId: p.id },
        update: {},
      });
    }
  }
}
