import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DRYTUCH_TENANT_MOBILE } from '../storefront.constants';

@Injectable()
export class StorefrontTenantService {
  private cachedTenantId: string | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getTenantId(): Promise<string> {
    if (this.cachedTenantId) return this.cachedTenantId;

    const tenant = await this.prisma.tenant.findFirst({
      where: { mobile: DRYTUCH_TENANT_MOBILE, deletedAt: null },
      select: { id: true },
    });

    if (!tenant) {
      throw new ServiceUnavailableException(
        `Drytuch tenant not found (${DRYTUCH_TENANT_MOBILE}). Run: pnpm db:seed-drytuch && pnpm db:seed-drytuch-store`,
      );
    }

    this.cachedTenantId = tenant.id;
    return tenant.id;
  }
}
