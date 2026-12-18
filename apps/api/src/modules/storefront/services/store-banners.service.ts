import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AdminBannerDto } from '../dto/storefront.dto';
import { StorefrontTenantService } from './storefront-tenant.service';
import { normalizeMediaUrl } from '../utils/storefront.utils';

@Injectable()
export class StoreBannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  private map(b: {
    id: string;
    title: string;
    subtitle: string | null;
    image: string;
    linkUrl: string | null;
    placement: string;
    sortOrder: number;
    active: boolean;
  }) {
    return {
      id: b.id,
      title: b.title,
      subtitle: b.subtitle,
      image: normalizeMediaUrl(b.image) ?? b.image,
      linkUrl: b.linkUrl,
      placement: b.placement,
      sortOrder: b.sortOrder,
      active: b.active,
    };
  }

  async listPublic(placement?: string) {
    const tenantId = await this.tenant.getTenantId();
    const banners = await this.prisma.storeBanner.findMany({
      where: {
        tenantId,
        active: true,
        ...(placement
          ? { placement: placement as 'HOME_HERO' | 'HOME_PROMO' | 'CATEGORY' }
          : {}),
      },
      orderBy: { sortOrder: 'asc' },
    });
    return { banners: banners.map((b) => this.map(b)) };
  }

  async listAdmin() {
    const tenantId = await this.tenant.getTenantId();
    const banners = await this.prisma.storeBanner.findMany({
      where: { tenantId },
      orderBy: [{ placement: 'asc' }, { sortOrder: 'asc' }],
    });
    return { banners: banners.map((b) => this.map(b)) };
  }

  async create(dto: AdminBannerDto) {
    const tenantId = await this.tenant.getTenantId();
    const banner = await this.prisma.storeBanner.create({
      data: {
        tenantId,
        title: dto.title,
        subtitle: dto.subtitle,
        image: dto.image,
        linkUrl: dto.linkUrl,
        placement: dto.placement ?? 'HOME_HERO',
        sortOrder: dto.sortOrder ?? 0,
        active: dto.active ?? true,
      },
    });
    return { banner: this.map(banner) };
  }

  async update(id: string, dto: Partial<AdminBannerDto>) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeBanner.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Banner not found');

    const banner = await this.prisma.storeBanner.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title } : {}),
        ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle } : {}),
        ...(dto.image != null ? { image: dto.image } : {}),
        ...(dto.linkUrl !== undefined ? { linkUrl: dto.linkUrl } : {}),
        ...(dto.placement != null ? { placement: dto.placement } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
    });
    return { banner: this.map(banner) };
  }

  async remove(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const result = await this.prisma.storeBanner.deleteMany({
      where: { id, tenantId },
    });
    if (result.count === 0) throw new NotFoundException('Banner not found');
    return { message: 'Banner deleted' };
  }
}
