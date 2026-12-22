import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  metaHashSha256,
  metaNormalizeEmail,
  metaNormalizePhone,
  metaPurchaseEventId,
} from '../utils/meta-capi.util';

const NISHCRAFTS_LEGACY_PIXEL = '1405728174822133';
const NISHCRAFTS_ADS_PIXEL = '1616560050078753';

@Injectable()
export class MetaConversionsService {
  private readonly logger = new Logger(MetaConversionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private resolvePixelId(raw: string | null | undefined): string | null {
    const id = (raw || '').trim();
    if (!id) return null;
    if (id === NISHCRAFTS_LEGACY_PIXEL) return NISHCRAFTS_ADS_PIXEL;
    return id;
  }

  /**
   * @param eventAt when the purchase happened; retries pass the order time so Meta credits the right
   * day (Meta only accepts events up to 7 days old).
   */
  async sendPurchaseForOrder(orderId: string, tenantId: string, eventAt?: Date): Promise<void> {
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: true },
    });
    if (!order) return;
    if (order.metaCapiSentAt) return;

    const isPurchase =
      order.paymentStatus === 'PAID' ||
      (order.paymentMethod === 'COD' &&
        order.status !== 'CANCELLED' &&
        (order.status === 'CONFIRMED' ||
          order.status === 'PROCESSING' ||
          order.status === 'SHIPPED' ||
          order.status === 'DELIVERED'));

    if (!isPurchase) return;

    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: {
        metaPixelId: true,
        metaAccessToken: true,
        customDomain: true,
        storeSlug: true,
      },
    });

    const pixelId =
      this.resolvePixelId(settings?.metaPixelId) ||
      this.resolvePixelId(this.config.get<string>('META_PIXEL_ID'));
    const accessToken =
      settings?.metaAccessToken?.trim() ||
      this.config.get<string>('META_CAPI_ACCESS_TOKEN')?.trim();

    if (!pixelId || !accessToken) {
      this.logger.warn(
        `Meta CAPI skipped for order ${order.orderNumber}: missing pixel or access token`,
      );
      return;
    }

    const eventId = metaPurchaseEventId(order.id);
    const eventTime = Math.floor(Math.min(Date.now(), (eventAt ?? new Date()).getTime()) / 1000);
    const domain = settings?.customDomain?.trim();
    const eventSourceUrl = domain
      ? `https://${domain}/track?orderNumber=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.customerEmail)}`
      : undefined;

    const userData: Record<string, string> = {};
    if (order.customerEmail) {
      userData.em = metaHashSha256(metaNormalizeEmail(order.customerEmail));
    }
    if (order.customerPhone) {
      userData.ph = metaHashSha256(metaNormalizePhone(order.customerPhone));
    }
    if (order.metaClientIp) userData.client_ip_address = order.metaClientIp;
    if (order.metaUserAgent) {
      userData.client_user_agent = order.metaUserAgent.slice(0, 500);
    }
    if (order.metaFbc) userData.fbc = order.metaFbc;
    if (order.metaFbp) userData.fbp = order.metaFbp;

    const contentIds = order.items
      .map((i) => i.productId)
      .filter(Boolean);

    const payload: Record<string, unknown> = {
      data: [
        {
          event_name: 'Purchase',
          event_time: eventTime,
          event_id: eventId,
          action_source: 'website',
          ...(eventSourceUrl ? { event_source_url: eventSourceUrl } : {}),
          user_data: userData,
          custom_data: {
            value: Number(order.total),
            currency: 'INR',
            content_ids: contentIds,
            content_type: 'product',
            order_id: order.orderNumber,
            num_items: order.items.reduce((s, i) => s + i.quantity, 0),
          },
        },
      ],
      access_token: accessToken,
    };

    const testCode = this.config.get<string>('META_TEST_EVENT_CODE')?.trim();
    if (testCode) {
      payload.test_event_code = testCode;
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v19.0/${pixelId}/events`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const body = (await res.json()) as {
        events_received?: number;
        error?: { message?: string; code?: number };
      };

      if (!res.ok || body.error) {
        this.logger.error(
          `Meta CAPI Purchase failed for ${order.orderNumber}: ${JSON.stringify(body)}`,
        );
        return;
      }

      await this.prisma.storeOrder.update({
        where: { id: order.id },
        data: { metaCapiSentAt: new Date() },
      });

      this.logger.log(
        `Meta CAPI Purchase sent for ${order.orderNumber} (events_received=${body.events_received ?? 1})`,
      );
    } catch (err) {
      this.logger.error(
        `Meta CAPI Purchase error for ${order.orderNumber}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
