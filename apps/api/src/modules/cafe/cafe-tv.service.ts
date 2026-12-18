import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export type CafeTvPayload = {
  tokens: Array<{ tokenNo?: string | null; status?: string }>;
  deliveryQueue?: Array<{
    id: string;
    tokenNo?: string | null;
    customerName?: string | null;
    deliveryStatus: string;
    location?: string | null;
  }>;
};

@Injectable()
export class CafeTvService {
  constructor(private readonly prisma: PrismaService) {}

  async buildPayload(tenantId: string): Promise<CafeTvPayload> {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const [tokenOrders, deliveryOrders] = await Promise.all([
      this.prisma.cafeOrder.findMany({
        where: {
          tenantId,
          tokenNo: { not: null },
          status: { in: ['KOT_SENT', 'PREPARING', 'READY'] },
          createdAt: { gte: today },
        },
        select: { tokenNo: true, status: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.cafeOrder.findMany({
        where: {
          tenantId,
          orderType: 'DELIVERY',
          deliveryStatus: { in: ['PENDING', 'OUT_FOR_DELIVERY'] },
          createdAt: { gte: today },
        },
        include: { deliveryLocation: true },
        orderBy: { createdAt: 'asc' },
        take: 20,
      }),
    ]);

    return {
      tokens: tokenOrders,
      deliveryQueue: deliveryOrders.map((o) => ({
        id: o.id,
        tokenNo: o.tokenNo,
        customerName: o.customerName,
        deliveryStatus: o.deliveryStatus,
        location: o.deliveryLocation
          ? [o.deliveryLocation.building, o.deliveryLocation.floor, o.deliveryLocation.name]
              .filter(Boolean)
              .join(' · ')
          : o.deliveryNote,
      })),
    };
  }

  async payloadForSlug(slug: string): Promise<CafeTvPayload | null> {
    const settings = await this.prisma.cafeSettings.findFirst({ where: { slug } });
    if (!settings) return null;
    return this.buildPayload(settings.tenantId);
  }

  async slugForTenant(tenantId: string) {
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    return settings?.slug ?? null;
  }
}
