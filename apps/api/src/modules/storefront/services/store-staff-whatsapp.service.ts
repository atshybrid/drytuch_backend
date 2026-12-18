import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import { formatOrderItemsLine } from '../utils/store-whatsapp-lines';
import { isFulfillmentPaid } from '../utils/store-order-queues';
import { normalizeWhatsAppPhone } from '../../salon/salon-billing.util';
import { WhatsAppClient } from '../../whatsapp/whatsapp.client';
import { staffOrderActionHint, staffPaymentLabel } from '../utils/store-whatsapp-staff-format';
import type { StoreOrderStatus, StorePaymentMethod, StorePaymentStatus } from '@prisma/client';
import { StoreAdminDeskSnapshotService } from './store-admin-desk-snapshot.service';
import type { AuthenticatedUser } from '@gumasta/types';

const OPS_ROLES = ['TENANT_ADMIN', 'STORE_OPERATIONS'];
const PACK_ROLES = ['TENANT_ADMIN', 'STORE_OPERATIONS', 'FULFILLMENT'];

type NewOrderAlert = {
  orderNumber: string;
  customerName: string;
  total: unknown;
  paymentStatus: StorePaymentStatus | string;
  paymentMethod?: StorePaymentMethod | string;
  status?: StoreOrderStatus | string;
  codPrepayRequired?: unknown;
  codPrepaidAmount?: unknown;
  items?: Array<{ name: string; quantity: number }>;
};

@Injectable()
export class StoreStaffWhatsAppService {
  private readonly log = new Logger(StoreStaffWhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsAppService,
    private readonly desk: StoreAdminDeskSnapshotService,
    private readonly waClient: WhatsAppClient,
  ) {}

  enabled(): boolean {
    if (this.config.get<string>('WHATSAPP_STAFF_ALERTS_ENABLED') === 'false') return false;
    return this.config.get<string>('WHATSAPP_ENABLED') !== 'false';
  }

