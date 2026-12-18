import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MFG_TENANT_WIPE_SQL_TEMPLATE } from './manufacturing-dev-wipe.query';

@Injectable()
export class ManufacturingDevWipeService {
  private readonly log = new Logger(ManufacturingDevWipeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  isUiEnabled(): boolean {
    return this.config.get<string>('MFG_DEV_DATA_WIPE_ENABLED') === 'true';
  }

  private assertWipeAllowed(password: string) {
    if (this.config.get<string>('MFG_DEV_DATA_WIPE_ENABLED') !== 'true') {
      throw new ForbiddenException(
        'Manufacturing dev data wipe is disabled on this server. Set MFG_DEV_DATA_WIPE_ENABLED=true only on staging/dev.',
      );
    }
    const expected = this.config.get<string>('MFG_DEV_DATA_WIPE_PASSWORD');
    if (!expected?.length) {
      throw new ForbiddenException('MFG_DEV_DATA_WIPE_PASSWORD is not configured on the server.');
    }
    if (password !== expected) {
      throw new ForbiddenException('Incorrect wipe password.');
    }
  }

  private normalizeOwnerMobile(raw: string): string {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 10) return digits.slice(-10);
    return raw.trim();
  }

  async wipeTenantManufacturingData(tenantId: string, password: string) {
    this.assertWipeAllowed(password);

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
      throw new ForbiddenException('Invalid tenant.');
    }

    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: { industry: { select: { code: true } } },
    });
    if (!tenant || tenant.industry?.code !== 'MANUFACTURING') {
      throw new ForbiddenException('Wipe is only allowed for manufacturing tenants.');
    }

    const ownerMobile = this.normalizeOwnerMobile(
      this.config.get<string>('MFG_DEV_OWNER_MOBILE') ?? '9876543210',
    );

    const owner = await this.prisma.user.findFirst({
      where: { tenantId, deletedAt: null, mobile: ownerMobile },
      select: { id: true, mobile: true },
    });
    if (!owner) {
      throw new ForbiddenException(
        `Owner login with mobile ${ownerMobile} not found on this tenant. Create owner first or set MFG_DEV_OWNER_MOBILE.`,
      );
    }

    const sql = MFG_TENANT_WIPE_SQL_TEMPLATE
      .replaceAll('__TENANT_ID__', tenantId)
      .replaceAll('__OWNER_MOBILE__', ownerMobile);

    this.log.warn(`DEV WIPE starting for tenant ${tenantId}, keeping mobile ${ownerMobile}`);
    await this.prisma.$executeRawUnsafe(sql);

    const keptUsers = await this.prisma.user.count({
      where: { tenantId, deletedAt: null },
    });

    return {
      ok: true,
      message:
        'Manufacturing operational data cleared for this tenant. Owner login preserved — sign in again on all devices.',
      keptOwnerMobile: ownerMobile,
      keptUserCount: keptUsers,
    };
  }
}
