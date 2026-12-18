import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AdminProductReviewDto } from '../dto/storefront.dto';
import { StorefrontTenantService } from './storefront-tenant.service';
import { normalizeMediaUrl } from '../utils/storefront.utils';

@Injectable()
export class StoreReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  private map(r: {
    id: string;
    customerName: string;
    rating: number;
    title: string | null;
    body: string;
    location: string | null;
    imageUrl: string | null;
    published: boolean;
    sortOrder: number;
    createdAt: Date;
    productId: string;
  }) {
    return {
      id: r.id,
      productId: r.productId,
      customerName: r.customerName,
      rating: r.rating,
      title: r.title,
      body: r.body,
      location: r.location,
      imageUrl: normalizeMediaUrl(r.imageUrl),
      published: r.published,
      sortOrder: r.sortOrder,
      createdAt: r.createdAt.toISOString(),
    };
  }

  async listByProductSlug(slug: string) {
    const tenantId = await this.tenant.getTenantId();
    const product = await this.prisma.storeProduct.findFirst({
      where: { tenantId, slug, active: true },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const reviews = await this.prisma.storeProductReview.findMany({
      where: { tenantId, productId: product.id, published: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });

    const agg = await this.prisma.storeProductReview.aggregate({
      where: { tenantId, productId: product.id, published: true },
      _avg: { rating: true },
      _count: { id: true },
    });

    const storeOrderCount = await this.prisma.storeOrder.count({
      where: {
        tenantId,
        status: { notIn: ['CANCELLED'] },
      },
    });

    const averageRating =
      agg._count.id > 0 ? Number(agg._avg.rating ?? 0) : null;

    return {
      reviews: reviews.map((r) => this.map(r)),
      summary: {
        count: agg._count.id,
        averageRating,
        happyCustomers: Math.max(storeOrderCount, agg._count.id, 0),
      },
    };
  }

  async listAdmin(productId?: string) {
    const tenantId = await this.tenant.getTenantId();
    const reviews = await this.prisma.storeProductReview.findMany({
      where: {
        tenantId,
        ...(productId ? { productId } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    return { reviews: reviews.map((r) => this.map(r)) };
  }

  async create(dto: AdminProductReviewDto) {
    const tenantId = await this.tenant.getTenantId();
    const product = await this.prisma.storeProduct.findFirst({
      where: { id: dto.productId, tenantId },
    });
    if (!product) throw new NotFoundException('Product not found');

    const rating = Math.min(5, Math.max(1, Math.round(dto.rating)));
    const review = await this.prisma.storeProductReview.create({
      data: {
        tenantId,
        productId: dto.productId,
        customerName: dto.customerName.trim(),
        rating,
        title: dto.title?.trim() || null,
        body: dto.body.trim(),
        location: dto.location?.trim() || null,
        imageUrl: dto.imageUrl?.trim() || null,
        published: dto.published ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return { review: this.map(review) };
  }

  async update(id: string, dto: Partial<AdminProductReviewDto>) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeProductReview.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Review not found');

    const review = await this.prisma.storeProductReview.update({
      where: { id },
      data: {
        ...(dto.customerName != null ? { customerName: dto.customerName.trim() } : {}),
        ...(dto.rating != null
          ? { rating: Math.min(5, Math.max(1, Math.round(dto.rating))) }
          : {}),
        ...(dto.title !== undefined ? { title: dto.title?.trim() || null } : {}),
        ...(dto.body != null ? { body: dto.body.trim() } : {}),
        ...(dto.location !== undefined ? { location: dto.location?.trim() || null } : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl?.trim() || null } : {}),
        ...(dto.published != null ? { published: dto.published } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
      },
    });
    return { review: this.map(review) };
  }

  async remove(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const result = await this.prisma.storeProductReview.deleteMany({
      where: { id, tenantId },
    });
    if (result.count === 0) throw new NotFoundException('Review not found');
    return { message: 'Review deleted' };
  }
}
