import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@gumasta/types';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { countStoreQueues, queueOf, type StoreQueue } from '../utils/store-order-queues';
import {
  formatStaffOrderBlock,
  staffListRowDescription,
  staffPaymentLabel,
  type StaffOrderWhatsAppRow,
} from '../utils/store-whatsapp-staff-format';

export type StoreDeskRole = 'owner' | 'ops' | 'packer' | 'ca';

const QUEUE_LABELS: Record<StoreQueue, string> = {
  unpaid: 'Unpaid',
  pack: 'To pack',
  ready: 'Ready to ship',
  transit: 'In transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

@Injectable()
export class StoreAdminDeskSnapshotService {
  constructor(private readonly prisma: PrismaService) {}

  roleFromUser(user: AuthenticatedUser | undefined): StoreDeskRole {
    if (!user) return 'ca';
    const codes = user.roles?.map((r) => r.code) ?? [];
    const perms = user.permissions ?? [];
    if (codes.includes('TENANT_ADMIN') || perms.includes('tenant.update')) return 'owner';
    if (codes.includes('STORE_OPERATIONS') || perms.includes('store.orders.manage')) return 'ops';
    if (codes.includes('FULFILLMENT') || perms.includes('store.fulfill.pack')) return 'packer';
    if (
      codes.includes('ACCOUNTANT') ||
      (perms.includes('accounting.gstr1.read') &&
        !perms.includes('catalog.tenant-product.update') &&
        !perms.includes('tenant.update'))
    ) {
      return 'ca';
    }
    if (perms.includes('catalog.tenant-product.update')) return 'owner';
    if (user.industry?.code === 'ECOMMERCE' && perms.length > 0) return 'owner';
    if (codes.includes('STORE_OPERATIONS')) return 'ops';
    if (codes.includes('FULFILLMENT')) return 'packer';
    return 'ca';
  }

  async build(tenantId: string, user: AuthenticatedUser | undefined) {
    const role = this.roleFromUser(user);
    const settings = await this.prisma.storeSettings.findUnique({
      where: { tenantId },
      select: { storeName: true, customDomain: true, storeSlug: true },
    });
    const storeName = settings?.storeName ?? 'Store';

    const greet = () => {
      const h = new Date().getHours();
      if (h < 12) return 'Good morning';
      if (h < 17) return 'Good afternoon';
      return 'Good evening';
    };

    const first = user?.firstName?.trim() || 'there';

    if (role === 'ca') {
      const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      const paidMonth = await this.prisma.storeOrder.findMany({
        where: { tenantId, paymentStatus: 'PAID', createdAt: { gte: monthStart } },
        select: { total: true },
      });
      const monthRevenue = paidMonth.reduce((s, o) => s + Number(o.total), 0);
      return {
        role,
        roleLabel: 'Accountant',
        storeName,
        greeting: `${greet()}, ${first}`,
        cards: [{ key: 'gstr1', label: 'GSTR-1', hint: 'Open GST tab in Gumasta app', count: null as number | null }],
        stats: { monthRevenue },
        queues: null,
        whatsappLines: [
          `${greet()}, ${first}`,
          `${storeName} · Accountant desk`,
          `This month paid orders: ₹${Math.round(monthRevenue).toLocaleString('en-IN')}`,
          'Open the Gumasta app → GSTR-1 for exports.',
        ],
      };
    }

    const orders = await this.prisma.storeOrder.findMany({
      where: { tenantId, status: { not: 'CANCELLED' } },
      select: {
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        orderNumber: true,
        total: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    const queues = countStoreQueues(orders);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayPaid = await this.prisma.storeOrder.findMany({
      where: { tenantId, paymentStatus: 'PAID', createdAt: { gte: startOfDay } },
      select: { total: true },
    });
    const todayRevenue = todayPaid.reduce((s, o) => s + Number(o.total), 0);
    const todayOrders = await this.prisma.storeOrder.count({
      where: { tenantId, createdAt: { gte: startOfDay } },
    });

    const roleLabel =
      role === 'owner'
        ? 'Store owner'
        : role === 'ops'
          ? 'Order manager'
          : 'Packer';

    const attentionKeys: StoreQueue[] =
      role === 'packer'
        ? ['pack', 'ready']
        : ['unpaid', 'pack', 'ready', 'transit'];

    const cards = attentionKeys.map((key) => ({
      key,
      label: QUEUE_LABELS[key],
      count: queues[key],
    }));

    const recent = await this.prisma.storeOrder.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: role === 'packer' ? 5 : 8,
      select: {
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        total: true,
        codPrepayRequired: true,
        codPrepaidAmount: true,
        createdAt: true,
      },
    });

    const lines: string[] = [
      `${greet()}, ${first}`,
      `${storeName} · ${roleLabel}`,
    ];

    if (role === 'owner' || role === 'ops') {
      lines.push(
        `Today: ${todayOrders} orders · ₹${Math.round(todayRevenue).toLocaleString('en-IN')} collected`,
      );
    }

    lines.push('Needs attention:');
    for (const c of cards) {
      if (c.count > 0) lines.push(`• ${c.label}: ${c.count}`);
    }
    if (cards.every((c) => c.count === 0)) lines.push('• All clear — no queues waiting.');

    if (recent.length) {
      lines.push('Recent:');
      for (const o of recent.slice(0, 4)) {
        lines.push(
          `• ${o.orderNumber} · ${staffPaymentLabel(o as StaffOrderWhatsAppRow)} · ₹${Math.round(Number(o.total))}`,
        );
      }
    }

    lines.push('Use buttons below · UNPAID · PACK · ORDERS · Gumasta app for actions');

    return {
      role,
      roleLabel,
      storeName,
      greeting: `${greet()}, ${first}`,
      cards,
      stats:
        role === 'owner' || role === 'ops'
          ? { todayRevenue, todayOrders }
          : { todayOrders },
      queues,
      recentOrders: recent,
      whatsappLines: lines,
    };
  }

  /** Staff WhatsApp: ORDERS / PENDING — open queues with line detail (max 12). */
  async buildPendingOrdersWhatsApp(
    tenantId: string,
    user: AuthenticatedUser | undefined,
    maxLines = 12,
  ): Promise<string[]> {
    const snap = await this.build(tenantId, user);
    const role = snap.role;
    const openStatuses = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED'] as const;

    const orders = await this.prisma.storeOrder.findMany({
      where: {
        tenantId,
        status: { in: [...openStatuses] },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        orderNumber: true,
        customerName: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        total: true,
        codPrepayRequired: true,
        codPrepaidAmount: true,
        createdAt: true,
      },
    });

    const roleQueues: StoreQueue[] =
      role === 'packer' ? ['pack', 'ready'] : ['unpaid', 'pack', 'ready', 'transit'];

    const filtered = orders.filter((o) =>
      roleQueues.includes(
        queueOf({
          status: o.status,
          paymentStatus: o.paymentStatus,
          paymentMethod: o.paymentMethod,
        }),
      ),
    );

    const lines: string[] = [
      `${snap.storeName} · pending orders`,
      `Queues: ${roleQueues.map((k) => `${QUEUE_LABELS[k]} ${snap.queues?.[k] ?? 0}`).join(' · ')}`,
      '',
    ];

    if (!filtered.length) {
      lines.push('No pending orders in your queues.');
      lines.push('Reply DESK for dashboard summary.');
      return lines;
    }

    lines.push(`Orders (${Math.min(filtered.length, maxLines)} of ${filtered.length}):`);
    for (const o of filtered.slice(0, maxLines)) {
      const q = queueOf({
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
      });
      lines.push(
        formatStaffOrderBlock(o as StaffOrderWhatsAppRow, QUEUE_LABELS[q], {
          hideCustomer: role === 'packer',
        }),
      );
      lines.push('');
    }
    if (filtered.length > maxLines) {
      lines.push(`+${filtered.length - maxLines} more — tap Pick order or open Gumasta app`);
    }
    lines.push('Reply UNPAID · PACK · or tap Pick order button');
    return lines;
  }

  /** Interactive list rows for WhatsApp (max 10). */
  async buildStaffOrderPicker(
    tenantId: string,
    user: AuthenticatedUser | undefined,
    filter: 'all' | 'unpaid' | 'pack' | 'cod' = 'all',
  ): Promise<{
    bodyText: string;
    sections: Array<{ title: string; rows: Array<{ id: string; title: string; description?: string }> }>;
  }> {
    const snap = await this.build(tenantId, user);
    const role = snap.role;
    const orders = await this.fetchOpenOrdersForStaff(tenantId, role);

    let list = orders;
    if (filter === 'unpaid') {
      list = orders.filter((o) => queueOf(o) === 'unpaid');
    } else if (filter === 'pack') {
      list = orders.filter((o) => {
        const q = queueOf(o);
        return q === 'pack' || q === 'ready';
      });
    } else if (filter === 'cod') {
      list = orders.filter(
        (o) =>
          o.paymentMethod === 'COD' &&
          (o.paymentStatus !== 'PAID' ||
            Number(o.codPrepayRequired) > Number(o.codPrepaidAmount)),
      );
    }

    const titleByFilter = {
      all: 'All pending',
      unpaid: 'Needs payment',
      pack: 'Pack / ship',
      cod: 'COD & prepay',
    } as const;

    const rows = list.slice(0, 10).map((o) => {
      const q = queueOf(o);
      return {
        id: `ord_${o.orderNumber}`,
        title: o.orderNumber.slice(0, 24),
        description: staffListRowDescription(o as StaffOrderWhatsAppRow, QUEUE_LABELS[q]),
      };
    });

    const bodyText = [
      `${snap.storeName} · ${titleByFilter[filter]}`,
      `Showing ${rows.length} of ${list.length} orders`,
      rows.length ? 'Tap an order for details & next step.' : 'No orders in this filter.',
    ].join('\n');

    if (!rows.length) {
      return { bodyText, sections: [] };
    }

    return {
      bodyText,
      sections: [{ title: titleByFilter[filter].slice(0, 24), rows }],
    };
  }

  async formatStaffOrderDetail(tenantId: string, orderNumber: string): Promise<string | null> {
    const order = await this.prisma.storeOrder.findFirst({
      where: { tenantId, orderNumber: { equals: orderNumber, mode: 'insensitive' } },
      select: {
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        total: true,
        codPrepayRequired: true,
        codPrepaidAmount: true,
        createdAt: true,
        items: { select: { name: true, quantity: true } },
      },
    });
    if (!order) return null;
    const q = queueOf(order);
    const lines = [
      `${order.orderNumber}`,
      formatStaffOrderBlock(order as StaffOrderWhatsAppRow, QUEUE_LABELS[q]),
      '',
      `Customer: ${order.customerName}`,
      order.customerPhone ? `Phone: ${order.customerPhone}` : '',
      `Items: ${order.items.map((i) => `${i.name} x${i.quantity}`).join(', ').slice(0, 200)}`,
      '',
      `Payment: ${staffPaymentLabel(order as StaffOrderWhatsAppRow)}`,
      'Manage in Gumasta app → Orders',
    ].filter(Boolean);
    return lines.join('\n');
  }

  private async fetchOpenOrdersForStaff(tenantId: string, role: StoreDeskRole) {
    const openStatuses = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED'] as const;
    const roleQueues: StoreQueue[] =
      role === 'packer' ? ['pack', 'ready'] : ['unpaid', 'pack', 'ready', 'transit'];

    const orders = await this.prisma.storeOrder.findMany({
      where: { tenantId, status: { in: [...openStatuses] } },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        orderNumber: true,
        customerName: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        total: true,
        codPrepayRequired: true,
        codPrepaidAmount: true,
        createdAt: true,
      },
    });

    return orders.filter((o) =>
      roleQueues.includes(
        queueOf({
          status: o.status,
          paymentStatus: o.paymentStatus,
          paymentMethod: o.paymentMethod,
        }),
      ),
    );
  }
}
