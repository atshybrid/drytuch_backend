import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { monthlyRentOnly } from './workspace-billing.util';

/** Google Merchant / Ads product feed for vacant workspace units. */
@Injectable()
export class WorkspaceVacantFeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private siteBase(settings: { customDomain?: string | null; slug: string }) {
    if (settings.customDomain) return `https://${settings.customDomain}`;
    const fallback =
      this.config.get<string>('WORKSPACE_PUBLIC_URL') ||
      this.config.get<string>('NEXT_PUBLIC_SITE_URL');
    if (fallback) return fallback.replace(/\/$/, '');
    return `https://${settings.slug}.gumasta.amoghnya.in`;
  }

  async buildGoogleXmlBySlug(slug: string) {
    const settings = await this.prisma.workspaceSettings.findFirst({
      where: { OR: [{ slug }, { customDomain: slug }] },
    });
    if (!settings) throw new NotFoundException('Workspace not found');

    const siteBase = this.siteBase(settings);
    const units = await this.prisma.workspaceUnit.findMany({
      where: {
        tenantId: settings.tenantId,
        status: 'VACANT',
        deletedAt: null,
        isActive: true,
      },
      include: { building: { select: { name: true, city: true } } },
      orderBy: [{ sortOrder: 'asc' }, { unitNo: 'asc' }],
      take: 50,
    });

    const brand = settings.propertyName;
    const currency = 'INR';

    const items = units
      .map((u) => {
        const rent = monthlyRentOnly(u);
        const link = `${siteBase}/rent/${settings.slug}#unit-${encodeURIComponent(u.unitNo)}`;
        const images = Array.isArray(u.images) ? (u.images as string[]) : [];
        const image = images[0]
          ? images[0].startsWith('http')
            ? images[0]
            : `${siteBase}${images[0].startsWith('/') ? '' : '/'}${images[0]}`
          : settings.logoUrl || '';
        const title = this.escapeXml(
          `${brand} — Unit ${u.unitNo} · ${Number(u.areaSft)} SFT · ${u.building.city ?? ''}`.trim(),
        );
        const description = this.escapeXml(
          `${u.unitType.replace(/_/g, ' ')} at ${u.building.name}. ${Number(u.areaSft)} SFT. Est. rent ₹${rent}/mo.`,
        );

        return `
    <item>
      <g:id>${this.escapeXml(`ws-${u.id}`)}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${this.escapeXml(link)}</g:link>
      ${image ? `<g:image_link>${this.escapeXml(image.startsWith('http') ? image : `${siteBase}${image}`)}</g:image_link>` : ''}
      <g:availability>in_stock</g:availability>
      <g:price>${rent.toFixed(2)} ${currency}</g:price>
      <g:brand>${this.escapeXml(brand)}</g:brand>
      <g:condition>new</g:condition>
      <g:google_product_category>Office Space</g:google_product_category>
    </item>`;
      })
      .join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${this.escapeXml(brand)} — Vacant units</title>
    <link>${this.escapeXml(`${siteBase}/rent/${settings.slug}`)}</link>
    <description>Vacant office units for lease</description>${items}
  </channel>
</rss>`;
  }

  async buildMetaCsvBySlug(slug: string) {
    const settings = await this.prisma.workspaceSettings.findFirst({
      where: { OR: [{ slug }, { customDomain: slug }] },
    });
    if (!settings) throw new NotFoundException('Workspace not found');

    const siteBase = this.siteBase(settings);
    const units = await this.prisma.workspaceUnit.findMany({
      where: {
        tenantId: settings.tenantId,
        status: 'VACANT',
        deletedAt: null,
        isActive: true,
      },
      include: { building: { select: { name: true, city: true } } },
      orderBy: [{ sortOrder: 'asc' }, { unitNo: 'asc' }],
      take: 50,
    });

    const header =
      'id,title,description,availability,condition,price,link,image_link,brand';
    const rows = units.map((u) => {
      const rent = monthlyRentOnly(u);
      const link = `${siteBase}/rent/${settings.slug}#unit-${encodeURIComponent(u.unitNo)}`;
      const images = Array.isArray(u.images) ? (u.images as string[]) : [];
      const image = images[0]
        ? images[0].startsWith('http')
          ? images[0]
          : `${siteBase}${images[0].startsWith('/') ? '' : '/'}${images[0]}`
        : settings.logoUrl || '';
      const title = `${settings.propertyName} Unit ${u.unitNo} ${Number(u.areaSft)} SFT`;
      const description = `${u.unitType.replace(/_/g, ' ')} at ${u.building.name}`;
      return [
        `ws-${u.id}`,
        this.csv(title),
        this.csv(description),
        'in stock',
        'new',
        `${rent.toFixed(2)} INR`,
        link,
        image.startsWith('http') ? image : `${siteBase}${image}`,
        settings.propertyName,
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  private escapeXml(s: string) {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  private csv(s: string) {
    const v = s.replace(/"/g, '""');
    return `"${v}"`;
  }
}
