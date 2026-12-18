import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StoreStaffWhatsAppService } from './store-staff-whatsapp.service';

/** Daily IST morning WhatsApp digest of open store orders to admin/ops/packers. */
@Injectable()
export class StoreStaffPendingDigestService implements OnModuleInit {
  private readonly log = new Logger(StoreStaffPendingDigestService.name);
  private running = false;
  private lastRunDateKey: string | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly staffWhatsApp: StoreStaffWhatsAppService,
  ) {}

  onModuleInit() {
    const once = this.config.get<string>('WHATSAPP_STAFF_PENDING_DIGEST_ON_STARTUP');
    if (once === 'true' || once === '1') {
      setTimeout(() => void this.runAll('startup'), 180_000);
    }
    setInterval(() => void this.tick(), 15 * 60 * 1000);
  }

  private istClock(): { hour: number; dateKey: string } {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const dateKey = `${get('year')}-${get('month')}-${get('day')}`;
    const hour = Number(get('hour'));
    return { hour: Number.isFinite(hour) ? hour : -1, dateKey };
  }

  private enabled(): boolean {
    if (this.config.get<string>('WHATSAPP_STAFF_ALERTS_ENABLED') === 'false') return false;
    if (this.config.get<string>('WHATSAPP_ENABLED') === 'false') return false;
    const digest = this.config.get<string>('WHATSAPP_STAFF_PENDING_DIGEST_ENABLED');
    return digest !== 'false' && digest !== '0';
  }

  private async tick() {
    if (!this.enabled()) return;
    const { hour, dateKey } = this.istClock();
    const digestHour = Number(this.config.get<string>('WHATSAPP_STAFF_PENDING_DIGEST_HOUR_IST') ?? '9');
    if (hour !== digestHour || this.lastRunDateKey === dateKey) return;
    await this.runAll('daily');
    this.lastRunDateKey = dateKey;
  }

  private async runAll(reason: 'startup' | 'daily') {
    if (this.running) return;
    this.running = true;
    try {
      if (reason === 'daily' && !this.enabled()) return;
      if (reason === 'startup' && !this.enabled()) return;

      const stores = await this.prisma.storeSettings.findMany({
        where: { whatsappEnabled: true },
        select: { tenantId: true, storeSlug: true },
      });

      for (const s of stores) {
        const open = await this.prisma.storeOrder.count({
          where: {
            tenantId: s.tenantId,
            status: { notIn: ['DELIVERED', 'CANCELLED'] },
          },
        });
        if (open === 0) continue;
        const { sent, skipped } = await this.staffWhatsApp.broadcastPendingOrderList(s.tenantId);
        this.log.log(`pending digest (${reason}) ${s.storeSlug}: sent=${sent} skipped=${skipped} open=${open}`);
      }
    } catch (e) {
      this.log.warn(`pending digest ${reason}: ${String(e)}`);
    } finally {
      this.running = false;
    }
  }
}
