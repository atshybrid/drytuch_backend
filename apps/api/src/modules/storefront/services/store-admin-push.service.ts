import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import webpush from 'web-push';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StoreStaffWhatsAppService } from './store-staff-whatsapp.service';

type PushPayload = {
  title: string;
  body: string;
  url?: string;
};

@Injectable()
export class StoreAdminPushService {
  private readonly logger = new Logger(StoreAdminPushService.name);
  private configured = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly staffWhatsApp: StoreStaffWhatsAppService,
  ) {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY')?.trim();
    const privateKey = this.config.get<string>('VAPID_PRIVATE_KEY')?.trim();
    const subject =
      this.config.get<string>('VAPID_SUBJECT')?.trim() || 'mailto:support@gumasta.amoghnya.in';
    if (publicKey && privateKey) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.configured = true;
    }
  }

  getPublicKey(): string | null {
    return this.config.get<string>('VAPID_PUBLIC_KEY')?.trim() || null;
  }

  async saveSubscription(
    tenantId: string,
    sub: { endpoint: string; keys: { p256dh: string; auth: string } },
    userAgent?: string,
  ) {
    await this.prisma.storeAdminPushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: {
        tenantId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        userAgent: userAgent?.slice(0, 500) ?? null,
      },
      update: {
        tenantId,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        userAgent: userAgent?.slice(0, 500) ?? null,
      },
    });
    return { ok: true };
  }

  async removeSubscription(endpoint: string) {
    await this.prisma.storeAdminPushSubscription.deleteMany({ where: { endpoint } });
    return { ok: true };
  }

  async notifyTenant(tenantId: string, payload: PushPayload) {
    if (!this.configured) return;
    const subs = await this.prisma.storeAdminPushSubscription.findMany({
      where: { tenantId },
    });
    if (!subs.length) return;

    const body = JSON.stringify(payload);
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body,
        );
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await this.prisma.storeAdminPushSubscription.delete({
            where: { endpoint: sub.endpoint },
          }).catch(() => undefined);
        }
        this.logger.warn(`push failed: ${String(e)}`);
      }
    }
  }

  async notifyNewOrder(
    tenantId: string,
    order: {
      orderNumber: string;
      customerName: string;
      total: unknown;
      paymentStatus: string;
      paymentMethod?: string;
      status?: string;
      codPrepayRequired?: unknown;
      codPrepaidAmount?: unknown;
      items?: Array<{ name: string; quantity: number }>;
    },
  ) {
    const paid = order.paymentStatus === 'PAID';
    const prepayDue =
      order.paymentMethod === 'COD' &&
      Number(order.codPrepayRequired ?? 0) > Number(order.codPrepaidAmount ?? 0);
    await this.notifyTenant(tenantId, {
      title: prepayDue
        ? `COD prepay due · ${order.orderNumber}`
        : paid
          ? `Payment received · ${order.orderNumber}`
          : `New order · ${order.orderNumber}`,
      body: prepayDue
        ? `${order.customerName} · collect ₹${Math.round(Number(order.codPrepayRequired))} prepay`
        : `${order.customerName} · ₹${Math.round(Number(order.total))} · ${paid ? 'Paid' : 'Unpaid'}`,
      url: '/admin/orders',
    });
    void this.staffWhatsApp.onNewOrder(tenantId, order).catch((e) => {
      this.logger.warn(`staff WhatsApp alert: ${String(e)}`);
    });
  }
}
