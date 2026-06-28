import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { ProductListQueryDto } from '../dto/storefront.dto';
import { mapProduct } from '../utils/storefront.utils';
import { StorefrontTenantService } from './storefront-tenant.service';

@Injectable()
export class StoreProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  async list(query: ProductListQueryDto) {
    const tenantId = await this.tenant.getTenantId();
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      tenantId,
      active: true,
      category: { active: true },
    };

    if (query.category) {
      where.category = { slug: query.category, active: true };
    }
    if (query.featured === 'true') {
      where.featured = true;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.storeProduct.findMany({
        where,
        include: { category: { select: { name: true, slug: true } } },
        orderBy: [{ featured: 'desc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.storeProduct.count({ where }),
    ]);

    return {
      products: rows.map(mapProduct),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getBySlug(slug: string) {
    const tenantId = await this.tenant.getTenantId();

    const product = await this.prisma.storeProduct.findFirst({
      where: { tenantId, slug, active: true },
      include: { category: { select: { name: true, slug: true, id: true } } },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const related = await this.prisma.storeProduct.findMany({
      where: {
        tenantId,
        active: true,
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      include: { category: { select: { name: true, slug: true } } },
      take: 4,
      orderBy: { name: 'asc' },
    });

    return {
      product: mapProduct(product),
      related: related.map(mapProduct),
    };
  }

  async listAllAdmin(includeInactive = true) {
    const tenantId = await this.tenant.getTenantId();
    const rows = await this.prisma.storeProduct.findMany({
      where: includeInactive ? { tenantId } : { tenantId, active: true },
      include: { category: { select: { name: true, slug: true } } },
      orderBy: { name: 'asc' },
    });
    return { products: rows.map(mapProduct) };
  }
}