  async onNewOrder(tenantId: string, order: NewOrderAlert): Promise<void> {
    if (!this.enabled()) return;
    const store = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: { storeName: true, whatsappEnabled: true },
    });
    if (!store?.whatsappEnabled) return;

    const creds = await this.whatsapp.resolveStoreCreds(tenantId);
    if (!creds) return;

    const storeName = store.storeName;
    const total = String(Math.round(Number(order.total)));
    const paid = order.paymentStatus === 'PAID';
    const partial = order.paymentStatus === 'PARTIAL';
    const payLine = staffPaymentLabel({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      status: String(order.status ?? 'PENDING'),
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod ?? 'ONLINE',
      total: order.total,
      codPrepayRequired: order.codPrepayRequired,
      codPrepaidAmount: order.codPrepaidAmount,
      createdAt: new Date(),
    });
    const action = staffOrderActionHint({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      status: String(order.status ?? 'PENDING'),
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod ?? 'ONLINE',
      total: order.total,
      codPrepayRequired: order.codPrepayRequired,
      codPrepaidAmount: order.codPrepaidAmount,
      createdAt: new Date(),
    });

    const opsPhones = await this.staffPhones(tenantId, OPS_ROLES);
    for (const { firstName, phone } of opsPhones) {
      const fallback = [
        `New order · ${storeName}`,
        `${order.orderNumber} · ${order.customerName}`,
        `${payLine} · ₹${total}`,
        action,
        'Reply HI or tap buttons in chat.',
      ].join('\n');
      try {
        await this.whatsapp.sendTemplateMessage({
          creds,
          to: phone,
          key: 'staff_new_order',
          params: [
            firstName,
            order.orderNumber,
            storeName,
            order.customerName.slice(0, 40),
            total,
            payLine.slice(0, 40),
            action.slice(0, 120),
          ],
          fallbackText: fallback,
        });
      } catch (e) {
        this.log.warn(`staff new order → ${phone}: ${String(e)}`);
      }
      void this.sendStaffNotifyButtons(creds, phone, order.orderNumber, payLine).catch((e) =>
        this.log.warn(`staff order buttons → ${phone}: ${String(e)}`),
      );
    }

    const packable =
      paid ||
      partial ||
      isFulfillmentPaid({
        status: (order.status as StoreOrderStatus) ?? 'PENDING',
        paymentStatus: order.paymentStatus as StorePaymentStatus,
        paymentMethod: (order.paymentMethod as StorePaymentMethod) ?? 'ONLINE',
      });

    if (!packable) return;

    const itemsLine = formatOrderItemsLine(order.items ?? [], 120);
    const packPhones = await this.staffPhones(tenantId, PACK_ROLES);
    for (const { firstName, phone } of packPhones) {
      const fallback = [
        `Hi ${firstName}, pack order ${order.orderNumber} at ${storeName}.`,
        `Items: ${itemsLine}`,
        `Total ₹${total}. Reply DESK for pack queue.`,
      ].join('\n');
      try {
        await this.whatsapp.sendTemplateMessage({
          creds,
          to: phone,
          key: 'staff_pack_ready',
          params: [firstName, order.orderNumber, storeName, itemsLine, total],
          fallbackText: fallback,
        });
      } catch (e) {
        this.log.warn(`staff pack → ${phone}: ${String(e)}`);
      }
    }
  }

  /** Push pending-order list to all store admin / ops / packer WhatsApp numbers. */
  async broadcastPendingOrderList(tenantId: string): Promise<{ sent: number; skipped: number }> {
    if (!this.enabled()) return { sent: 0, skipped: 0 };
    const store = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: { whatsappEnabled: true },
    });
    if (!store?.whatsappEnabled) return { sent: 0, skipped: 0 };

    const creds = await this.whatsapp.resolveStoreCreds(tenantId);
    if (!creds) return { sent: 0, skipped: 0 };

    const users = await this.prisma.user.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        deletedAt: null,
        mobile: { not: null },
        userRoles: {
          some: {
            role: {
              code: { in: ['TENANT_ADMIN', 'STORE_OPERATIONS', 'FULFILLMENT'] },
              status: 'ACTIVE',
            },
          },
        },
      },
      include: { userRoles: { include: { role: true } } },
    });

    let sent = 0;
    let skipped = 0;
    const seen = new Set<string>();

    for (const u of users) {
      const m = u.mobile?.replace(/\D/g, '') ?? '';
      const last10 = m.length >= 10 ? m.slice(-10) : m;
      if (!last10 || seen.has(last10)) {
        skipped++;
        continue;
      }
      seen.add(last10);
      const roles = u.userRoles.map((ur) => ({
        id: ur.role.id,
        code: ur.role.code,
        name: ur.role.name,
      }));
      const deskUser: AuthenticatedUser = {
        id: u.id,
        email: u.email,
        userType: 'TENANT',
        userTypeLabel: 'Tenant',
        firstName: u.firstName,
        lastName: u.lastName,
        fullName: `${u.firstName} ${u.lastName}`.trim(),
        tenantId,
        permissions: [],
        roles,
      };
      const lines = await this.desk.buildPendingOrdersWhatsApp(tenantId, deskUser);
      const to = normalizeWhatsAppPhone(u.mobile!);
      try {
        await this.whatsapp.sendTextMessage({ creds, to, text: lines.join('\n') });
        sent++;
      } catch (e) {
        this.log.warn(`pending broadcast → ${to}: ${String(e)}`);
        skipped++;
      }
    }
    return { sent, skipped };
  }

  private async staffPhones(
    tenantId: string,
    roleCodes: string[],
  ): Promise<Array<{ firstName: string; phone: string }>> {
    const users = await this.prisma.user.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        deletedAt: null,
        mobile: { not: null },
        userRoles: {
          some: { role: { code: { in: roleCodes }, status: 'ACTIVE' } },
        },
      },
      select: { firstName: true, mobile: true },
    });
    const seen = new Set<string>();
    const out: Array<{ firstName: string; phone: string }> = [];
    for (const u of users) {
      const m = u.mobile?.replace(/\D/g, '') ?? '';
      const last10 = m.length >= 10 ? m.slice(-10) : m;
      if (!last10 || seen.has(last10)) continue;
      seen.add(last10);
      out.push({
        firstName: (u.firstName || 'Team').split(' ')[0]!,
        phone: normalizeWhatsAppPhone(u.mobile!),
      });
    }
    return out;
  }

  private async sendStaffNotifyButtons(
    creds: NonNullable<Awaited<ReturnType<WhatsAppService['resolveStoreCreds']>>>,
    to: string,
    orderNumber: string,
    payLine: string,
  ) {
    const body = `Order ${orderNumber}\n${payLine}`.slice(0, 1024);
    await this.waClient.sendReplyButtons(creds, to, body, [
      { id: 'staff_orders', title: 'All pending' },
      { id: 'staff_unpaid', title: 'Unpaid / COD' },
      { id: 'staff_pick', title: 'Pick order' },
    ]);
  }
}
