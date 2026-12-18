import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  normalizeWhatsAppPhone,
  whatsappPhonesMatch,
} from '../../salon/salon-billing.util';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import { WhatsAppClient } from '../../whatsapp/whatsapp.client';
import { StoreAdminDeskSnapshotService } from './store-admin-desk-snapshot.service';
import type { AuthenticatedUser } from '@gumasta/types';

type InboundTextMessage = {
  from: string;
  text: string;
  phoneNumberId: string;
  messageId?: string;
};

type StaffCreds = NonNullable<Awaited<ReturnType<WhatsAppService['resolveStoreCreds']>>>;

@Injectable()
export class WhatsAppEcomInboundService {
  private readonly log = new Logger(WhatsAppEcomInboundService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsAppService,
    private readonly client: WhatsAppClient,
    private readonly desk: StoreAdminDeskSnapshotService,
  ) {}

  enabled(): boolean {
    const flag = this.config.get<string>('WHATSAPP_ECOM_BOT_ENABLED');
    if (flag === 'false' || flag === '0') return false;
    return this.config.get<string>('WHATSAPP_ENABLED') !== 'false';
  }

  async handleText(msg: InboundTextMessage): Promise<void> {
    if (!this.enabled()) return;

    const ctx = await this.resolveContext(msg.phoneNumberId, msg.from);
    if (!ctx) {
      this.log.debug(`No store context for phone_number_id=${msg.phoneNumberId}`);
      return;
    }

    const creds = await this.whatsapp.resolveStoreCreds(ctx.tenantId);
    if (!creds) return;

    const raw = msg.text.trim();
    const upper = raw.toUpperCase();
    const from = normalizeWhatsAppPhone(msg.from);

    const staff = await this.findStaffUser(ctx.tenantId, from, msg.from);
    if (staff) {
      await this.handleStaffText(creds, from, upper, raw, ctx.tenantId, ctx.storeName, staff);
      return;
    }

    await this.handleCustomerText(creds, from, upper, raw, ctx.tenantId, ctx.storeName);
  }

