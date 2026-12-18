import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EntityStatus, UserType } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StoreSettingsService } from './store-settings.service';

export type PlatformStoreDomainDto = {
  storeSlug?: string;
  customDomain?: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  isLive?: boolean;
  storeName?: string;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  address?: string | null;
  freeShippingMin?: number;
  shippingFee?: number;
  metaTitle?: string | null;
  metaDescription?: string | null;
  salesChannel?: string;
  ecommerceWarehouseId?: string | null;
  brandName?: string | null;
  googleShoppingEnabled?: boolean;
  googleMerchantId?: string | null;
  googleSiteVerification?: string | null;
  googleAnalyticsId?: string | null;
  googleClientId?: string | null;
  digitalMarketingEnabled?: boolean;
  metaCatalogEnabled?: boolean;
  metaPixelId?: string | null;
  metaCatalogId?: string | null;
  metaAccessToken?: string | null;
  googleContentApiKey?: string | null;
  codEnabled?: boolean;
};

export type ProvisionStoreAdminDto = {
  adminMobile: string;
  adminMpin: string;
  adminEmail?: string;
  adminPassword?: string;
  adminFirstName?: string;
  adminLastName?: string;
};

const STORE_ADMIN_PERMS = [
  'tenant.read',
  'tenant.update',
  'identity.user.create',
  'identity.user.read',
  'catalog.tenant-product.create',
  'catalog.tenant-product.read',
  'catalog.tenant-product.update',
  'catalog.tenant-product.delete',
  'catalog.tenant-product.import',
  'catalog.global-product.read',
  'catalog.global-product.search',
  'master.brand.read',
  'master.category.read',
  'master.uom.read',
  'master.gst.read',
  'master.hsn.read',
  'inventory.stock.read',
  'inventory.stock.adjust',
  'accounting.gstr1.read',
  'accounting.gstr1.export',
  'accounting.ca.manage',
];

