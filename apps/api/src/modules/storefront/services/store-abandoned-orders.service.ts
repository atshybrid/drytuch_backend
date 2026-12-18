import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StoreOrderWhatsAppService } from './store-order-whatsapp.service';

@Injectable()
export class StoreAbandonedOrdersService implements OnModuleInit {
  private readonly logger = new Logger(StoreAbandonedOrdersService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly orderWhatsApp: StoreOrderWhatsAppService,
  ) {}

  onModuleInit() {
    setTimeout(() => void this.tick(), 90_000);
    setInterval(() => void this.tick(), 5 * 60 * 1000);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.processAbandonedOrders();
    } catch (e) {
      this.logger.warn(`abandoned tick: ${String(e)}`);
    } finally {
      this.running = false;
    }
  }

  private async processAbandonedOrders() {
    const stores = await this.prisma.storeSettings.findMany({
      where: {
        whatsappEnabled: true,
        whatsappAbandonedEnabled: true,
      },
      select: {
        tenantId: true,
        storeName: true,
        storeSlug: true,
        customDomain: true,
        whatsappAbandonedDelayMinutes: true,
      },
    });

    for (const store of stores) {
      const delayMin = Math.max(5, store.whatsappAbandonedDelayMinutes ?? 30);
      const cutoff = new Date(Date.now() - delayMin * 60 * 1000);

      const orders = await this.prisma.storeOrder.findMany({
        where: {
          tenantId: store.tenantId,
          paymentStatus: { in: ['PENDING', 'FAILED'] },
          status: { not: 'CANCELLED' },
          abandonedWhatsAppSentAt: null,
          createdAt: { lte: cutoff },
        },
        include: {
          items: true,
        },
        orderBy: { createdAt: 'asc' },
        take: 15,
      });

      for (const order of orders) {
        try {
          await this.orderWhatsApp.notify(store.tenantId, {
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            customerEmail: order.customerEmail,
            total: order.total,
            items: order.items.map((i) => ({ name: i.name, quantity: i.quantity })),
          }, 'checkout_pending');

          await this.prisma.storeOrder.update({
            where: { id: order.id },
            data: { abandonedWhatsAppSentAt: new Date() },
          });
        } catch (e) {
          this.logger.warn(
            `checkout pending WA ${order.orderNumber}: ${String(e)}`,
          );
        }
      }
    }
  }
}
