import { Prisma } from '@prisma/client';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  AdminCategoryDto,
  AdminProductDto,
  PublishErpProductDto,
} from '../dto/storefront.dto';
import { mapProduct, sanitizeJsonStringList, sanitizePrismaText, slugify, truncatePrismaText } from '../utils/storefront.utils';
import { StorefrontTenantService } from './storefront-tenant.service';

@Injectable()
export class StoreAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  /** Orders and revenue by traffic source / ad campaign for the last `days` days. */
  async marketing(days = 30) {
    const tenantId = await this.tenant.getTenantId();
    const span = Math.min(Math.max(Math.floor(Number(days) || 30), 1), 365);
    const since = new Date(Date.now() - span * 86_400_000);
    const orders = await this.prisma.storeOrder.findMany({
      where: { tenantId, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      select: {
        orderNumber: true, createdAt: true, total: true, status: true, paymentStatus: true,
        utmSource: true, utmMedium: true, utmCampaign: true, utmContent: true, utmTerm: true,
        gclid: true, metaFbc: true, referrer: true, landingPage: true,
      },
    });

    const channelOf = (o: (typeof orders)[number]) => {
      const src = (o.utmSource || '').toLowerCase();
      const med = (o.utmMedium || '').toLowerCase();
      const ref = (o.referrer || '').toLowerCase();
      const paid = /cpc|ppc|paid|ads?$|display|pmax|shopping/.test(med);
      if (o.gclid || (/google/.test(src) && paid)) return 'Google Ads';
      if (/facebook|instagram|^fb$|^ig$|meta/.test(src)) return paid ? 'Meta Ads' : 'Facebook / Instagram';
      if (/whatsapp|^wa$/.test(src) || /whatsapp|wa\.me/.test(ref)) return 'WhatsApp';
      if (src) return paid ? `Ads: ${o.utmSource}` : `Campaign: ${o.utmSource}`;
      if (o.metaFbc) return 'Facebook / Instagram';
      if (/google\.|bing\.|yahoo\.|duckduckgo\./.test(ref)) return 'Search (organic)';
      if (/facebook\.|instagram\.|fb\.|t\.co|youtube\./.test(ref)) return 'Facebook / Instagram';
      if (ref) return 'Other websites';
      return 'Direct / unknown';
    };

    type Row = { orders: number; revenue: number; cancelled: number; paid: number };
    const bump = (r: Row, o: (typeof orders)[number]) => {
      r.orders += 1;
      if (o.status === 'CANCELLED') r.cancelled += 1;
      else r.revenue += Number(o.total);
      if (o.paymentStatus === 'PAID') r.paid += 1;
    };
    const empty = (): Row => ({ orders: 0, revenue: 0, cancelled: 0, paid: 0 });
    const byChannel = new Map<string, Row>();
    const byCampaign = new Map<string, Row & { channel: string; source: string; medium: string; campaign: string }>();
    for (const o of orders) {
      const channel = channelOf(o);
      const ch = byChannel.get(channel) ?? empty();
      bump(ch, o);
      byChannel.set(channel, ch);
      if (o.utmCampaign || o.utmSource) {
        const key = [channel, o.utmSource ?? '', o.utmMedium ?? '', o.utmCampaign ?? ''].join('|');
        const c = byCampaign.get(key) ?? {
          ...empty(), channel, source: o.utmSource ?? '', medium: o.utmMedium ?? '',
          campaign: o.utmCampaign ?? '(no campaign name)',
        };
        bump(c, o);
        byCampaign.set(key, c);
      }
    }
    const round = (n: number) => Math.round(n * 100) / 100;
    const live = orders.filter((o) => o.status !== 'CANCELLED');
    return {
      days: span,
      since: since.toISOString(),
      totals: {
        orders: orders.length,
        revenue: round(live.reduce((s, o) => s + Number(o.total), 0)),
        tracked: orders.filter((o) => channelOf(o) !== 'Direct / unknown').length,
      },
      byChannel: [...byChannel.entries()]
        .map(([channel, r]) => ({ channel, ...r, revenue: round(r.revenue) }))
        .sort((a, b) => b.revenue - a.revenue),
      byCampaign: [...byCampaign.values()]
        .map((r) => ({ ...r, revenue: round(r.revenue) }))
        .sort((a, b) => b.revenue - a.revenue),
      recent: orders.slice(0, 25).map((o) => ({
        orderNumber: o.orderNumber,
        createdAt: o.createdAt,
        total: Number(o.total),
        status: o.status,
        channel: channelOf(o),
        campaign: o.utmCampaign,
        keyword: o.utmTerm,
        landingPage: o.landingPage,
      })),
    };
  }

  async dashboard() {
    const tenantId = await this.tenant.getTenantId();
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      productCount,
      activeProductCount,
      categoryCount,
      orderCount,
      paidOrders,
      todayOrders,
      todayPaidOrders,
      monthOrders,
      pendingOrders,
      lowStock,
      recentOrders,
    ] = await Promise.all([
      this.prisma.storeProduct.count({ where: { tenantId } }),
      this.prisma.storeProduct.count({ where: { tenantId, active: true } }),
      this.prisma.storeCategory.count({ where: { tenantId, active: true } }),
      this.prisma.storeOrder.count({ where: { tenantId } }),
      this.prisma.storeOrder.findMany({
        where: { tenantId, paymentStatus: 'PAID' },
        select: { total: true },
      }),
      this.prisma.storeOrder.count({
        where: { tenantId, createdAt: { gte: startOfDay } },
      }),
      this.prisma.storeOrder.findMany({
        where: {
          tenantId,
          paymentStatus: 'PAID',
          createdAt: { gte: startOfDay },
        },
        select: { total: true },
      }),
      this.prisma.storeOrder.findMany({
        where: {
          tenantId,
          paymentStatus: 'PAID',
          createdAt: { gte: startOfMonth },
        },
        select: { total: true },
      }),
      this.prisma.storeOrder.count({
        where: {
          tenantId,
          status: { in: ['PENDING', 'CONFIRMED', 'PROCESSING'] },
        },
      }),
      this.prisma.storeProduct.findMany({
        where: { tenantId, active: true, stock: { lte: 5 } },
        orderBy: { stock: 'asc' },
        take: 10,
        select: { id: true, name: true, stock: true, image: true },
      }),
      this.prisma.storeOrder.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { items: true },
      }),
    ]);

    const revenue = paidOrders.reduce((s, o) => s + Number(o.total), 0);
    const monthRevenue = monthOrders.reduce((s, o) => s + Number(o.total), 0);
    const todayRevenue = todayPaidOrders.reduce((s, o) => s + Number(o.total), 0);

    return {
      stats: {
        products: productCount,
        activeProducts: activeProductCount,
        categories: categoryCount,
        orders: orderCount,
        pendingOrders,
        todayOrders,
        todayRevenue: Math.round(todayRevenue * 100) / 100,
        revenue: Math.round(revenue * 100) / 100,
        monthRevenue: Math.round(monthRevenue * 100) / 100,
      },
      lowStock,
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        customerName: o.customerName,
        total: Number(o.total),
        createdAt: o.createdAt.toISOString(),
        itemCount: o.items.length,
      })),
    };
  }

  async createProduct(dto: AdminProductDto) {
    const tenantId = await this.tenant.getTenantId();
    const name = sanitizePrismaText(dto.name)?.trim();
    if (!name) throw new BadRequestException('Product name required');
    const slug = await this.uniqueProductSlug(tenantId, slugify(name));
    const fulfillmentType = dto.fulfillmentType ?? 'INVENTORY';
    await this.validateDropshipFields(tenantId, {
      fulfillmentType,
      supplierId: dto.supplierId,
    });
    const isDropship = fulfillmentType === 'DROPSHIP';

    const product = await this.prisma.storeProduct.create({
      data: {
        tenantId,
        categoryId: dto.categoryId,
        name,
        slug,
        sku: sanitizePrismaText(dto.sku),
        description: sanitizePrismaText(dto.description),
        metaTitle: dto.metaTitle
          ? truncatePrismaText(dto.metaTitle, 70)
          : undefined,
        metaDescription: dto.metaDescription
          ? truncatePrismaText(dto.metaDescription, 180)
          : undefined,
        seoKeywords: sanitizeJsonStringList(dto.seoKeywords),
        brand: sanitizePrismaText(dto.brand),
        gtin: sanitizePrismaText(dto.gtin),
        mpn: sanitizePrismaText(dto.mpn),
        googleProductCategory: sanitizePrismaText(dto.googleProductCategory),
        price: dto.price,
        compareAt: dto.compareAt,
        costPrice: dto.costPrice,
        fulfillmentType,
        supplierId: isDropship ? dto.supplierId : null,
        weight: dto.weight,
        unit: sanitizePrismaText(dto.unit),
        lengthCm: dto.lengthCm,
        widthCm: dto.widthCm,
        heightCm: dto.heightCm,
        stock: isDropship ? 9999 : (dto.stock ?? 0),
        image: sanitizePrismaText(dto.image),
        images: sanitizeJsonStringList(dto.images),
        video: sanitizePrismaText(dto.video),
        tags: sanitizeJsonStringList(dto.tags),
        featured: dto.featured ?? false,
        active: dto.active ?? true,
        sortOrder: dto.sortOrder ?? 0,
        tenantProductId: dto.tenantProductId,
        tenantProductVariantId: dto.tenantProductVariantId,
        ...(dto.customOrderConfig !== undefined
          ? {
              customOrderConfig:
                dto.customOrderConfig === null
                  ? Prisma.DbNull
                  : (dto.customOrderConfig as Prisma.InputJsonValue),
            }
          : {}),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        supplier: { select: { id: true, name: true } },
      },
    });

    return { product: mapProduct(product) };
  }

  async updateProduct(id: string, dto: Partial<AdminProductDto>) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeProduct.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Product not found');

    const nextFulfillment =
      dto.fulfillmentType ?? existing.fulfillmentType ?? 'INVENTORY';
    const nextSupplierId =
      dto.supplierId !== undefined
        ? dto.supplierId
        : dto.fulfillmentType === 'INVENTORY'
          ? null
          : existing.supplierId;
    await this.validateDropshipFields(tenantId, {
      fulfillmentType: nextFulfillment,
      supplierId: nextSupplierId,
    });
    const isDropship = nextFulfillment === 'DROPSHIP';

    const product = await this.prisma.storeProduct.update({
      where: { id },
      data: {
        ...(dto.name != null
          ? {
              name: sanitizePrismaText(dto.name) ?? dto.name,
              slug: await this.uniqueProductSlug(
                tenantId,
                slugify(sanitizePrismaText(dto.name) ?? dto.name),
                id,
              ),
            }
          : {}),
        ...(dto.categoryId != null ? { categoryId: dto.categoryId } : {}),
        ...(dto.description !== undefined
          ? { description: sanitizePrismaText(dto.description) ?? null }
          : {}),
        ...(dto.metaTitle !== undefined
          ? {
              metaTitle: dto.metaTitle
                ? truncatePrismaText(dto.metaTitle, 70)
                : null,
            }
          : {}),
        ...(dto.metaDescription !== undefined
          ? {
              metaDescription: dto.metaDescription
                ? truncatePrismaText(dto.metaDescription, 180)
                : null,
            }
          : {}),
        ...(dto.seoKeywords !== undefined
          ? { seoKeywords: sanitizeJsonStringList(dto.seoKeywords) }
          : {}),
        ...(dto.sku !== undefined ? { sku: sanitizePrismaText(dto.sku) ?? null } : {}),
        ...(dto.brand !== undefined
          ? { brand: sanitizePrismaText(dto.brand) ?? null }
          : {}),
        ...(dto.gtin !== undefined ? { gtin: sanitizePrismaText(dto.gtin) ?? null } : {}),
        ...(dto.mpn !== undefined ? { mpn: sanitizePrismaText(dto.mpn) ?? null } : {}),
        ...(dto.googleProductCategory !== undefined
          ? {
              googleProductCategory:
                sanitizePrismaText(dto.googleProductCategory) ?? null,
            }
          : {}),
        ...(dto.price != null ? { price: dto.price } : {}),
        ...(dto.compareAt !== undefined ? { compareAt: dto.compareAt } : {}),
        ...(dto.costPrice !== undefined ? { costPrice: dto.costPrice } : {}),
        ...(dto.fulfillmentType != null
          ? { fulfillmentType: dto.fulfillmentType }
          : {}),
        ...(dto.supplierId !== undefined || dto.fulfillmentType != null
          ? { supplierId: isDropship ? nextSupplierId : null }
          : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
        ...(dto.unit !== undefined ? { unit: sanitizePrismaText(dto.unit) ?? null } : {}),
        ...(dto.lengthCm !== undefined ? { lengthCm: dto.lengthCm } : {}),
        ...(dto.widthCm !== undefined ? { widthCm: dto.widthCm } : {}),
        ...(dto.heightCm !== undefined ? { heightCm: dto.heightCm } : {}),
        ...(dto.stock != null && !isDropship ? { stock: dto.stock } : {}),
        ...(dto.image !== undefined ? { image: sanitizePrismaText(dto.image) ?? null } : {}),
        ...(dto.images !== undefined
          ? { images: sanitizeJsonStringList(dto.images) }
          : {}),
        ...(dto.video !== undefined
          ? { video: sanitizePrismaText(dto.video) || null }
          : {}),
        ...(dto.tags !== undefined ? { tags: sanitizeJsonStringList(dto.tags) } : {}),
        ...(dto.featured != null ? { featured: dto.featured } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.tenantProductId !== undefined
          ? { tenantProductId: dto.tenantProductId }
          : {}),
        ...(dto.tenantProductVariantId !== undefined
          ? { tenantProductVariantId: dto.tenantProductVariantId }
          : {}),
        ...(dto.customOrderConfig !== undefined
          ? {
              customOrderConfig:
                dto.customOrderConfig === null
                  ? Prisma.DbNull
                  : (dto.customOrderConfig as Prisma.InputJsonValue),
            }
          : {}),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        supplier: { select: { id: true, name: true } },
      },
    });

    return { product: mapProduct(product) };
  }

  async deactivateProduct(id: string) {
    return this.deleteProduct(id);
  }

  /**
   * Remove product from catalog. Hard-deletes when unused in orders;
   * otherwise soft-deletes (active=false) so order history stays intact.
   */
  async deleteProduct(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const product = await this.prisma.storeProduct.findFirst({
      where: { id, tenantId },
      select: { id: true, slug: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const orderCount = await this.prisma.storeOrderItem.count({
      where: { productId: id },
    });

    if (orderCount > 0) {
      await this.prisma.storeProduct.update({
        where: { id },
        data: {
          active: false,
          // Free slug for a future product with the same name
          slug: `${product.slug}-del-${product.id.slice(0, 8)}`.slice(0, 150),
        },
      });
      return {
        message: 'Product removed from catalog (kept for order history)',
        soft: true,
        id,
      };
    }

    await this.prisma.storeProduct.delete({ where: { id } });
    return { message: 'Product deleted', soft: false, id };
  }

  async bulkDeleteProducts(ids: string[]) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) {
      return { deleted: 0, softDeleted: 0, results: [] as Array<Record<string, unknown>> };
    }

    const results: Array<{ id: string; soft: boolean; message: string }> = [];
    let deleted = 0;
    let softDeleted = 0;

    for (const id of unique) {
      try {
        const res = await this.deleteProduct(id);
        results.push({ id, soft: Boolean(res.soft), message: res.message });
        if (res.soft) softDeleted += 1;
        else deleted += 1;
      } catch {
        // skip missing / other-tenant ids
      }
    }

    return { deleted, softDeleted, results };
  }

  async createCategory(dto: AdminCategoryDto) {
    const tenantId = await this.tenant.getTenantId();
    const slug = await this.uniqueCategorySlug(tenantId, slugify(dto.name));

    if (dto.parentId) {
      const parent = await this.prisma.storeCategory.findFirst({
        where: { id: dto.parentId, tenantId, parentId: null },
      });
      if (!parent) {
        throw new NotFoundException('Parent category not found (use a top-level category)');
      }
    }

    const category = await this.prisma.storeCategory.create({
      data: {
        tenantId,
        parentId: dto.parentId || null,
        name: dto.name,
        slug,
        description: dto.description,
        metaTitle: dto.metaTitle,
        metaDescription: dto.metaDescription,
        seoKeywords: dto.seoKeywords ?? [],
        image: dto.image,
        sortOrder: dto.sortOrder ?? 0,
        active: dto.active ?? true,
      },
    });

    return { category };
  }

  async updateCategory(id: string, dto: Partial<AdminCategoryDto>) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeCategory.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Category not found');

    if (dto.parentId) {
      if (dto.parentId === id) {
        throw new BadRequestException('Category cannot be its own parent');
      }
      const parent = await this.prisma.storeCategory.findFirst({
        where: { id: dto.parentId, tenantId, parentId: null },
      });
      if (!parent) {
        throw new NotFoundException('Parent category not found (use a top-level category)');
      }
    }

    const category = await this.prisma.storeCategory.update({
      where: { id },
      data: {
        ...(dto.name != null
          ? {
              name: dto.name,
              slug: await this.uniqueCategorySlug(tenantId, slugify(dto.name), id),
            }
          : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId || null } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.metaTitle !== undefined ? { metaTitle: dto.metaTitle } : {}),
        ...(dto.metaDescription !== undefined
          ? { metaDescription: dto.metaDescription }
          : {}),
        ...(dto.seoKeywords !== undefined ? { seoKeywords: dto.seoKeywords } : {}),
        ...(dto.image !== undefined ? { image: dto.image } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
    });

    return { category };
  }

  async deactivateCategory(id: string) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeCategory.findFirst({
      where: { id, tenantId },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) throw new NotFoundException('Category not found');

    if (existing._count.products === 0) {
      await this.prisma.storeCategory.delete({ where: { id } });
      return { message: 'Category deleted', hard: true };
    }

    await this.prisma.storeCategory.update({
      where: { id },
      data: { active: false },
    });
    return {
      message: 'Category deactivated (has products — removed from shop)',
      hard: false,
    };
  }

  /**
   * Publish an ERP tenant product into the storefront catalog.
   */
  async publishFromErp(dto: PublishErpProductDto) {
    const tenantId = await this.tenant.getTenantId();

    const erpProduct = await this.prisma.tenantProduct.findFirst({
      where: { id: dto.tenantProductId, tenantId, deletedAt: null },
      include: {
        variants: {
          where: { deletedAt: null, isActive: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!erpProduct) throw new NotFoundException('ERP tenant product not found');

    const category = await this.prisma.storeCategory.findFirst({
      where: { id: dto.categoryId, tenantId },
    });
    if (!category) throw new BadRequestException('Store category not found');

    const variant =
      (dto.tenantProductVariantId
        ? erpProduct.variants.find((v) => v.id === dto.tenantProductVariantId)
        : erpProduct.variants[0]) ?? null;

    if (!variant) {
      throw new BadRequestException('No active ERP variant to publish');
    }

    const existing = await this.prisma.storeProduct.findFirst({
      where: {
        tenantId,
        tenantProductId: erpProduct.id,
        tenantProductVariantId: variant.id,
      },
    });

    const name = `${erpProduct.name}${variant.variantName ? ` (${variant.variantName})` : ''}`;
    const price =
      dto.price ??
      (variant.sellingPrice != null
        ? Number(variant.sellingPrice)
        : variant.mrp != null
          ? Number(variant.mrp)
          : 0);

    if (price <= 0) {
      throw new BadRequestException('Set price or configure ERP sellingPrice/MRP');
    }

    const data = {
      categoryId: dto.categoryId,
      name,
      description: erpProduct.description ?? undefined,
      sku: variant.sku ?? variant.barcode ?? undefined,
      price,
      compareAt: dto.compareAt ?? (variant.mrp != null ? Number(variant.mrp) : undefined),
      stock: dto.stock ?? 0,
      image: dto.image ?? erpProduct.imageUrl ?? undefined,
      featured: dto.featured ?? false,
      active: dto.active ?? true,
      tenantProductId: erpProduct.id,
      tenantProductVariantId: variant.id,
    };

    if (existing) {
      const product = await this.prisma.storeProduct.update({
        where: { id: existing.id },
        data,
        include: { category: { select: { name: true, slug: true } } },
      });
      return { product, created: false };
    }

    const slug = await this.uniqueProductSlug(tenantId, slugify(name));
    const product = await this.prisma.storeProduct.create({
      data: {
        tenantId,
        slug,
        ...data,
      },
      include: { category: { select: { name: true, slug: true } } },
    });

    return { product, created: true };
  }

  async listErpProductsForPublish(search?: string) {
    const tenantId = await this.tenant.getTenantId();
    const products = await this.prisma.tenantProduct.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        variants: {
          where: { deletedAt: null, isActive: true },
          select: {
            id: true,
            variantName: true,
            sku: true,
            barcode: true,
            mrp: true,
            sellingPrice: true,
          },
        },
      },
      orderBy: { name: 'asc' },
      take: 50,
    });

    const published = await this.prisma.storeProduct.findMany({
      where: {
        tenantId,
        tenantProductId: { in: products.map((p) => p.id) },
      },
      select: { tenantProductId: true, tenantProductVariantId: true, id: true },
    });

    const publishedSet = new Set(
      published.map((p) => `${p.tenantProductId}:${p.tenantProductVariantId}`),
    );

    return {
      products: products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        variants: p.variants.map((v) => ({
          id: v.id,
          variantName: v.variantName,
          sku: v.sku,
          barcode: v.barcode,
          mrp: v.mrp != null ? Number(v.mrp) : null,
          sellingPrice: v.sellingPrice != null ? Number(v.sellingPrice) : null,
          published: publishedSet.has(`${p.id}:${v.id}`),
        })),
      })),
    };
  }

  private async validateDropshipFields(
    tenantId: string,
    dto: { fulfillmentType?: string; supplierId?: string | null },
  ) {
    if (dto.fulfillmentType !== 'DROPSHIP') return;
    if (!dto.supplierId) {
      throw new BadRequestException('Select a supplier for dropship products');
    }
    const supplier = await this.prisma.storeSupplier.findFirst({
      where: { id: dto.supplierId, tenantId, active: true },
    });
    if (!supplier) throw new BadRequestException('Supplier not found or inactive');
  }

  private async uniqueProductSlug(tenantId: string, base: string, excludeId?: string) {
    let slug = base || 'product';
    let n = 1;
    while (true) {
      const found = await this.prisma.storeProduct.findFirst({
        where: {
          tenantId,
          slug,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
      });
      if (!found) return slug;
      slug = `${base}-${n++}`;
    }
  }

  private async uniqueCategorySlug(tenantId: string, base: string, excludeId?: string) {
    let slug = base || 'category';
    let n = 1;
    while (true) {
      const found = await this.prisma.storeCategory.findFirst({
        where: {
          tenantId,
          slug,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
      });
      if (!found) return slug;
      slug = `${base}-${n++}`;
    }
  }
}