/** Gumasta SuperAdmin — link slug/domain for any tenant storefront. */
@Injectable()
export class StorePlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: StoreSettingsService,
  ) {}

  async listStores() {
    const rows = await this.prisma.storeSettings.findMany({
      orderBy: { storeName: 'asc' },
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
        industryId: true,
        industry: { select: { id: true, name: true, code: true } },
      },
    });
    const byId = Object.fromEntries(tenants.map((t) => [t.id, t]));

    return {
      stores: rows.map((s) => ({
        tenantId: s.tenantId,
        storeName: s.storeName,
        storeSlug: s.storeSlug,
        customDomain: s.customDomain,
        logoUrl: s.logoUrl,
        faviconUrl: s.faviconUrl,
        primaryColor: s.primaryColor,
        secondaryColor: s.secondaryColor,
        isLive: s.isLive,
        salesChannel: s.salesChannel,
        googleShoppingEnabled: s.googleShoppingEnabled,
        ecommerceWarehouseId: s.ecommerceWarehouseId,
        tenant: byId[s.tenantId] ?? null,
        industry: byId[s.tenantId]?.industry ?? null,
        dnsHint: s.customDomain
          ? `Point A/CNAME ${s.customDomain} → your Coolify / proxy host (168.144.69.31)`
          : `No custom domain — use https://${s.storeSlug}.gumasta.amoghnya.in`,
        productUrl: s.customDomain
          ? `https://${s.customDomain}`
          : `https://${s.storeSlug}.gumasta.amoghnya.in`,
        googleShoppingFeedUrl: `/api/feeds/google-shopping.xml?slug=${encodeURIComponent(s.storeSlug)}`,
      })),
    };
  }

  async getStore(tenantId: string) {
    await this.settings.ensureDefaults(tenantId);
    const s = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    if (!s) throw new NotFoundException('Store settings not found');

    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: {
        id: true,
        businessName: true,
        mobile: true,
        email: true,
        status: true,
        industryId: true,
        industry: { select: { id: true, name: true, code: true } },
      },
    });

    const warehouses = await this.prisma.warehouse.findMany({
      where: { tenantId, deletedAt: null },
      select: {
        id: true,
        name: true,
        code: true,
        branchId: true,
        branch: { select: { id: true, name: true, code: true } },
      },
      orderBy: { name: 'asc' },
    });

    const branches = await this.prisma.branch.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true, name: true, code: true, city: true },
      orderBy: { name: 'asc' },
    });

    return {
      store: {
        tenantId: s.tenantId,
        storeName: s.storeName,
        storeSlug: s.storeSlug,
        customDomain: s.customDomain,
        logoUrl: s.logoUrl,
        faviconUrl: s.faviconUrl,
        primaryColor: s.primaryColor,
        secondaryColor: s.secondaryColor,
        isLive: s.isLive,
        supportEmail: s.supportEmail,
        supportPhone: s.supportPhone,
        address: s.address,
        freeShippingMin: Number(s.freeShippingMin),
        shippingFee: Number(s.shippingFee),
        metaTitle: s.metaTitle,
        metaDescription: s.metaDescription,
        salesChannel: s.salesChannel,
        ecommerceWarehouseId: s.ecommerceWarehouseId,
        brandName: s.brandName,
        googleShoppingEnabled: s.googleShoppingEnabled,
        googleMerchantId: s.googleMerchantId,
        googleSiteVerification: s.googleSiteVerification,
        googleAnalyticsId: s.googleAnalyticsId,
        googleClientId: s.googleClientId,
        digitalMarketingEnabled: s.digitalMarketingEnabled,
        metaCatalogEnabled: s.metaCatalogEnabled,
        metaPixelId: s.metaPixelId,
        metaCatalogId: s.metaCatalogId,
        hasMetaAccessToken: Boolean(s.metaAccessToken),
        hasGoogleContentApiKey: Boolean(s.googleContentApiKey),
        codEnabled: s.codEnabled,
        googleShoppingFeedUrl: `/api/feeds/google-shopping.xml?slug=${encodeURIComponent(s.storeSlug)}`,
        metaCatalogFeedUrl: `/api/feeds/meta-catalog.csv?slug=${encodeURIComponent(s.storeSlug)}`,
        productUrl: s.customDomain
          ? `https://${s.customDomain}`
          : `https://${s.storeSlug}.gumasta.amoghnya.in`,
        tenant,
        industry: tenant?.industry ?? null,
        warehouses,
        branches,
        dns: {
          record: s.customDomain ? 'A/CNAME' : 'A',
          host: s.customDomain ?? `${s.storeSlug}.gumasta.amoghnya.in`,
          value: '168.144.69.31',
          note: s.customDomain
            ? 'After DNS propagates, Host header resolves via StoreSettings.customDomain'
            : 'Default product host under gumasta.amoghnya.in when no custom domain is set',
        },
      },
    };
  }

  async updateStoreDomain(tenantId: string, dto: PlatformStoreDomainDto) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    await this.settings.ensureDefaults(tenantId);

    if (dto.storeSlug) {
      const clash = await this.prisma.storeSettings.findFirst({
        where: { storeSlug: dto.storeSlug, NOT: { tenantId } },
      });
      if (clash) throw new BadRequestException('Store slug already in use');
    }

    let domain = dto.customDomain;
    if (domain != null && domain !== '') {
      domain = domain.toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      const clash = await this.prisma.storeSettings.findFirst({
        where: { customDomain: domain, NOT: { tenantId } },
      });
      if (clash) throw new BadRequestException('Custom domain already in use');
    }

    if (dto.ecommerceWarehouseId) {
      const wh = await this.prisma.warehouse.findFirst({
        where: { id: dto.ecommerceWarehouseId, tenantId, deletedAt: null },
      });
      if (!wh) throw new BadRequestException('Warehouse not found for this tenant');
    }

    if (
      dto.salesChannel &&
      !['PHYSICAL', 'ECOMMERCE', 'HYBRID'].includes(dto.salesChannel)
    ) {
      throw new BadRequestException('salesChannel must be PHYSICAL, ECOMMERCE, or HYBRID');
    }

    await this.prisma.storeSettings.update({
      where: { tenantId },
      data: {
        ...(dto.storeName != null ? { storeName: dto.storeName } : {}),
        ...(dto.storeSlug != null ? { storeSlug: dto.storeSlug } : {}),
        ...(dto.customDomain !== undefined
          ? { customDomain: domain === '' || domain == null ? null : domain }
          : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.faviconUrl !== undefined ? { faviconUrl: dto.faviconUrl } : {}),
        ...(dto.primaryColor !== undefined ? { primaryColor: dto.primaryColor } : {}),
        ...(dto.secondaryColor !== undefined
          ? { secondaryColor: dto.secondaryColor }
          : {}),
        ...(dto.isLive != null ? { isLive: dto.isLive } : {}),
        ...(dto.supportEmail !== undefined ? { supportEmail: dto.supportEmail } : {}),
        ...(dto.supportPhone !== undefined ? { supportPhone: dto.supportPhone } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.freeShippingMin != null ? { freeShippingMin: dto.freeShippingMin } : {}),
        ...(dto.shippingFee != null ? { shippingFee: dto.shippingFee } : {}),
        ...(dto.metaTitle !== undefined ? { metaTitle: dto.metaTitle } : {}),
        ...(dto.metaDescription !== undefined
          ? { metaDescription: dto.metaDescription }
          : {}),
        ...(dto.salesChannel != null ? { salesChannel: dto.salesChannel } : {}),
        ...(dto.ecommerceWarehouseId !== undefined
          ? { ecommerceWarehouseId: dto.ecommerceWarehouseId || null }
          : {}),
        ...(dto.brandName !== undefined ? { brandName: dto.brandName } : {}),
        ...(dto.googleShoppingEnabled != null
          ? { googleShoppingEnabled: dto.googleShoppingEnabled }
          : {}),
        ...(dto.googleMerchantId !== undefined
          ? { googleMerchantId: dto.googleMerchantId }
          : {}),
        ...(dto.googleSiteVerification !== undefined
          ? { googleSiteVerification: dto.googleSiteVerification }
          : {}),
        ...(dto.googleAnalyticsId !== undefined
          ? { googleAnalyticsId: dto.googleAnalyticsId }
          : {}),
        ...(dto.googleClientId !== undefined
          ? { googleClientId: dto.googleClientId?.trim() || null }
          : {}),
        ...(dto.digitalMarketingEnabled != null
          ? { digitalMarketingEnabled: dto.digitalMarketingEnabled }
          : {}),
        ...(dto.metaCatalogEnabled != null
          ? { metaCatalogEnabled: dto.metaCatalogEnabled }
          : {}),
        ...(dto.metaPixelId !== undefined ? { metaPixelId: dto.metaPixelId } : {}),
        ...(dto.metaCatalogId !== undefined ? { metaCatalogId: dto.metaCatalogId } : {}),
        ...(dto.metaAccessToken !== undefined
          ? { metaAccessToken: dto.metaAccessToken || null }
          : {}),
        ...(dto.googleContentApiKey !== undefined
          ? { googleContentApiKey: dto.googleContentApiKey || null }
          : {}),
        ...(dto.codEnabled != null ? { codEnabled: dto.codEnabled } : {}),
      },
    });

    return this.getStore(tenantId);
  }

  async getAdminStatus(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: {
        id: true,
        businessName: true,
        email: true,
        mobile: true,
        industry: { select: { code: true, name: true } },
      },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const admins = await this.prisma.user.findMany({
      where: {
        tenantId,
        deletedAt: null,
        userType: UserType.TENANT,
        status: EntityStatus.ACTIVE,
      },
      select: {
        id: true,
        email: true,
        mobile: true,
        firstName: true,
        lastName: true,
        mpinHash: true,
        lastLoginAt: true,
      },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });

    return {
      tenant,
      admins: admins.map((u) => ({
        id: u.id,
        email: u.email,
        mobile: u.mobile,
        name: `${u.firstName} ${u.lastName}`.trim(),
        hasMpin: Boolean(u.mpinHash),
        lastLoginAt: u.lastLoginAt,
      })),
      provisioned: admins.some((u) => u.mpinHash),
      loginHints: {
        mobileUrl: '/admin/login',
        emailUrl: '/admin/login?mode=email',
        portalUrl: '/login',
      },
    };
  }

  /**
   * Create / reset tenant admin credentials (mobile+MPIN and email+password).
   * Required for ecommerce / ERP tenants — salon uses /api/platform/salons/:id/provision.
   */
  async provisionStoreAdmin(tenantId: string, dto: ProvisionStoreAdminDto) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: { industry: { select: { code: true, name: true } } },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    if (tenant.status === EntityStatus.SUSPENDED) {
      throw new BadRequestException('Tenant is suspended');
    }
    if (!/^[6-9]\d{9}$/.test(dto.adminMobile)) {
      throw new BadRequestException('adminMobile must be a valid 10-digit Indian number');
    }
    if (!/^\d{4,6}$/.test(dto.adminMpin)) {
      throw new BadRequestException('adminMpin must be 4–6 digits');
    }

    const adminEmail =
      dto.adminEmail?.trim().toLowerCase() ||
      tenant.email?.toLowerCase() ||
      `admin+${tenantId.slice(0, 8)}@tenant.gumasta.local`;
    const passwordPlain = dto.adminPassword?.trim() || `Store@${dto.adminMpin}`;
    if (passwordPlain.length < 8) {
      throw new BadRequestException('adminPassword must be at least 8 characters');
    }

    const mpinHash = await bcrypt.hash(dto.adminMpin, 12);
    const passwordHash = await bcrypt.hash(passwordPlain, 12);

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
        firstName: dto.adminFirstName ?? 'Store',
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
        firstName: dto.adminFirstName ?? 'Store',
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

    await this.settings.ensureDefaults(tenantId);

    return {
      provisioned: true,
      credentials: {
        mobile: dto.adminMobile,
        mpin: dto.adminMpin,
        email: adminEmail,
        password: passwordPlain,
        adminUrl: '/admin/login',
        portalUrl: '/login',
      },
      message:
        'Admin ready — login with mobile+MPIN or email+password at /admin/login or /login',
    };
  }

  private async ensureAdminRole(tenantId: string, businessName: string) {
    let role = await this.prisma.role.findFirst({
      where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
    });
    if (!role) {
      role = await this.prisma.role.create({
        data: {
          tenantId,
          name: 'Tenant Admin',
          code: 'TENANT_ADMIN',
          description: `Administrator for ${businessName}`,
          isSystem: true,
          status: EntityStatus.ACTIVE,
        },
      });
    }
    return role;
  }

  /**
   * Self-heal: grant any store-admin permission added after this tenant was provisioned
   * (e.g. accounting.gstr1.read) to its TENANT_ADMIN role. Idempotent; ecommerce tenants only.
   */
  async syncTenantAdminPermissions(tenantId: string | null | undefined): Promise<number> {
    if (!tenantId) return 0;
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { industry: { select: { code: true } } },
    });
    if (tenant?.industry?.code !== 'ECOMMERCE') return 0;
    const role = await this.prisma.role.findFirst({
      where: { tenantId, code: 'TENANT_ADMIN', deletedAt: null },
      select: { id: true },
    });
    if (!role) return 0;
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: STORE_ADMIN_PERMS } },
      select: { id: true },
    });
    const res = await this.prisma.rolePermission.createMany({
      data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
      skipDuplicates: true,
    });
    return res.count;
  }

  private async ensureRolePermissions(roleId: string) {
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: STORE_ADMIN_PERMS } },
    });
    for (const perm of permissions) {
      await this.prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: perm.id } },
        update: {},
        create: { roleId, permissionId: perm.id },
      });
    }
  }
}
