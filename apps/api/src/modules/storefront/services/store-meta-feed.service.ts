import { feedText } from '../utils/storefront.utils';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';

/**
 * Meta Commerce Manager catalog feed (CSV).
 * Commerce Manager → Catalog → Data sources → Scheduled fetch.
 * Also works for Instagram Shopping / Facebook Shop.
 */
@Injectable()
export class StoreMetaFeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async buildCsvBySlug(storeSlug: string) {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { storeSlug },
    });
    if (!settings) throw new NotFoundException('Store not found');

    const siteBase =
      (settings.customDomain
        ? `https://${settings.customDomain}`
        : null) ||
      this.config.get<string>('STORE_PUBLIC_URL') ||
      (storeSlug === 'drytuch'
        ? 'https://drytuch.com'
        : `https://${storeSlug}.gumasta.amoghnya.in`);

    const products = await this.prisma.storeProduct.findMany({
      where: { tenantId: settings.tenantId, active: true },
      include: { category: { select: { name: true } } },
      orderBy: { name: 'asc' },
    });

    const brand = settings.brandName || settings.storeName;
    const currency = settings.currency || 'INR';

    const header = [
      'id',
      'title',
      'description',
      'availability',
      'condition',
      'price',
      'link',
      'image_link',
      'brand',
      'google_product_category',
      'product_type',
    ].join(',');

    const rows = products.map((p) => {
      const link = `${siteBase.replace(/\/$/, '')}/products/${p.slug}`;
      const image =
        p.image && p.image.startsWith('http')
          ? p.image
          : p.image
            ? `${siteBase.replace(/\/$/, '')}${p.image.startsWith('/') ? '' : '/'}${p.image}`
            : '';
      const availability = p.stock > 0 ? 'in stock' : 'out of stock';
      const price = `${Number(p.price).toFixed(2)} ${currency}`;

      return [
        this.csv(p.id),
        this.csv(feedText(p.name || p.metaTitle, 150)),
        this.csv(feedText(p.description || p.metaDescription || p.name, 5000)),
        this.csv(availability),
        this.csv('new'),
        this.csv(price),
        this.csv(link),
        this.csv(image),
        this.csv(p.brand || brand),
        this.csv(p.googleProductCategory || 'Home & Garden > Decor'),
        this.csv(p.category.name),
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  private csv(value: string): string {
    const v = value ?? '';
    if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  }
}
