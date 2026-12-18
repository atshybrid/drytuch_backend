import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorefrontTenantService } from './storefront-tenant.service';
import { normalizeMediaUrl } from '../utils/storefront.utils';

function mapCat(c: {
  id: string;
  parentId?: string | null;
  name: string;
  slug: string;
  description: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  seoKeywords?: unknown;
  image: string | null;
  sortOrder: number;
  active?: boolean;
  _count?: { products: number };
}) {
  const keywords = Array.isArray(c.seoKeywords)
    ? (c.seoKeywords as string[])
    : [];
  return {
    id: c.id,
    parentId: c.parentId ?? null,
    name: c.name,
    slug: c.slug,
    description: c.description,
    metaTitle: c.metaTitle ?? null,
    metaDescription: c.metaDescription ?? null,
    seoKeywords: keywords,
    image: normalizeMediaUrl(c.image),
    sortOrder: c.sortOrder,
    ...(c.active != null ? { active: c.active } : {}),
    _count: { products: c._count?.products ?? 0 },
  };
}

@Injectable()
export class StoreCategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  async list() {
    const tenantId = await this.tenant.getTenantId();

    const categories = await this.prisma.storeCategory.findMany({
      where: { tenantId, active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: { where: { active: true } } } },
      },
    });

    const mapped = categories.map(mapCat);
    const childrenByParent = new Map<string, typeof mapped>();
    for (const c of mapped) {
      if (!c.parentId) continue;
      const list = childrenByParent.get(c.parentId) ?? [];
      list.push(c);
      childrenByParent.set(c.parentId, list);
    }

    return {
      categories: mapped.map((c) => ({
        ...c,
        children: childrenByParent.get(c.id) ?? [],
      })),
    };
  }

  async listAllAdmin() {
    const tenantId = await this.tenant.getTenantId();
    const categories = await this.prisma.storeCategory.findMany({
      where: { tenantId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: true } },
      },
    });
    return {
      categories: categories.map(mapCat),
    };
  }
}
