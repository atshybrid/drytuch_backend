import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseBranchConfig } from './manufacturing-branch-config.util';
import { istCalendarDate } from './manufacturing-date.util';
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';

function istHour(): number {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false,
    }).format(new Date()),
  );
  return h === 24 ? 0 : h;
}

@Injectable()
export class ManufacturingBranchReorderSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(ManufacturingBranchReorderSchedulerService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly branchOps: ManufacturingBranchOpsService,
    private readonly branches: ManufacturingBranchService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const disabled = this.config.get<string>('BRANCH_REORDER_ALERTS_ENABLED');
    if (disabled === 'false' || disabled === '0') {
      this.logger.log('Branch reorder alert scheduler disabled via env');
      return;
    }
    setTimeout(() => void this.tick(), 120_000);
    setInterval(() => void this.tick(), 30 * 60 * 1000);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.processDueAlerts();
    } catch (e) {
      this.logger.warn(`reorder alert tick: ${String(e)}`);
    } finally {
      this.running = false;
    }
  }

  private async processDueAlerts() {
    const dateKey = istCalendarDate();
    const hour = istHour();
    const settings = await this.prisma.manufactureSettings.findMany({
      select: { tenantId: true, branchConfig: true },
    });

    for (const row of settings) {
      const cfg = parseBranchConfig(row.branchConfig);
      if (!cfg.enabled || !cfg.reorderAlertEnabled) continue;
      if (cfg.reorderAlertLastSentDate === dateKey) continue;
      if (hour !== cfg.reorderAlertHour) continue;

      try {
        const result = await this.branchOps.notifyReorderAlert(row.tenantId, {
          toPhone: cfg.reorderAlertPhone || undefined,
        });
        if (result.sent || result.whatsappUrl) {
          await this.branches.markReorderAlertSent(row.tenantId, dateKey);
          this.logger.log(
            `Reorder alert for tenant ${row.tenantId}: ${result.sent ? 'sent' : 'wa.me link'}`,
          );
        }
      } catch (e) {
        this.logger.warn(`Reorder alert failed for tenant ${row.tenantId}: ${String(e)}`);
      }
    }
  }
}
