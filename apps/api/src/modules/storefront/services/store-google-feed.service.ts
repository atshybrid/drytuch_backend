import { feedText } from '../utils/storefront.utils';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';

/** Google Merchant Center product feed (XML) — upload in GMC or schedule fetch. */
@Injectable()
export class StoreGoogleFeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async buildXmlBySlug(storeSlug: string) {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { storeSlug },
    });
    if (!settings) throw new NotFoundException('Store not found');

    const siteBase =
      (settings.customDomain
        ? `https://${settings.customDomain}`
        : null) ||
      this.config.get<string>('STORE_PUBLIC_URL') ||
      this.config.get<string>('NEXT_PUBLIC_SITE_URL') ||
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

    const items = products
      .map((p) => {
        const link = `${siteBase.replace(/\/$/, '')}/products/${p.slug}`;
        const image =
          p.image && p.image.startsWith('http')
            ? p.image
            : p.image
              ? `${siteBase.replace(/\/$/, '')}${p.image.startsWith('/') ? '' : '/'}${p.image}`
              : '';
        const availability = p.stock > 0 ? 'in_stock' : 'out_of_stock';
        const price = `${Number(p.price).toFixed(2)} ${currency}`;
        // Product name (not the 70-char meta title): Google allows 150 chars, no emoji or markdown.
        const title = this.escapeXml(feedText(p.name || p.metaTitle, 150));
        const description = this.escapeXml(
          feedText(p.description || p.metaDescription || p.name, 5000),
        );

        return `
    <item>
      <g:id>${this.escapeXml(p.sku || p.id)}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${this.escapeXml(link)}</g:link>
      ${image ? `<g:image_link>${this.escapeXml(image)}</g:image_link>` : ''}
      <g:availability>${availability}</g:availability>
      <g:condition>new</g:condition>
      <g:price>${price}</g:price>
      <g:brand>${this.escapeXml(p.brand || brand)}</g:brand>
      ${p.gtin ? `<g:gtin>${this.escapeXml(p.gtin)}</g:gtin>` : ''}
      ${p.mpn ? `<g:mpn>${this.escapeXml(p.mpn)}</g:mpn>` : !p.gtin ? `<g:identifier_exists>no</g:identifier_exists>` : ''}
      ${p.googleProductCategory ? `<g:google_product_category>${this.escapeXml(p.googleProductCategory)}</g:google_product_category>` : ''}
      <g:product_type>${this.escapeXml(p.category.name)}</g:product_type>
    </item>`;
      })
      .join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${this.escapeXml(settings.storeName)} Products</title>
    <link>${this.escapeXml(siteBase)}</link>
    <description>${this.escapeXml(settings.metaDescription || settings.storeName)}</description>
    ${items}
  </channel>
</rss>`;
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
