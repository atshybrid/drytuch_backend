import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseBranchConfig } from './manufacturing-branch-config.util';
import { ManufacturingBranchReportsService } from './manufacturing-branch-reports.service';
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';
import { ManufacturingBranchIncentiveService } from './manufacturing-branch-incentive.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';

function istDayOfMonth(): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === 'day')?.value ?? 0);
}

function istWeekdayMon1(): number {
  const wd = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
  }).format(new Date());
  const map: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return map[wd] ?? 1;
}

function istWeekKey(): string {
  const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const d = new Date(`${dateStr}T12:00:00`);
  const day = d.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + mondayOffset);
  return d.toISOString().slice(0, 10);
}

function priorMonthKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = Number(parts.find((p) => p.type === 'year')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'month')?.value ?? 0);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

@Injectable()
export class ManufacturingBranchMonthlySchedulerService implements OnModuleInit {
  private readonly logger = new Logger(ManufacturingBranchMonthlySchedulerService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly branchReports: ManufacturingBranchReportsService,
    private readonly branchOps: ManufacturingBranchOpsService,
    private readonly branchIncentives: ManufacturingBranchIncentiveService,
    private readonly branches: ManufacturingBranchService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const disabled = this.config.get<string>('BRANCH_MONTHLY_PL_EMAIL_ENABLED');
    if (disabled === 'false' || disabled === '0') {
      this.logger.log('Branch monthly P&L email scheduler disabled via env');
      return;
    }
    setTimeout(() => void this.tick(), 180_000);
    setInterval(() => void this.tick(), 60 * 60 * 1000);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.processDueMonthlyEmails();
      await this.processDueGstFilingEmails();
      await this.processDueGstFilingReminders();
      await this.processDueCommissionAutoFinalize();
      await this.processDueWeeklyDigests();
    } catch (e) {
      this.logger.warn(`monthly branch email tick: ${String(e)}`);
    } finally {
      this.running = false;
    }
  }

  private async processDueMonthlyEmails() {
    const day = istDayOfMonth();
    const periodMonth = priorMonthKey();
    const settings = await this.prisma.manufactureSettings.findMany({
      select: { tenantId: true, branchConfig: true },
    });

    for (const row of settings) {
      const cfg = parseBranchConfig(row.branchConfig);
      if (!cfg.enabled || !cfg.monthlyPlEmailEnabled || !cfg.monthlyPlEmailTo) continue;
      if (cfg.monthlyPlEmailLastSentMonth === periodMonth) continue;
      if (day !== cfg.monthlyPlEmailDay) continue;

      try {
        await this.branchReports.emailMonthlyPerformanceReport(
          row.tenantId,
          cfg.monthlyPlEmailTo,
          periodMonth,
        );
        await this.branches.markMonthlyPlEmailSent(row.tenantId, periodMonth);
        this.logger.log(`Monthly P&L email sent for tenant ${row.tenantId} (${periodMonth})`);
      } catch (e) {
        this.logger.warn(
          `Monthly P&L email failed for tenant ${row.tenantId}: ${String(e)}`,
        );
      }
    }
  }

  private async processDueGstFilingEmails() {
    const day = istDayOfMonth();
    const periodMonth = priorMonthKey();
    const settings = await this.prisma.manufactureSettings.findMany({
      select: { tenantId: true, branchConfig: true },
    });

    for (const row of settings) {
      const cfg = parseBranchConfig(row.branchConfig);
      if (!cfg.enabled || !cfg.gstFilingEmailEnabled || !cfg.gstFilingEmailTo) continue;
      if (cfg.gstFilingEmailLastSentMonth === periodMonth) continue;
      if (day !== cfg.gstFilingEmailDay) continue;

      try {
        await this.branchReports.emailGstFilingPack(row.tenantId, periodMonth, cfg.gstFilingEmailTo);
        await this.branches.markGstFilingEmailSent(row.tenantId, periodMonth);
        this.logger.log(`GST filing pack email sent for tenant ${row.tenantId} (${periodMonth})`);
      } catch (e) {
        this.logger.warn(
          `GST filing pack email failed for tenant ${row.tenantId}: ${String(e)}`,
        );
      }
    }
  }

  private async processDueGstFilingReminders() {
    const day = istDayOfMonth();
    const periodMonth = priorMonthKey();
    const settings = await this.prisma.manufactureSettings.findMany({
      select: { tenantId: true, branchConfig: true },
    });

    for (const row of settings) {
      const cfg = parseBranchConfig(row.branchConfig);
      if (!cfg.enabled || !cfg.gstFilingReminderEnabled || !cfg.gstFilingReminderPhone) continue;
      if (cfg.gstFilingReminderLastSentMonth === periodMonth) continue;
      if (day !== cfg.gstFilingReminderDay) continue;

      try {
        await this.branchOps.notifyGstFilingReminder(row.tenantId, {
          month: periodMonth,
          toPhone: cfg.gstFilingReminderPhone,
        });
        await this.branches.markGstFilingReminderSent(row.tenantId, periodMonth);
        this.logger.log(`GST filing reminder sent for tenant ${row.tenantId} (${periodMonth})`);
      } catch (e) {
        this.logger.warn(
          `GST filing reminder failed for tenant ${row.tenantId}: ${String(e)}`,
        );
      }
    }
  }

  private async processDueCommissionAutoFinalize() {
    const day = istDayOfMonth();
    const periodMonth = priorMonthKey();
    const settings = await this.prisma.manufactureSettings.findMany({
      select: { tenantId: true, branchConfig: true },
    });

    for (const row of settings) {
      const cfg = parseBranchConfig(row.branchConfig);
      if (!cfg.enabled || !cfg.commissionAutoFinalizeEnabled) continue;
      if (cfg.commissionAutoFinalizeLastMonth === periodMonth) continue;
      if (day !== cfg.commissionAutoFinalizeDay) continue;

      try {
        const result = await this.branchIncentives.finalizeAllPartnerCommissions(
          row.tenantId,
          periodMonth,
        );
        await this.branches.markCommissionAutoFinalizeDone(row.tenantId, periodMonth);
        this.logger.log(
          `Partner commission auto-finalize for tenant ${row.tenantId} (${periodMonth}): ${result.finalized.length} finalized`,
        );
      } catch (e) {
        this.logger.warn(
          `Partner commission auto-finalize failed for tenant ${row.tenantId}: ${String(e)}`,
        );
      }
    }
  }

  private async processDueWeeklyDigests() {
    const weekday = istWeekdayMon1();
    const weekKey = istWeekKey();
    const settings = await this.prisma.manufactureSettings.findMany({
      select: { tenantId: true, branchConfig: true },
    });

    for (const row of settings) {
      const cfg = parseBranchConfig(row.branchConfig);
      if (!cfg.enabled || !cfg.weeklyDigestEmailEnabled || !cfg.weeklyDigestEmailTo) continue;
      if (cfg.weeklyDigestLastSentWeek === weekKey) continue;
      if (weekday !== cfg.weeklyDigestWeekday) continue;

      try {
        await this.branchReports.emailWeeklyDigest(row.tenantId, cfg.weeklyDigestEmailTo);
        await this.branches.markWeeklyDigestSent(row.tenantId, weekKey);
        this.logger.log(`Weekly digest email sent for tenant ${row.tenantId} (${weekKey})`);
      } catch (e) {
        this.logger.warn(`Weekly digest failed for tenant ${row.tenantId}: ${String(e)}`);
      }
    }
  }
}
