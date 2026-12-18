import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import type { WhatsAppTemplateKey } from '../../whatsapp/whatsapp.templates';
import { formatOrderItemsLine, storeCheckoutPayUrl } from '../utils/store-whatsapp-lines';

type OrderNotify = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  total: unknown;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  codPrepaidAmount?: unknown;
  items?: Array<{ name: string; quantity: number }>;
};

@Injectable()
export class StoreOrderWhatsAppService {
  private readonly log = new Logger(StoreOrderWhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  async notify(
    tenantId: string,
    order: OrderNotify,
    event:
      | 'confirm'
      | 'shipped'
      | 'delivered'
      | 'checkout_pending'
      | 'cod_collected'
      | 'refund',
  ): Promise<void> {
    const creds = await this.whatsapp.resolveStoreCreds(tenantId);
    if (!creds) return;
    const store = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
    });
    const storeName = store?.brandName || store?.storeName || 'Store';
    const firstName = (order.customerName || 'there').split(' ')[0];
    const total = String(Math.round(Number(order.total)));

    let key: WhatsAppTemplateKey;
    let params: string[];
    let fallback: string;

    switch (event) {
      case 'confirm':
        key = 'order_confirm';
        params = [firstName, order.orderNumber, storeName, total];
        fallback = `Hi ${firstName}, your order ${order.orderNumber} at ${storeName} is confirmed. Total: INR ${total}. We will notify you when it ships.`;
        break;
      case 'shipped': {
        const tracking =
          order.trackingUrl ||
          order.trackingNumber ||
          'Track on our store website';
        key = 'order_shipped';
        params = [firstName, order.orderNumber, storeName, String(tracking).slice(0, 200)];
        fallback = `Hi ${firstName}, your order ${order.orderNumber} from ${storeName} has shipped. Tracking: ${tracking}.`;
        break;
      }
      case 'delivered':
        key = 'order_delivered';
        params = [firstName, order.orderNumber, storeName];
        fallback = `Hi ${firstName}, your order ${order.orderNumber} from ${storeName} was delivered. Thank you for shopping with us!`;
        break;
      case 'checkout_pending': {
        const itemsLine = formatOrderItemsLine(order.items ?? []);
        const payUrl =
          store && order.customerEmail
            ? storeCheckoutPayUrl(store, {
                orderNumber: order.orderNumber,
                customerEmail: order.customerEmail,
              })
            : store?.customDomain
              ? `https://${store.customDomain}`
              : `https://${store?.storeSlug ?? 'store'}.gumasta.amoghnya.in`;
        key = 'order_checkout_pending';
        params = [firstName, order.orderNumber, storeName, itemsLine, total, payUrl];
        fallback = [
          `Hi ${firstName}, your order ${order.orderNumber} at ${storeName} is awaiting payment.`,
          `Items: ${itemsLine}`,
          `Total: INR ${total}`,
          `Pay / track: ${payUrl}`,
          'Reply HELP if you need help.',
        ].join('\n');
        break;
      }
      case 'cod_collected': {
        const collected = String(
          Math.round(Number(order.total) - Number(order.codPrepaidAmount ?? 0)),
        );
        key = 'order_cod_collected';
        params = [firstName, order.orderNumber, storeName, collected];
        fallback = `Hi ${firstName}, we received INR ${collected} for your COD order ${order.orderNumber} at ${storeName}. Thank you!`;
        break;
      }
      case 'refund':
        key = 'order_refund';
        params = [firstName, order.orderNumber, storeName, total];
        fallback = `Hi ${firstName}, refund for order ${order.orderNumber} at ${storeName} is processed. Amount: INR ${total}. It may take 5-7 business days.`;
        break;
      default:
        return;
    }

    try {
      await this.whatsapp.sendTemplateMessage({
        creds,
        to: order.customerPhone,
        key,
        params,
        fallbackText: fallback,
      });
    } catch (e) {
      this.log.warn(
        `WA ${event} ${order.orderNumber}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
}