  /** Registered store staff (admin / ops / packer) — never show shopper track menu. */
  private async handleStaffText(
    creds: StaffCreds,
    to: string,
    upper: string,
    raw: string,
    tenantId: string,
    storeName: string,
    staff: AuthenticatedUser,
  ) {
    const handled = await this.handleStaffCommand(
      creds,
      to,
      upper,
      tenantId,
      storeName,
      staff,
    );
    if (handled) return;

    if (upper === 'TRACK' || upper === 'STATUS') {
      await this.sendStaffHome(creds, to, tenantId, storeName, staff);
      return;
    }

    const looksLikeOrderRef =
      /^[A-Z]{2,}-\d+/i.test(raw) || /^NC-/i.test(raw) || /^#\d/.test(raw);
    if (looksLikeOrderRef) {
      const ref = raw.replace(/^#/, '').trim();
      const detail = await this.desk.formatStaffOrderDetail(tenantId, ref);
      if (detail) {
        await this.whatsapp.sendTextMessage({ creds, to, text: detail });
        await this.sendStaffActionButtons(creds, to);
        return;
      }
    }

    await this.sendStaffHome(creds, to, tenantId, storeName, staff);
  }

  private async handleCustomerText(
    creds: StaffCreds,
    to: string,
    upper: string,
    raw: string,
    tenantId: string,
    storeName: string,
  ) {
    if (upper === 'MENU' || upper === 'HI' || upper === 'HELLO' || upper === 'START') {
      await this.sendCustomerMenu(creds, to, storeName);
      return;
    }

    let orderRef: string | undefined;
    const trackWithRef = upper.match(/^TRACK\s+(.+)$/i);
    const orderWithRef = upper.match(/^ORDER\s+(.+)$/i);
    if (trackWithRef?.[1]) orderRef = trackWithRef[1].trim();
    else if (orderWithRef?.[1]) orderRef = orderWithRef[1].trim();
    else if (/^[A-Z]{2,}-\d[\w-]*$/i.test(raw)) orderRef = raw.trim();

    if (orderRef) {
      const reply = await this.trackOrder(tenantId, to, orderRef, storeName);
      await this.whatsapp.sendTextMessage({ creds, to, text: reply });
      return;
    }

    if (upper === 'TRACK' || upper === 'STATUS') {
      const reply = await this.trackLatest(tenantId, to, storeName);
      await this.whatsapp.sendTextMessage({ creds, to, text: reply });
      return;
    }

    if (upper === 'HELP') {
      await this.whatsapp.sendTextMessage({
        creds,
        to,
        text: [
          `${storeName} on WhatsApp`,
          '• TRACK — your latest order',
          '• TRACK NC-12345 — order by number',
          '• HELP — this message',
        ].join('\n'),
      });
      return;
    }

    await this.sendCustomerMenu(creds, to, storeName, raw.slice(0, 80));
  }

  private async handleStaffCommand(
    creds: StaffCreds,
    to: string,
    upper: string,
    tenantId: string,
    storeName: string,
    staff: AuthenticatedUser,
  ): Promise<boolean> {
    if (upper === 'ORDERS' || upper === 'ORDER' || upper === 'PENDING' || upper === 'LIST') {
      const lines = await this.desk.buildPendingOrdersWhatsApp(tenantId, staff);
      await this.whatsapp.sendTextMessage({ creds, to, text: lines.join('\n') });
      await this.sendStaffActionButtons(creds, to);
      return true;
    }
    if (upper === 'UNPAID' || upper === 'PAYMENT' || upper === 'COD') {
      const filter = upper === 'COD' ? 'cod' : 'unpaid';
      await this.sendStaffOrderList(creds, to, tenantId, staff, filter);
      return true;
    }
    if (upper === 'PACK' || upper === 'SHIP') {
      await this.sendStaffOrderList(creds, to, tenantId, staff, 'pack');
      return true;
    }
    if (upper === 'PICK' || upper === 'SELECT') {
      await this.sendStaffOrderList(creds, to, tenantId, staff, 'all');
      return true;
    }
    if (
      upper === 'DESK' ||
      upper === 'MENU' ||
      upper === 'STAFF' ||
      upper === 'HI' ||
      upper === 'HELLO' ||
      upper === 'START' ||
      upper === 'HELP'
    ) {
      await this.sendStaffHome(creds, to, tenantId, storeName, staff);
      return true;
    }
    return false;
  }

  private async sendStaffHome(
    creds: StaffCreds,
    to: string,
    tenantId: string,
    storeName: string,
    staff: AuthenticatedUser,
  ) {
    const snap = await this.desk.build(tenantId, staff);
    const name = (staff.firstName || 'Team').split(' ')[0] ?? 'Team';
    const body = [`Hi ${name}! ${storeName} order manager`, '', ...snap.whatsappLines].join('\n');
    try {
      await this.client.sendReplyButtons(creds, to, body.slice(0, 1024), [
        { id: 'staff_orders', title: 'All pending' },
        { id: 'staff_unpaid', title: 'Unpaid / COD' },
        { id: 'staff_pick', title: 'Pick order' },
      ]);
    } catch (e) {
      this.log.warn(`staff buttons failed: ${String(e)}`);
      await this.whatsapp.sendTextMessage({ creds, to, text: body });
    }
  }

  private async sendStaffActionButtons(creds: StaffCreds, to: string) {
    try {
      await this.client.sendReplyButtons(creds, to, 'Quick filters:', [
        { id: 'staff_unpaid', title: 'Unpaid / COD' },
        { id: 'staff_pack', title: 'Pack & ship' },
        { id: 'staff_pick', title: 'Pick order' },
      ]);
    } catch {
      /* optional */
    }
  }

  private async sendStaffOrderList(
    creds: StaffCreds,
    to: string,
    tenantId: string,
    staff: AuthenticatedUser,
    filter: 'all' | 'unpaid' | 'pack' | 'cod',
  ) {
    const picker = await this.desk.buildStaffOrderPicker(tenantId, staff, filter);
    if (!picker.sections.length) {
      await this.whatsapp.sendTextMessage({ creds, to, text: picker.bodyText });
      return;
    }
    try {
      await this.client.sendList(creds, to, picker.bodyText, 'Pick order', picker.sections);
    } catch (e) {
      this.log.warn(`staff list failed: ${String(e)}`);
      const lines = await this.desk.buildPendingOrdersWhatsApp(tenantId, staff, 8);
      await this.whatsapp.sendTextMessage({ creds, to, text: lines.join('\n') });
    }
  }

  private async sendCustomerMenu(creds: StaffCreds, to: string, storeName: string, note?: string) {
    const body = [
      note ? `You said: ${note}` : `Hi! ${storeName} here.`,
      '',
      'Shopper menu — track your purchase:',
      'Reply TRACK or tap below.',
    ].join('\n');

    try {
      await this.client.sendReplyButtons(creds, to, body, [
        { id: 'cust_track', title: 'Track order' },
        { id: 'cust_help', title: 'Help' },
      ]);
    } catch (e) {
      this.log.warn(`Interactive menu failed, using text: ${String(e)}`);
      await this.whatsapp.sendTextMessage({ creds, to, text: body });
    }
  }

  async handleButton(from: string, phoneNumberId: string, buttonId: string): Promise<void> {
    if (!this.enabled()) return;
    const ctx = await this.resolveContext(phoneNumberId, from);
    if (!ctx) return;
    const creds = await this.whatsapp.resolveStoreCreds(ctx.tenantId);
    if (!creds) return;
    const to = normalizeWhatsAppPhone(from);
    const staff = await this.findStaffUser(ctx.tenantId, to, from);

    if (staff && buttonId === 'staff_orders') {
      await this.handleStaffCommand(creds, to, 'ORDERS', ctx.tenantId, ctx.storeName, staff);
      return;
    }
    if (staff && buttonId === 'staff_unpaid') {
      await this.handleStaffCommand(creds, to, 'UNPAID', ctx.tenantId, ctx.storeName, staff);
      return;
    }
    if (staff && buttonId === 'staff_pack') {
      await this.handleStaffCommand(creds, to, 'PACK', ctx.tenantId, ctx.storeName, staff);
      return;
    }
    if (staff && buttonId === 'staff_pick') {
      await this.handleStaffCommand(creds, to, 'PICK', ctx.tenantId, ctx.storeName, staff);
      return;
    }
    if ((buttonId === 'track' || buttonId === 'cust_track') && staff) {
      await this.sendStaffHome(creds, to, ctx.tenantId, ctx.storeName, staff);
      return;
    }
    if (buttonId === 'track' || buttonId === 'cust_track') {
      const text = await this.trackLatest(ctx.tenantId, to, ctx.storeName);
      await this.whatsapp.sendTextMessage({ creds, to, text });
      return;
    }
    if ((buttonId === 'help' || buttonId === 'cust_help') && staff) {
      await this.sendStaffHome(creds, to, ctx.tenantId, ctx.storeName, staff);
      return;
    }
    if (buttonId === 'help' || buttonId === 'cust_help') {
      await this.handleCustomerText(creds, to, 'HELP', 'HELP', ctx.tenantId, ctx.storeName);
    }
  }

  async handleListReply(from: string, phoneNumberId: string, rowId: string): Promise<void> {
    if (!this.enabled()) return;
    const ctx = await this.resolveContext(phoneNumberId, from);
    if (!ctx) return;
    const creds = await this.whatsapp.resolveStoreCreds(ctx.tenantId);
    if (!creds) return;
    const to = normalizeWhatsAppPhone(from);
    const staff = await this.findStaffUser(ctx.tenantId, to, from);
    if (!staff) return;

    const m = rowId.match(/^ord_(.+)$/i);
    if (!m?.[1]) return;
    const detail = await this.desk.formatStaffOrderDetail(ctx.tenantId, m[1]);
    if (!detail) {
      await this.whatsapp.sendTextMessage({ creds, to, text: 'Order not found.' });
      return;
    }
    await this.whatsapp.sendTextMessage({ creds, to, text: detail });
    await this.sendStaffActionButtons(creds, to);
  }

  private async resolveContext(phoneNumberId: string, waFrom?: string) {
    const id = phoneNumberId.trim();
    const byTenant = await this.prisma.storeSettings.findFirst({
      where: {
        whatsappEnabled: true,
        whatsappPhoneNumberId: id,
      },
      select: { tenantId: true, storeName: true },
    });
    if (byTenant) return byTenant;

    const globalId = this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    if (globalId && globalId === id) {
      if (waFrom) {
        const byStaff = await this.resolveStoreByStaffHandset(waFrom);
        if (byStaff) return byStaff;
      }
      const fallback = await this.prisma.storeSettings.findFirst({
        where: { whatsappEnabled: true },
        orderBy: { updatedAt: 'desc' },
        select: { tenantId: true, storeName: true },
      });
      if (fallback) return fallback;
    }
    return null;
  }

  /** Global WABA: route inbound staff handset to their store tenant first. */
  private async resolveStoreByStaffHandset(waFrom: string) {
    const staffRoleCodes = [
      'TENANT_ADMIN',
      'STORE_OPERATIONS',
      'FULFILLMENT',
      'ACCOUNTANT',
    ];
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        mobile: { not: null },
        userRoles: {
          some: { role: { code: { in: staffRoleCodes }, status: 'ACTIVE' } },
        },
      },
      select: { tenantId: true, mobile: true },
      take: 200,
    });
    const hit = users.find(
      (u) => u.mobile && (whatsappPhonesMatch(u.mobile, waFrom) || whatsappPhonesMatch(u.mobile, normalizeWhatsAppPhone(waFrom))),
    );
    const tenantId = hit?.tenantId;
    if (!tenantId) return null;
    return this.prisma.storeSettings.findFirst({
      where: { tenantId, whatsappEnabled: true },
      select: { tenantId: true, storeName: true },
    });
  }

  private async findStaffUser(tenantId: string, waPhone: string, rawWaFrom?: string) {
    const staffRoleCodes = [
      'TENANT_ADMIN',
      'STORE_OPERATIONS',
      'FULFILLMENT',
      'ACCOUNTANT',
    ] as const;

    const candidates = await this.prisma.user.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        deletedAt: null,
        mobile: { not: null },
        userRoles: {
          some: {
            role: { code: { in: [...staffRoleCodes] }, status: 'ACTIVE' },
          },
        },
      },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    const matchesHandset = (mobile: string) =>
      whatsappPhonesMatch(mobile, waPhone) ||
      (rawWaFrom ? whatsappPhonesMatch(mobile, rawWaFrom) : false);

    const user = candidates.find((u) => u.mobile && matchesHandset(u.mobile));
    if (!user) return undefined;

    const roles = user.userRoles.map((ur) => ({
      id: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
    }));
    if (
      !roles.some((r) =>
        ['TENANT_ADMIN', 'STORE_OPERATIONS', 'FULFILLMENT', 'ACCOUNTANT'].includes(r.code),
      )
    ) {
      return undefined;
    }

    const deskUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      userType: 'TENANT',
      userTypeLabel: 'Tenant',
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: `${user.firstName} ${user.lastName}`.trim(),
      tenantId,
      permissions: [],
      roles,
    };
    return deskUser;
  }

  private async trackLatest(tenantId: string, customerPhone: string, storeName: string) {
    const phone = this.phoneVariants(customerPhone);
    const order = await this.prisma.storeOrder.findFirst({
      where: { tenantId, customerPhone: { in: phone } },
      orderBy: { createdAt: 'desc' },
    });
    if (!order) {
      return `${storeName}: No order found for this WhatsApp number. Place an order on our store or reply TRACK <order number>.`;
    }
    return this.formatOrder(order, storeName);
  }

  private async trackOrder(
    tenantId: string,
    customerPhone: string,
    orderRef: string,
    storeName: string,
  ) {
    const ref = orderRef.replace(/^#/, '').trim();
    const order = await this.prisma.storeOrder.findFirst({
      where: { tenantId, orderNumber: { equals: ref, mode: 'insensitive' } },
    });
    if (!order) {
      return `${storeName}: Order "${ref}" not found. Check the number on your confirmation message.`;
    }
    if (!this.samePhone(customerPhone, order.customerPhone)) {
      return `${storeName}: This order does not match your WhatsApp number. Use the phone used at checkout.`;
    }
    return this.formatOrder(order, storeName);
  }

  private formatOrder(
    order: {
      orderNumber: string;
      status: string;
      paymentStatus: string;
      paymentMethod: string;
      total: unknown;
      trackingNumber: string | null;
      trackingUrl: string | null;
    },
    storeName: string,
  ) {
    const lines = [
      `${storeName} · ${order.orderNumber}`,
      `Status: ${order.status}`,
      `Payment: ${order.paymentStatus} (${order.paymentMethod})`,
      `Total: ₹${Math.round(Number(order.total)).toLocaleString('en-IN')}`,
    ];
    if (order.trackingNumber) lines.push(`AWB: ${order.trackingNumber}`);
    if (order.trackingUrl) lines.push(order.trackingUrl);
    return lines.join('\n');
  }

  private phoneVariants(wa: string): string[] {
    const d = wa.replace(/\D/g, '');
    const last10 = d.length >= 10 ? d.slice(-10) : d;
    return [...new Set([last10, `91${last10}`, d, wa])].filter(Boolean);
  }

  private samePhone(a: string, b: string): boolean {
    const la = a.replace(/\D/g, '').slice(-10);
    const lb = b.replace(/\D/g, '').slice(-10);
    return la.length >= 10 && la === lb;
  }
}
