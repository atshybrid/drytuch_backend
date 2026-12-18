import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ManufactureExpenseApprovalStage,
  ManufacturePaymentApprovalStatus,
  ManufactureStockTransferStatus,
  ManufactureSupplyBillStatus,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { ManufacturingAccountingService } from './manufacturing-accounting.service';
import { parseBranchConfig, resolveBranchBudget } from './manufacturing-branch-config.util';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingBranchOpsService } from './manufacturing-branch-ops.service';
import { round2 } from './manufacturing-branch-incentive.util';
import {
  GST_STATE_CODE_NAMES,
  normalizeState,
  stateCodeFromGstin,
} from './manufacturing-gst-report.util';
import { rowsToCsv } from './manufacturing-sales-print.util';
import {
  billPaymentBreakdown,
  formatRetailPaymentRefFromTender,
} from './mfg-retail-payment-breakdown.util';

function inr(n: number) {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function expenseStageLabel(stage: ManufactureExpenseApprovalStage) {
  switch (stage) {
    case ManufactureExpenseApprovalStage.PENDING_MANAGER:
      return 'Pending manager';
    case ManufactureExpenseApprovalStage.PENDING_ACCOUNTS:
      return 'Pending accounts';
    case ManufactureExpenseApprovalStage.PENDING_OWNER:
      return 'Pending owner';
    case ManufactureExpenseApprovalStage.APPROVED:
      return 'Approved';
    case ManufactureExpenseApprovalStage.REJECTED:
      return 'Rejected';
    default:
      return String(stage);
  }
}

@Injectable()
export class ManufacturingBranchReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branches: ManufacturingBranchService,
    private readonly branchOps: ManufacturingBranchOpsService,
    private readonly accounting: ManufacturingAccountingService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  private parseRange(from?: string, to?: string) {
    const now = new Date();
    const start = from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), 1);
    const end = to ? new Date(to) : now;
    return { start, end, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  }

  async branchPlReport(tenantId: string, branchId: string, from?: string, to?: string) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const { start, end, from: fromStr, to: toStr } = this.parseRange(from, to);

    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
      include: { commissionStatements: { where: { periodMonth: { gte: start, lte: end } } } },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { tenantId, retailBranchId: branchId, billDate: { gte: start, lte: end } },
      include: { lines: true },
    });

    const grossSales = round2(bills.reduce((s, b) => s + Number(b.grandTotal), 0));
    const taxableSales = round2(bills.reduce((s, b) => s + Number(b.subtotal), 0));
    const taxCollected = round2(bills.reduce((s, b) => s + Number(b.taxAmount), 0));

    const variantIds = [...new Set(bills.flatMap((b) => b.lines.map((l) => l.tenantProductVariantId)))];
    const costMap = await this.branchTransferCostMap(tenantId, branchId, variantIds);
    const profileCostFallback = await this.variantCostMap(tenantId, variantIds);

    let cogs = 0;
    let cogsFromTransferCost = 0;
    let cogsFromProfileFallback = 0;
    for (const bill of bills) {
      for (const line of bill.lines) {
        const vid = line.tenantProductVariantId;
        const transferCost = costMap.get(vid);
        const unit =
          transferCost != null && transferCost > 0
            ? transferCost
            : (profileCostFallback.get(vid) ?? 0);
        const lineCogs = Number(line.quantity) * unit;
        cogs += lineCogs;
        if (transferCost != null && transferCost > 0) cogsFromTransferCost += lineCogs;
        else cogsFromProfileFallback += lineCogs;
      }
    }
    cogs = round2(cogs);

    const branchWarehouseId = await this.branches.ensureRetailBranchWarehouse(tenantId, branchId);
    const receivedTransfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        toWarehouseId: branchWarehouseId,
        status: ManufactureStockTransferStatus.RECEIVED,
        receivedAt: { gte: start, lte: end },
      },
      include: { lines: true },
    });
    let stockReceivedTaxableValue = 0;
    let stockReceivedLineCount = 0;
    for (const t of receivedTransfers) {
      for (const l of t.lines) {
        const taxable = Number(l.taxableValue);
        stockReceivedTaxableValue += taxable > 0 ? taxable : Number(l.quantity) * Number(l.unitCost);
        stockReceivedLineCount += 1;
      }
    }
    stockReceivedTaxableValue = round2(stockReceivedTaxableValue);

    const incentiveRuns = await this.prisma.manufactureRetailBranchIncentiveRun.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        periodMonth: { gte: start, lte: end },
        status: { in: ['FINALIZED', 'PAID'] },
      },
    });
    const incentiveExpense = round2(incentiveRuns.reduce((s, r) => s + Number(r.netIncentive), 0));

    const audits = await this.prisma.manufactureRetailBranchStockAudit.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        status: 'APPROVED',
        auditDate: { gte: start, lte: end },
      },
    });
    const auditLoss = round2(audits.reduce((s, a) => s + Number(a.totalDeduction), 0));

    const commissionExpense = round2(
      branch.commissionStatements.reduce((s, c) => s + Number(c.netPayable), 0),
    );
    const commissionTds = round2(
      branch.commissionStatements.reduce((s, c) => s + Number(c.tdsAmount), 0),
    );

    const [approvedBranchExpenses, pendingBranchExpenses] = await Promise.all([
      this.prisma.manufactureExpense.aggregate({
        where: {
          tenantId,
          retailBranchId: branchId,
          expenseDate: { gte: start, lte: end },
          approvalStatus: 'APPROVED',
        },
        _sum: { amount: true },
      }),
      this.prisma.manufactureExpense.aggregate({
        where: {
          tenantId,
          retailBranchId: branchId,
          expenseDate: { gte: start, lte: end },
          approvalStatus: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
        },
        _sum: { amount: true },
        _count: true,
      }),
    ]);
    const otherExpenses = round2(Number(approvedBranchExpenses._sum.amount ?? 0));
    const pendingOtherExpenses = round2(Number(pendingBranchExpenses._sum?.amount ?? 0));

    const grossProfit = round2(taxableSales - cogs);
    const operatingExpenses = round2(incentiveExpense + commissionExpense + auditLoss + otherExpenses);
    const netBranchProfit = round2(grossProfit - operatingExpenses);

    return {
      period: { from: fromStr, to: toStr },
      branch: { id: branch.id, code: branch.code, name: branch.name, branchType: branch.branchType },
      revenue: { grossSales, taxableSales, taxCollected, billCount: bills.length },
      stockInflow: {
        transferCount: receivedTransfers.length,
        lineCount: stockReceivedLineCount,
        taxableValueReceived: stockReceivedTaxableValue,
      },
      cogs,
      cogsDetail: {
        basis: 'branch_transfer_unit_cost_weighted_avg',
        fromTransferCost: round2(cogsFromTransferCost),
        fromProductProfileFallback: round2(cogsFromProfileFallback),
      },
      grossProfit,
      expenses: {
        incentives: incentiveExpense,
        partnerCommission: commissionExpense,
        partnerCommissionTds: commissionTds,
        auditDeductions: auditLoss,
        branchExpenses: otherExpenses,
        branchExpensesPending: pendingOtherExpenses,
        branchExpensesPendingCount: pendingBranchExpenses._count ?? 0,
        total: operatingExpenses,
      },
      netBranchProfit,
      note:
        'Branch P&L uses company stock-transfer unit costs (weighted avg of goods received at branch) for COGS when available; otherwise product buy price. Reconcile with company books and CA before income tax filing.',
    };
  }

  async emailBranchPlReport(
    tenantId: string,
    branchId: string,
    opts: { toEmail: string; from?: string; to?: string },
  ) {
    const report = await this.branchPlReport(tenantId, branchId, opts.from, opts.to);
    const { mailCfg } = await this.resolveMfgMailConfig(tenantId);

    const revenue = report.revenue;
    const expenses = report.expenses;
    const period = report.period;
    const branch = report.branch;
    const html = `
      <h2>Branch P&amp;L — ${branch.name}</h2>
      <p>${period.from} → ${period.to}</p>
      <table cellpadding="6" cellspacing="0" border="1" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
        <tr><td>Gross sales</td><td align="right">${inr(revenue.grossSales)}</td></tr>
        <tr><td>Taxable sales</td><td align="right">${inr(revenue.taxableSales)}</td></tr>
        <tr><td>COGS</td><td align="right">${inr(report.cogs)}</td></tr>
        <tr><td><strong>Gross profit</strong></td><td align="right"><strong>${inr(report.grossProfit)}</strong></td></tr>
        <tr><td>Staff incentives</td><td align="right">${inr(expenses.incentives)}</td></tr>
        <tr><td>Partner commission</td><td align="right">${inr(expenses.partnerCommission)}</td></tr>
        <tr><td>Audit deductions</td><td align="right">${inr(expenses.auditDeductions)}</td></tr>
        <tr><td>Branch expenses</td><td align="right">${inr(expenses.branchExpenses)}</td></tr>
        <tr><td><strong>Net branch profit</strong></td><td align="right"><strong>${inr(report.netBranchProfit)}</strong></td></tr>
      </table>
      <p style="color:#57534e;font-size:12px;margin-top:16px">${report.note}</p>
    `;

    const to = opts.toEmail.trim();
    const sent = await this.email.sendWorkspaceEmail(mailCfg, {
      to,
      subject: `Branch P&L — ${branch.name} (${period.from} to ${period.to})`,
      html,
      text: `Branch P&L ${branch.name}: net profit ${inr(report.netBranchProfit)} for ${period.from} to ${period.to}`,
    });

    return { sent: true, to, messageId: sent.messageId, report };
  }

  private async resolveMfgMailConfig(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');

    const resendApiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const fromEmail =
      settings.email?.trim() ||
      this.config.get<string>('RESEND_FROM_EMAIL')?.trim() ||
      this.config.get<string>('SMTP_USER')?.trim();
    if (!resendApiKey || !fromEmail) {
      throw new BadRequestException(
        'Email not configured — set RESEND_API_KEY and company email in manufacturing settings',
      );
    }

    const mailCfg = this.email.buildWorkspaceEmailConfig({
      emailEnabled: true,
      emailProvider: 'resend',
      email: fromEmail,
      smtpUser: fromEmail,
      resendApiKey,
      propertyName: settings.businessName,
    });
    if (!mailCfg) throw new BadRequestException('Could not build email configuration');
    return { mailCfg, settings };
  }

  async emailMonthlyPerformanceReport(tenantId: string, toEmail: string, periodMonth: string) {
    const [y, m] = periodMonth.split('-').map(Number);
    const from = `${periodMonth}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${periodMonth}-${String(lastDay).padStart(2, '0')}`;
    const data = await this.consolidatedPerformance(tenantId, from, to);
    const { mailCfg, settings } = await this.resolveMfgMailConfig(tenantId);
    const summary = data.summary as Record<string, number>;
    const branches = data.branches as Array<Record<string, unknown>>;

    const rows = branches
      .map(
        (b) => `<tr>
          <td>${String(b.name)} (${String(b.code)})</td>
          <td align="right">${Number(b.billCount ?? 0)}</td>
          <td align="right">${inr(Number(b.grossSales ?? 0))}</td>
          <td align="right">${inr(Number(b.grossProfit ?? 0))}</td>
          <td align="right">${inr(Number(b.netBranchProfit ?? 0))}</td>
        </tr>`,
      )
      .join('');

    const html = `
      <h2>Retail branches — monthly performance</h2>
      <p>${settings.businessName} · ${periodMonth}</p>
      <table cellpadding="6" cellspacing="0" border="1" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">
        <thead>
          <tr>
            <th>Branch</th><th>Bills</th><th>Sales</th><th>Gross profit</th><th>Net profit</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin-top:12px">
        Total sales ${inr(summary.grossSales ?? 0)} · Net profit ${inr(summary.netProfit ?? 0)} across ${summary.branchCount ?? 0} branches
      </p>
      <p style="color:#57534e;font-size:12px">${String(data.note ?? '')}</p>
    `;

    const sent = await this.email.sendWorkspaceEmail(mailCfg, {
      to: toEmail.trim(),
      subject: `Retail branches performance — ${periodMonth} — ${settings.businessName}`,
      html,
      text: `Retail branches ${periodMonth}: net profit ${inr(summary.netProfit ?? 0)}`,
    });

    return { sent: true, to: toEmail.trim(), periodMonth, messageId: sent.messageId };
  }

  async budgetVsActual(tenantId: string, month?: string) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const defaultMonth = `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}`;
    const periodKey = month?.trim() || defaultMonth;
    const [y, m] = periodKey.split('-').map(Number);
    const from = `${periodKey}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${periodKey}-${String(lastDay).padStart(2, '0')}`;

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);
    const data = await this.consolidatedPerformance(tenantId, from, to);
    const branches = (data.branches as Array<Record<string, unknown>>) ?? [];
    const summary = data.summary as Record<string, number>;

    const branchCount = branches.length;
    const customBudgetCount = branches.filter(
      (b) => resolveBranchBudget(cfg, String(b.branchId), branchCount).source === 'custom',
    ).length;

    const branchRows = branches.map((b) => {
      const branchId = String(b.branchId);
      const resolved = resolveBranchBudget(cfg, branchId, branchCount);
      const actualSales = Number(b.grossSales ?? 0);
      const actualProfit = Number(b.netBranchProfit ?? 0);
      const salesVar =
        resolved.salesBudget > 0
          ? round2(((actualSales - resolved.salesBudget) / resolved.salesBudget) * 100)
          : 0;
      const profitVar =
        resolved.profitBudget > 0
          ? round2(((actualProfit - resolved.profitBudget) / resolved.profitBudget) * 100)
          : 0;
      const tag =
        salesVar >= 5 || profitVar >= 5
          ? 'AHEAD'
          : salesVar <= -10 || profitVar <= -10
            ? 'BEHIND'
            : 'ON_TRACK';
      return {
        branchId: b.branchId,
        code: b.code,
        name: b.name,
        branchType: b.branchType,
        salesBudget: resolved.salesBudget,
        salesActual: actualSales,
        salesVariancePct: salesVar,
        profitBudget: resolved.profitBudget,
        profitActual: actualProfit,
        profitVariancePct: profitVar,
        performanceTag: tag,
        budgetSource: resolved.source,
      };
    });

    const salesBudget = round2(branchRows.reduce((s, b) => s + b.salesBudget, 0));
    const profitBudget = round2(branchRows.reduce((s, b) => s + b.profitBudget, 0));
    const salesActual = summary.grossSales ?? 0;
    const profitActual = summary.netProfit ?? 0;
    const salesVariancePct =
      salesBudget > 0 ? round2(((salesActual - salesBudget) / salesBudget) * 100) : salesActual > 0 ? 100 : 0;
    const profitVariancePct =
      profitBudget > 0 ? round2(((profitActual - profitBudget) / profitBudget) * 100) : profitActual > 0 ? 100 : 0;

    return {
      month: periodKey,
      period: { from, to },
      network: {
        salesBudget,
        salesActual,
        salesVariancePct,
        profitBudget,
        profitActual,
        profitVariancePct,
        budgetConfigured: salesBudget > 0 || profitBudget > 0,
        customBudgetBranches: customBudgetCount,
        splitBudgetBranches: branchCount - customBudgetCount,
      },
      branches: branchRows.sort((a, b) => b.salesActual - a.salesActual),
      note:
        customBudgetCount > 0
          ? `Budget vs actual — ${customBudgetCount} branch(es) use custom targets; others use even network split.`
          : 'Budget vs actual — network targets split evenly across active branches unless per-branch targets are set.',
    };
  }

  async emailWeeklyDigest(tenantId: string, toEmail?: string) {
    let recipient = toEmail?.trim();
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);
    if (!recipient) recipient = cfg.weeklyDigestEmailTo?.trim();
    if (!recipient) {
      throw new BadRequestException('Digest email required — set in automation settings or pass toEmail');
    }

    const [dashboard, calendar, reorder, budget] = await Promise.all([
      this.branchOps.getHealthAlerts(tenantId),
      this.branchOps.filingCalendar(tenantId),
      this.branchOps.reorderSuggestions(tenantId),
      this.budgetVsActual(tenantId),
    ]);

    const dueSoon = calendar.events.filter((e) => e.status === 'due_soon' || e.status === 'overdue').slice(0, 6);
    const alertLines = (dashboard.alerts ?? [])
      .slice(0, 8)
      .map((a) => `<li><strong>${a.title}</strong> — ${a.message}</li>`)
      .join('');
    const filingLines = dueSoon.map((e) => `<li>${e.label} — due ${e.dueDate}</li>`).join('');
    const lowStock = reorder.suggestions
      .slice(0, 5)
      .map((s) => `<li>${s.branchName}: ${s.lowSkus.length} SKU(s) below threshold</li>`)
      .join('');

    const net = budget.network ?? {};
    const budgetConfigured = net.budgetConfigured === true;
    const behindBranches = (budget.branches ?? [])
      .filter((b) => b.performanceTag === 'BEHIND')
      .slice(0, 5);
    const budgetLines = budgetConfigured
      ? `
      <h3>MTD budget variance (${budget.month})</h3>
      <ul>
        <li>Sales: ${inr(Number(net.salesActual ?? 0))} vs ${inr(Number(net.salesBudget ?? 0))} (${Number(net.salesVariancePct ?? 0) > 0 ? '+' : ''}${Number(net.salesVariancePct ?? 0)}%)</li>
        <li>Profit: ${inr(Number(net.profitActual ?? 0))} vs ${inr(Number(net.profitBudget ?? 0))} (${Number(net.profitVariancePct ?? 0) > 0 ? '+' : ''}${Number(net.profitVariancePct ?? 0)}%)</li>
        <li>Branches behind target: ${behindBranches.length}</li>
      </ul>
      ${
        behindBranches.length
          ? `<ul>${behindBranches.map((b) => `<li>${b.name}: sales ${Number(b.salesVariancePct ?? 0)}%, profit ${Number(b.profitVariancePct ?? 0)}%</li>`).join('')}</ul>`
          : ''
      }`
      : '';

    const { mailCfg, settings: mfgSettings } = await this.resolveMfgMailConfig(tenantId);
    const html = `
      <h2>Retail branches — weekly digest</h2>
      <p>${mfgSettings.businessName} · ${calendar.today} (IST)</p>
      <h3>Summary</h3>
      <ul>
        <li>MTD sales: ${inr(dashboard.summary.monthSales ?? 0)}</li>
        <li>Active branches: ${dashboard.summary.branchCount ?? 0}</li>
        <li>Health alerts: ${dashboard.summary.alertCount ?? 0} (${dashboard.summary.criticalCount ?? 0} critical)</li>
        <li>Low-stock branches: ${reorder.suggestions.length}</li>
      </ul>
      ${budgetLines}
      ${alertLines ? `<h3>Alerts</h3><ul>${alertLines}</ul>` : ''}
      ${filingLines ? `<h3>Filing deadlines</h3><ul>${filingLines}</ul>` : ''}
      ${lowStock ? `<h3>Reorder needed</h3><ul>${lowStock}</ul>` : ''}
      <p style="color:#57534e;font-size:12px">Weekly operations digest from Vedic Hivery retail branches module.</p>
    `;

    const budgetText = budgetConfigured
      ? ` Sales variance ${Number(net.salesVariancePct ?? 0)}%.`
      : '';
    const sent = await this.email.sendWorkspaceEmail(mailCfg, {
      to: recipient,
      subject: `Retail branches weekly digest — ${mfgSettings.businessName}`,
      html,
      text: `Weekly digest: ${dashboard.summary.alertCount ?? 0} alerts, MTD sales ${inr(dashboard.summary.monthSales ?? 0)}.${budgetText}`,
    });

    return { sent: true, to: recipient, messageId: sent.messageId };
  }

  async branchAnalytics(tenantId: string) {
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true, branchType: true },
    });
    const branchIds = branches.map((b) => b.id);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const bills = branchIds.length
      ? await this.prisma.manufactureSupplyBill.findMany({
          where: {
            tenantId,
            retailBranchId: { in: branchIds },
            billDate: { gte: start },
          },
          select: { retailBranchId: true, billDate: true, grandTotal: true },
        })
      : [];

    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const monthlyTrend = months.map((month) => {
      const [y, m] = month.split('-').map(Number);
      const monthStart = new Date(y, m - 1, 1);
      const monthEnd = new Date(y, m, 0, 23, 59, 59, 999);
      const monthBills = bills.filter(
        (b) => b.retailBranchId && b.billDate >= monthStart && b.billDate <= monthEnd,
      );
      const sales = round2(monthBills.reduce((s, b) => s + Number(b.grandTotal), 0));
      return {
        month,
        sales,
        bills: monthBills.length,
        branchesActive: new Set(monthBills.map((b) => b.retailBranchId)).size,
      };
    });

    const sumByBranchMonth = (month: string) => {
      const [y, m] = month.split('-').map(Number);
      const monthStart = new Date(y, m - 1, 1);
      const monthEnd = new Date(y, m, 0, 23, 59, 59, 999);
      const map = new Map<string, number>();
      for (const b of bills) {
        if (!b.retailBranchId || b.billDate < monthStart || b.billDate > monthEnd) continue;
        map.set(b.retailBranchId, (map.get(b.retailBranchId) ?? 0) + Number(b.grandTotal));
      }
      return map;
    };

    const currentMonth = months[months.length - 1];
    const priorMonth = months[months.length - 2];
    const currentMap = sumByBranchMonth(currentMonth);
    const priorMap = sumByBranchMonth(priorMonth);

    const branchRanking = branches
      .map((b) => {
        const monthSales = round2(currentMap.get(b.id) ?? 0);
        const priorSales = round2(priorMap.get(b.id) ?? 0);
        const growthPct =
          priorSales > 0 ? round2(((monthSales - priorSales) / priorSales) * 100) : monthSales > 0 ? 100 : 0;
        return {
          branchId: b.id,
          code: b.code,
          name: b.name,
          branchType: b.branchType,
          monthSales,
          priorMonthSales: priorSales,
          growthPct,
        };
      })
      .sort((a, b) => b.monthSales - a.monthSales);

    const total6m = round2(monthlyTrend.reduce((s, m) => s + m.sales, 0));
    const currentTotal = monthlyTrend[monthlyTrend.length - 1]?.sales ?? 0;
    const priorTotal = monthlyTrend[monthlyTrend.length - 2]?.sales ?? 0;

    return {
      months,
      monthlyTrend,
      branchRanking,
      summary: {
        branchCount: branches.length,
        totalSales6m: total6m,
        avgMonthlySales: round2(total6m / Math.max(monthlyTrend.length, 1)),
        currentMonthSales: currentTotal,
        priorMonthSales: priorTotal,
        monthOverMonthGrowthPct:
          priorTotal > 0 ? round2(((currentTotal - priorTotal) / priorTotal) * 100) : currentTotal > 0 ? 100 : 0,
        topBranch: branchRanking[0] ?? null,
      },
      benchmarks: this.buildTypeBenchmarks(branchRanking),
    };
  }

  async branchAnalyticsForBranch(tenantId: string, branchId: string) {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId, status: 'ACTIVE' },
      select: { id: true, code: true, name: true, branchType: true },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        billDate: { gte: start },
        status: { not: 'CANCELLED' },
      },
      select: {
        billDate: true,
        grandTotal: true,
        paymentMode: true,
        amountPaid: true,
        payments: { select: { amount: true, paymentMode: true } },
      },
    });

    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const monthlyTrend = months.map((month) => {
      const [y, m] = month.split('-').map(Number);
      const monthStart = new Date(y, m - 1, 1);
      const monthEnd = new Date(y, m, 0, 23, 59, 59, 999);
      const monthBills = bills.filter((b) => b.billDate >= monthStart && b.billDate <= monthEnd);
      const sales = round2(monthBills.reduce((s, b) => s + Number(b.grandTotal), 0));
      const cashSales = round2(
        monthBills.reduce((s, b) => s + billPaymentBreakdown(b).cash, 0),
      );
      return { month, sales, bills: monthBills.length, cashSales };
    });

    const currentMonth = months[months.length - 1];
    const priorMonth = months[months.length - 2];
    const sumMonth = (month: string) => {
      const [y, m] = month.split('-').map(Number);
      const monthStart = new Date(y, m - 1, 1);
      const monthEnd = new Date(y, m, 0, 23, 59, 59, 999);
      return round2(
        bills
          .filter((b) => b.billDate >= monthStart && b.billDate <= monthEnd)
          .reduce((s, b) => s + Number(b.grandTotal), 0),
      );
    };
    const currentTotal = sumMonth(currentMonth);
    const priorTotal = sumMonth(priorMonth);

    const last30 = new Date(now);
    last30.setDate(last30.getDate() - 30);
    const recentBills = bills.filter((b) => b.billDate >= last30);

    return {
      branch,
      months,
      monthlyTrend,
      summary: {
        totalSales6m: round2(monthlyTrend.reduce((s, m) => s + m.sales, 0)),
        currentMonthSales: currentTotal,
        priorMonthSales: priorTotal,
        monthOverMonthGrowthPct:
          priorTotal > 0 ? round2(((currentTotal - priorTotal) / priorTotal) * 100) : currentTotal > 0 ? 100 : 0,
        billsLast30Days: recentBills.length,
        salesLast30Days: round2(recentBills.reduce((s, b) => s + Number(b.grandTotal), 0)),
      },
    };
  }

  private buildTypeBenchmarks(
    ranking: Array<{
      branchId: string;
      code: string;
      name: string;
      branchType: string;
      monthSales: number;
      priorMonthSales: number;
      growthPct: number;
    }>,
  ) {
    const types = ['DIRECT', 'CHANNEL_PARTNER', 'MOVING'] as const;
    const byType = new Map<string, { count: number; sales: number }>();
    for (const row of ranking) {
      const agg = byType.get(row.branchType) ?? { count: 0, sales: 0 };
      agg.count += 1;
      agg.sales += row.monthSales;
      byType.set(row.branchType, agg);
    }

    const typeAverages = types.map((type) => {
      const agg = byType.get(type) ?? { count: 0, sales: 0 };
      return {
        branchType: type,
        branchCount: agg.count,
        avgMonthSales: agg.count ? round2(agg.sales / agg.count) : 0,
      };
    });

    const branches = ranking.map((row) => {
      const typeAvg = typeAverages.find((t) => t.branchType === row.branchType)?.avgMonthSales ?? 0;
      const vsTypeAvgPct =
        typeAvg > 0 ? round2(((row.monthSales - typeAvg) / typeAvg) * 100) : row.monthSales > 0 ? 100 : 0;
      return {
        ...row,
        typeAvgMonthSales: typeAvg,
        vsTypeAvgPct,
        performanceTag:
          vsTypeAvgPct >= 10 ? 'ABOVE_AVG' : vsTypeAvgPct <= -10 ? 'BELOW_AVG' : 'ON_PAR',
      };
    });

    return { typeAverages, branches };
  }

  async branchComparison(tenantId: string, from?: string, to?: string) {
    const { start, end, from: fromStr, to: toStr } = this.parseRange(from, to);

    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true, branchType: true, city: true, state: true },
    });

    const rows = await Promise.all(
      branches.map(async (b) => {
        const bills = await this.prisma.manufactureSupplyBill.findMany({
          where: { tenantId, retailBranchId: b.id, billDate: { gte: start, lte: end } },
          select: { grandTotal: true },
        });
        const sales = round2(bills.reduce((s, x) => s + Number(x.grandTotal), 0));
        const billCount = bills.length;
        return {
          branchId: b.id,
          code: b.code,
          name: b.name,
          branchType: b.branchType,
          city: b.city,
          state: b.state,
          sales,
          billCount,
          avgBill: billCount ? round2(sales / billCount) : 0,
        };
      }),
    );

    const totalSales = round2(rows.reduce((s, r) => s + r.sales, 0));
    const networkAvg = rows.length ? round2(totalSales / rows.length) : 0;
    const topSales = rows.length ? Math.max(...rows.map((r) => r.sales)) : 0;

    const ranked = rows
      .map((r) => ({
        ...r,
        sharePct: totalSales > 0 ? round2((r.sales / totalSales) * 100) : 0,
        vsNetworkAvgPct:
          networkAvg > 0 ? round2(((r.sales - networkAvg) / networkAvg) * 100) : r.sales > 0 ? 100 : 0,
        vsTopBranchPct: topSales > 0 ? round2((r.sales / topSales) * 100) : 0,
      }))
      .sort((a, b) => b.sales - a.sales)
      .map((r, i) => ({ ...r, rank: i + 1 }));

    return {
      period: { from: fromStr, to: toStr },
      summary: {
        branchCount: rows.length,
        totalSales,
        networkAvgSales: networkAvg,
        topBranchSales: topSales,
        totalBills: rows.reduce((s, r) => s + r.billCount, 0),
      },
      branches: ranked,
      note: 'Branch-to-branch comparison — counter sales in period. Use for outlet benchmarking.',
    };
  }

  async gstFilingPack(tenantId: string, month: string) {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m || m < 1 || m > 12) {
      throw new BadRequestException('month must be YYYY-MM');
    }
    const from = `${month}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${month}-${String(lastDay).padStart(2, '0')}`;

    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });

    const hsnAgg = new Map<
      string,
      { hsnCode: string; taxable: number; tax: number; quantity: number }
    >();
    const branchRows: Array<Record<string, string | number>> = [];

    for (const branch of branches) {
      const slice = await this.branchGstr1Slice(tenantId, branch.id, from, to);
      const summary = slice.summary as Record<string, number>;
      branchRows.push({
        branchCode: branch.code,
        branchName: branch.name,
        branchType: branch.branchType,
        invoiceCount: summary.invoiceCount ?? 0,
        taxable: summary.taxable ?? 0,
        cgst: summary.cgst ?? 0,
        sgst: summary.sgst ?? 0,
        igst: summary.igst ?? 0,
        grandTotal: summary.grandTotal ?? 0,
      });
      for (const h of slice.hsnBreakdown as Array<Record<string, number | string>>) {
        const key = String(h.hsnCode ?? 'NA');
        const row = hsnAgg.get(key) ?? { hsnCode: key, taxable: 0, tax: 0, quantity: 0 };
        row.taxable += Number(h.taxable ?? 0);
        row.tax += Number(h.tax ?? 0);
        row.quantity += Number(h.quantity ?? 0);
        hsnAgg.set(key, row);
      }
    }

    const hsnCsv = rowsToCsv(
      ['HSN', 'Quantity', 'Taxable', 'Tax'],
      [...hsnAgg.values()].map((h) => [
        h.hsnCode,
        String(round2(h.quantity)),
        String(round2(h.taxable)),
        String(round2(h.tax)),
      ]),
    );

    const branchGstrCsv = rowsToCsv(
      ['Branch Code', 'Branch Name', 'Type', 'Invoices', 'Taxable', 'CGST', 'SGST', 'IGST', 'Grand Total'],
      branchRows.map((r) => [
        String(r.branchCode),
        String(r.branchName),
        String(r.branchType),
        String(r.invoiceCount),
        String(r.taxable),
        String(r.cgst),
        String(r.sgst),
        String(r.igst),
        String(r.grandTotal),
      ]),
    );

    const [performance, tds, sales] = await Promise.all([
      this.exportPerformanceCsv(tenantId, from, to),
      this.exportTdsCsv(tenantId, month),
      this.exportSalesCsv(tenantId, { from, to }),
    ]);

    const totalTaxable = round2(branchRows.reduce((s, r) => s + Number(r.taxable), 0));
    const totalTax = round2(
      branchRows.reduce((s, r) => s + Number(r.cgst) + Number(r.sgst) + Number(r.igst), 0),
    );

    return {
      month,
      period: { from, to },
      summary: {
        branchCount: branches.length,
        invoiceCount: branchRows.reduce((s, r) => s + Number(r.invoiceCount), 0),
        taxable: totalTaxable,
        totalTax,
        grandTotal: round2(branchRows.reduce((s, r) => s + Number(r.grandTotal), 0)),
      },
      branchBreakdown: branchRows.map((r) => ({
        branchCode: r.branchCode,
        branchName: r.branchName,
        branchType: r.branchType,
        invoiceCount: Number(r.invoiceCount),
        taxable: Number(r.taxable),
        cgst: Number(r.cgst),
        sgst: Number(r.sgst),
        igst: Number(r.igst),
        grandTotal: Number(r.grandTotal),
      })),
      files: [
        { key: 'gstr1-hsn', label: 'GSTR-1 HSN (all branches)', filename: `branch-gstr1-hsn-${month}.csv`, csv: hsnCsv },
        { key: 'gstr1-branches', label: 'GSTR-1 by branch', filename: `branch-gstr1-by-branch-${month}.csv`, csv: branchGstrCsv },
        { key: 'performance', label: 'Branch P&L performance', filename: performance.filename, csv: performance.csv },
        { key: 'tds', label: 'Partner TDS (194H)', filename: tds.filename, csv: tds.csv },
        { key: 'sales', label: 'Branch sales register', filename: sales.filename, csv: sales.csv },
      ],
      checklist: [
        { id: 'merge-ho', label: 'Merge branch B2C totals with head office GSTR-1 before portal upload', done: false },
        { id: 'hsn-table12', label: 'Verify HSN Table 12 quantities with physical dispatch records', done: false },
        { id: 'tds-deposit', label: 'Deposit partner TDS u/s 194H and issue Form 16A', done: false },
        { id: 'pl-reconcile', label: 'Reconcile branch P&L with company books', done: false },
        { id: 'ca-review', label: 'CA sign-off on net branch profit figures', done: false },
      ],
      note:
        'GST filing pack for retail branches — B2C counter sales per godown. Not a substitute for full GSTR-1 JSON export from main manufacturing GST module.',
    };
  }

  async gstFilingSummary(tenantId: string, month: string) {
    const pack = await this.gstFilingPack(tenantId, month);
    const hsnFile = pack.files.find((f) => f.key === 'gstr1-hsn');
    const topHsn: Array<{ hsnCode: string; quantity: number; taxable: number; tax: number }> = [];
    if (hsnFile?.csv) {
      const lines = hsnFile.csv.split('\n').slice(1).filter(Boolean);
      for (const line of lines.slice(0, 12)) {
        const [hsnCode, quantity, taxable, tax] = line.split(',');
        if (!hsnCode) continue;
        topHsn.push({
          hsnCode,
          quantity: Number(quantity),
          taxable: Number(taxable),
          tax: Number(tax),
        });
      }
    }

    return {
      month: pack.month,
      period: pack.period,
      summary: pack.summary,
      branches: pack.branchBreakdown,
      topHsn,
      checklist: pack.checklist,
      note: pack.note,
    };
  }

  async emailGstFilingPack(tenantId: string, month: string, toEmail?: string) {
    let recipient = toEmail?.trim();
    if (!recipient) {
      const cfg = await this.branches.getBranchConfig(tenantId);
      recipient = cfg.branchConfig.gstFilingEmailTo?.trim();
    }
    if (!recipient) {
      throw new BadRequestException('CA email required — set in automation settings or pass toEmail');
    }

    const pack = await this.gstFilingPack(tenantId, month);
    const { mailCfg, settings } = await this.resolveMfgMailConfig(tenantId);
    const summary = pack.summary;

    const branchRows = (pack.branchBreakdown ?? [])
      .map(
        (b) => `<tr>
          <td>${b.branchName} (${b.branchCode})</td>
          <td align="right">${b.invoiceCount}</td>
          <td align="right">${inr(b.taxable)}</td>
          <td align="right">${inr(b.grandTotal)}</td>
        </tr>`,
      )
      .join('');

    const html = `
      <h2>Retail branches — GST filing pack</h2>
      <p>${settings.businessName} · ${month}</p>
      <p>Taxable ${inr(summary.taxable)} · Tax ${inr(summary.totalTax)} · Grand total ${inr(summary.grandTotal)}</p>
      <table cellpadding="6" cellspacing="0" border="1" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">
        <thead>
          <tr><th>Branch</th><th>Invoices</th><th>Taxable</th><th>Grand total</th></tr>
        </thead>
        <tbody>${branchRows}</tbody>
      </table>
      <p style="margin-top:12px;font-size:12px;color:#57534e">
        ${pack.files.length} CSV file(s) attached. Merge branch B2C totals with head office GSTR-1 before portal upload.
      </p>
      <p style="color:#57534e;font-size:12px">${pack.note}</p>
    `;

    const sent = await this.email.sendWorkspaceEmail(mailCfg, {
      to: recipient,
      subject: `GST filing pack — ${month} — ${settings.businessName}`,
      html,
      text: `GST filing pack ${month}: taxable ${inr(summary.taxable)}, tax ${inr(summary.totalTax)}`,
      attachments: pack.files
        .filter((f) => f.csv)
        .map((f) => ({ filename: f.filename, content: f.csv })),
    });

    return {
      sent: true,
      to: recipient,
      month,
      attachmentCount: pack.files.length,
      messageId: sent.messageId,
    };
  }

  async branchGstr1Slice(tenantId: string, branchId: string, from?: string, to?: string) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const { start, end, from: fromStr, to: toStr } = this.parseRange(from, to);

    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    const warehouse = branch.warehouseId
      ? await this.prisma.warehouse.findFirst({
          where: { id: branch.warehouseId, tenantId },
          include: { branch: { select: { name: true, state: true } } },
        })
      : null;

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { tenantId, retailBranchId: branchId, billDate: { gte: start, lte: end } },
      include: { lines: true },
      orderBy: { billDate: 'asc' },
    });

    const invoices = bills.map((b) => {
      const taxable = Number(b.subtotal);
      const tax = Number(b.taxAmount);
      const cgst = round2(tax / 2);
      const sgst = round2(tax / 2);
      return {
        billNo: b.billNo,
        billDate: b.billDate.toISOString().slice(0, 10),
        customerName: b.customerName,
        paymentMode: b.paymentMode,
        taxable,
        tax,
        cgst,
        sgst,
        igst: 0,
        grandTotal: Number(b.grandTotal),
        lineCount: b.lines.length,
        hsnLines: b.lines.map((l) => ({
          hsnCode: l.hsnCode,
          productName: l.productName,
          quantity: Number(l.quantity),
          taxableAmount: Number(l.taxableAmount),
          taxAmount: Number(l.taxAmount),
          gstPercent: Number(l.gstPercent),
        })),
      };
    });

    const hsnMap = new Map<
      string,
      { hsnCode: string; taxable: number; tax: number; quantity: number }
    >();
    for (const inv of invoices) {
      for (const line of inv.hsnLines) {
        const key = line.hsnCode ?? 'NA';
        const row = hsnMap.get(key) ?? { hsnCode: key, taxable: 0, tax: 0, quantity: 0 };
        row.taxable += line.taxableAmount;
        row.tax += line.taxAmount;
        row.quantity += line.quantity;
        hsnMap.set(key, row);
      }
    }

    const summary = {
      invoiceCount: invoices.length,
      taxable: round2(invoices.reduce((s, i) => s + i.taxable, 0)),
      totalTax: round2(invoices.reduce((s, i) => s + i.tax, 0)),
      cgst: round2(invoices.reduce((s, i) => s + i.cgst, 0)),
      sgst: round2(invoices.reduce((s, i) => s + i.sgst, 0)),
      igst: 0,
      grandTotal: round2(invoices.reduce((s, i) => s + i.grandTotal, 0)),
    };

    return {
      period: { from: fromStr, to: toStr },
      branch: {
        id: branch.id,
        code: branch.code,
        name: branch.name,
        state: branch.state,
      },
      placeOfSupply: {
        gstin: warehouse?.gstin ?? null,
        warehouseName: warehouse?.name ?? null,
        state: warehouse?.state ?? branch.state,
      },
      summary,
      hsnBreakdown: [...hsnMap.values()].map((h) => ({
        ...h,
        taxable: round2(h.taxable),
        tax: round2(h.tax),
        quantity: round2(h.quantity),
      })),
      invoices,
      filingNote:
        'Branch GSTR-1 slice — B2C retail counter sales at this godown. Merge with head office GSTR-1 before portal filing. Verify HSN Table 12 with CA.',
    };
  }

  private resolvePosStateCode(state: string | null | undefined, gstin: string | null | undefined) {
    const fromGstin = stateCodeFromGstin(gstin);
    if (fromGstin) return fromGstin;
    const needle = normalizeState(state);
    if (!needle) return '27';
    for (const [code, name] of Object.entries(GST_STATE_CODE_NAMES)) {
      if (normalizeState(name).includes(needle) || needle.includes(normalizeState(name))) {
        return code;
      }
    }
    return '27';
  }

  async branchGstr1JsonExport(tenantId: string, branchId: string, month: string) {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m || m < 1 || m > 12) {
      throw new BadRequestException('month must be YYYY-MM');
    }
    const from = `${month}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${month}-${String(lastDay).padStart(2, '0')}`;

    const slice = await this.branchGstr1Slice(tenantId, branchId, from, to);
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const place = slice.placeOfSupply as { gstin?: string | null; state?: string | null };
    const branch = slice.branch as { code: string; name: string; state?: string | null };
    const gstin = (place.gstin ?? settings?.gstin ?? '').trim() || null;
    const pos = this.resolvePosStateCode(place.state ?? branch.state, gstin);
    const retPeriod = `${String(m).padStart(2, '0')}${y}`;

    const b2csMap = new Map<
      number,
      { rt: number; txval: number; iamt: number; camt: number; samt: number; csamt: number }
    >();
    const invoices = slice.invoices as Array<{
      hsnLines: Array<{ gstPercent: number; taxableAmount: number; taxAmount: number }>;
    }>;

    for (const inv of invoices) {
      for (const line of inv.hsnLines) {
        const rt = round2(Number(line.gstPercent));
        const row = b2csMap.get(rt) ?? { rt, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 };
        const tax = Number(line.taxAmount);
        row.txval += Number(line.taxableAmount);
        row.camt += round2(tax / 2);
        row.samt += round2(tax / 2);
        b2csMap.set(rt, row);
      }
    }

    const b2cs = [...b2csMap.values()].map((r) => ({
      pos,
      typ: 'OE',
      rt: r.rt,
      txval: round2(r.txval),
      iamt: round2(r.iamt),
      camt: round2(r.camt),
      samt: round2(r.samt),
      csamt: round2(r.csamt),
    }));

    const hsn = (slice.hsnBreakdown as Array<Record<string, number | string>>).map((h) => {
      const tax = Number(h.tax ?? 0);
      const taxable = Number(h.taxable ?? 0);
      const qty = Number(h.quantity ?? 0);
      const rt = taxable > 0 ? round2((tax / taxable) * 100) : 0;
      return {
        hsn_sc: String(h.hsnCode ?? 'NA'),
        uqc: 'NOS',
        qty: round2(qty),
        rt,
        txval: round2(taxable),
        iamt: 0,
        camt: round2(tax / 2),
        samt: round2(tax / 2),
        csamt: 0,
      };
    });

    const summary = slice.summary as Record<string, number>;

    return {
      version: '1.0',
      exportType: 'BRANCH_GSTR1_B2C_SLICE',
      gstin,
      ret_period: retPeriod,
      fp: month,
      branch: { code: branch.code, name: branch.name, placeOfSupply: pos },
      b2cs,
      hsn,
      doc_issue: {
        doc_det: [
          {
            doc_num: 1,
            docs: [{ num: summary.invoiceCount ?? 0, from: '1', to: String(summary.invoiceCount ?? 0) }],
          },
        ],
      },
      summary,
      note:
        'Branch B2C GSTR-1 JSON slice for CA offline merge. Not a complete GSTR-1 JSON — combine with head office B2B and stock transfer invoices before portal upload.',
      generatedAt: new Date().toISOString(),
    };
  }

  async consolidatedGstr1JsonExport(tenantId: string, month: string) {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m || m < 1 || m > 12) {
      throw new BadRequestException('month must be YYYY-MM');
    }

    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true },
    });

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const gstin = settings?.gstin?.trim() || null;
    const retPeriod = `${String(m).padStart(2, '0')}${y}`;

    const b2csMap = new Map<
      string,
      { pos: string; rt: number; txval: number; camt: number; samt: number }
    >();
    const hsnMap = new Map<
      string,
      { hsn_sc: string; qty: number; txval: number; camt: number; samt: number; rt: number }
    >();

    const branchSummaries: Array<{
      branchId: string;
      code: string;
      name: string;
      invoiceCount: number;
      taxable: number;
      totalTax: number;
    }> = [];

    let totalInvoices = 0;
    let totalTaxable = 0;
    let totalTax = 0;

    for (const b of branches) {
      const exp = await this.branchGstr1JsonExport(tenantId, b.id, month);
      const summary = exp.summary as Record<string, number>;
      branchSummaries.push({
        branchId: b.id,
        code: b.code,
        name: b.name,
        invoiceCount: summary.invoiceCount ?? 0,
        taxable: summary.taxable ?? 0,
        totalTax: summary.totalTax ?? 0,
      });
      totalInvoices += summary.invoiceCount ?? 0;
      totalTaxable += summary.taxable ?? 0;
      totalTax += summary.totalTax ?? 0;

      for (const row of exp.b2cs as Array<Record<string, number | string>>) {
        const key = `${row.pos}|${row.rt}`;
        const agg = b2csMap.get(key) ?? {
          pos: String(row.pos),
          rt: Number(row.rt),
          txval: 0,
          camt: 0,
          samt: 0,
        };
        agg.txval += Number(row.txval);
        agg.camt += Number(row.camt);
        agg.samt += Number(row.samt);
        b2csMap.set(key, agg);
      }

      for (const row of exp.hsn as Array<Record<string, number | string>>) {
        const key = String(row.hsn_sc);
        const agg = hsnMap.get(key) ?? {
          hsn_sc: key,
          qty: 0,
          txval: 0,
          camt: 0,
          samt: 0,
          rt: Number(row.rt),
        };
        agg.qty += Number(row.qty);
        agg.txval += Number(row.txval);
        agg.camt += Number(row.camt);
        agg.samt += Number(row.samt);
        hsnMap.set(key, agg);
      }
    }

    const b2cs = [...b2csMap.values()].map((r) => ({
      pos: r.pos,
      typ: 'OE',
      rt: round2(r.rt),
      txval: round2(r.txval),
      iamt: 0,
      camt: round2(r.camt),
      samt: round2(r.samt),
      csamt: 0,
    }));

    const hsn = [...hsnMap.values()].map((h) => ({
      hsn_sc: h.hsn_sc,
      uqc: 'NOS',
      qty: round2(h.qty),
      rt: h.rt,
      txval: round2(h.txval),
      iamt: 0,
      camt: round2(h.camt),
      samt: round2(h.samt),
      csamt: 0,
    }));

    return {
      version: '1.0',
      exportType: 'CONSOLIDATED_BRANCH_GSTR1_B2C',
      gstin,
      ret_period: retPeriod,
      fp: month,
      branchCount: branches.length,
      branches: branchSummaries,
      b2cs,
      hsn,
      doc_issue: {
        doc_det: [
          {
            doc_num: 1,
            docs: [{ num: totalInvoices, from: '1', to: String(totalInvoices) }],
          },
        ],
      },
      summary: {
        branchCount: branches.length,
        invoiceCount: totalInvoices,
        taxable: round2(totalTaxable),
        totalTax: round2(totalTax),
        grandTotal: round2(totalTaxable + totalTax),
      },
      note:
        'Consolidated branch B2C GSTR-1 JSON — merge with head office B2B before portal upload. Per-branch slices available separately.',
      generatedAt: new Date().toISOString(),
    };
  }

  async partnerScorecards(tenantId: string, month?: string) {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(now);
    const defaultMonth = `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}`;
    const periodKey = month?.trim() || defaultMonth;
    const [y, m] = periodKey.split('-').map(Number);
    const periodMonth = new Date(y, m - 1, 1);
    const from = `${periodKey}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${periodKey}-${String(lastDay).padStart(2, '0')}`;
    const start = new Date(from);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    const partners = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE', branchType: 'CHANNEL_PARTNER' },
      orderBy: { name: 'asc' },
    });

    if (!partners.length) {
      return {
        month: periodKey,
        summary: { partnerCount: 0, totalSales: 0, totalCommission: 0 },
        partners: [],
        note: 'No active channel partner branches.',
      };
    }

    const partnerIds = partners.map((p) => p.id);
    const [bills, statements, pendingAudits, incentiveRuns] = await Promise.all([
      this.prisma.manufactureSupplyBill.findMany({
        where: {
          tenantId,
          retailBranchId: { in: partnerIds },
          billDate: { gte: start, lte: end },
        },
        select: { retailBranchId: true, grandTotal: true },
      }),
      this.prisma.manufactureRetailBranchCommissionStatement.findMany({
        where: { tenantId, retailBranchId: { in: partnerIds }, periodMonth },
      }),
      this.prisma.manufactureRetailBranchStockAudit.groupBy({
        by: ['retailBranchId'],
        where: {
          tenantId,
          retailBranchId: { in: partnerIds },
          status: { in: ['DRAFT', 'SUBMITTED'] },
        },
        _count: { _all: true },
      }),
      this.prisma.manufactureRetailBranchIncentiveRun.findMany({
        where: {
          tenantId,
          retailBranchId: { in: partnerIds },
          periodMonth,
        },
        select: { retailBranchId: true, status: true, netIncentive: true },
      }),
    ]);

    const salesMap = new Map<string, number>();
    for (const b of bills) {
      if (!b.retailBranchId) continue;
      salesMap.set(
        b.retailBranchId,
        round2((salesMap.get(b.retailBranchId) ?? 0) + Number(b.grandTotal)),
      );
    }

    const stmtMap = new Map(statements.map((s) => [s.retailBranchId, s]));
    const auditMap = new Map(pendingAudits.map((a) => [a.retailBranchId, a._count._all]));
    const incentiveMap = new Map(incentiveRuns.map((r) => [r.retailBranchId, r]));

    const rows = partners.map((p) => {
      const sales = salesMap.get(p.id) ?? 0;
      const stmt = stmtMap.get(p.id);
      const pendingAudit = auditMap.get(p.id) ?? 0;
      const incentive = incentiveMap.get(p.id);
      const commissionAmount = stmt ? Number(stmt.commissionAmount) : 0;
      const netPayable = stmt ? Number(stmt.netPayable) : 0;
      return {
        branchId: p.id,
        code: p.code,
        name: p.name,
        partnerName: p.partnerName,
        partnerPan: p.partnerPan,
        commissionPct: p.commissionPct != null ? Number(p.commissionPct) : 0,
        monthSales: sales,
        billCount: bills.filter((b) => b.retailBranchId === p.id).length,
        commissionAmount,
        tdsAmount: stmt ? Number(stmt.tdsAmount) : 0,
        netPayable,
        hasCommissionStatement: Boolean(stmt),
        pendingAudits: pendingAudit,
        incentiveStatus: incentive?.status ?? null,
      };
    });

    const maxSales = Math.max(...rows.map((r) => r.monthSales), 1);
    const scored = rows
      .map((r) => {
        const salesPts = round2((r.monthSales / maxSales) * 30);
        const compliancePts = r.pendingAudits === 0 ? 40 : 10;
        const commissionPts = r.hasCommissionStatement ? 30 : 0;
        const incentivePts =
          r.incentiveStatus === 'FINALIZED' || r.incentiveStatus === 'PAID'
            ? 30
            : r.incentiveStatus
              ? 15
              : 0;
        return {
          ...r,
          salesPts,
          score: round2(salesPts + compliancePts + commissionPts + incentivePts),
        };
      })
      .sort((a, b) => b.score - a.score)
      .map((r, i) => ({
        ...r,
        rank: i + 1,
        grade: r.score >= 85 ? 'A' : r.score >= 65 ? 'B' : r.score >= 45 ? 'C' : 'D',
      }));

    return {
      month: periodKey,
      summary: {
        partnerCount: scored.length,
        totalSales: round2(scored.reduce((s, r) => s + r.monthSales, 0)),
        totalCommission: round2(scored.reduce((s, r) => s + r.commissionAmount, 0)),
        totalNetPayable: round2(scored.reduce((s, r) => s + r.netPayable, 0)),
        avgScore: round2(scored.reduce((s, r) => s + r.score, 0) / Math.max(scored.length, 1)),
      },
      partners: scored,
      note:
        'Partner scorecard — sales, commission statement, audits & incentives. Grades are operational signals, not legal ratings.',
    };
  }

  async branchExpenses(tenantId: string, branchId: string, from?: string, to?: string) {
    await this.branches.getRetailBranch(tenantId, branchId);
    const { start, end, from: fromStr, to: toStr } = this.parseRange(from, to);

    const baseWhere = {
      tenantId,
      retailBranchId: branchId,
      expenseDate: { gte: start, lte: end },
    };

    const [approved, pending, rejected] = await Promise.all([
      this.prisma.manufactureExpense.findMany({
        where: { ...baseWhere, approvalStatus: 'APPROVED' },
        include: {
          categoryDef: true,
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.manufactureExpense.findMany({
        where: { ...baseWhere, approvalStatus: ManufacturePaymentApprovalStatus.PENDING_APPROVAL },
        include: {
          categoryDef: true,
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.manufactureExpense.findMany({
        where: { ...baseWhere, approvalStatus: 'REJECTED' },
        include: {
          categoryDef: true,
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
    ]);

    const mapExpense = (e: (typeof approved)[number]) => ({
      id: e.id,
      expenseNo: e.expenseNo,
      expenseDate: e.expenseDate.toISOString().slice(0, 10),
      categoryLabel: e.categoryDef?.name ?? e.category.replace(/_/g, ' '),
      amount: Number(e.amount),
      vendorName: e.vendorName,
      description: e.description,
      paidVia: e.paidVia,
      approvalStatus: e.approvalStatus,
      approvalStage: e.approvalStage,
      approvalStageLabel: expenseStageLabel(e.approvalStage),
      receiptUrl: e.receiptUrl,
      receiptFileName: e.receiptFileName,
      employee: e.employee,
      submittedBy: e.employee?.fullName ?? null,
    });

    const approvedTotal = round2(approved.reduce((s, e) => s + Number(e.amount), 0));
    const pendingTotal = round2(pending.reduce((s, e) => s + Number(e.amount), 0));

    return {
      period: { from: fromStr, to: toStr },
      summary: {
        approvedCount: approved.length,
        approvedTotal,
        pendingCount: pending.length,
        pendingTotal,
        count: approved.length,
        total: approvedTotal,
      },
      expenses: approved.map(mapExpense),
      pendingExpenses: pending.map(mapExpense),
      rejectedExpenses: rejected.map(mapExpense),
    };
  }

  /** One branch · one calendar day — sales, stock in, ledger in/out, expenses, approx profit + month context. */
  async branchDailyDeskReport(tenantId: string, branchId: string, date: string) {
    const day = date.slice(0, 10);
    const monthFrom = `${day.slice(0, 7)}-01`;

    const [sales, dayPl, dayExpenses, monthPl, monthExpenses] = await Promise.all([
      this.branches.branchSalesReport(tenantId, { branchId, from: day, to: day }),
      this.branchPlReport(tenantId, branchId, day, day),
      this.branchExpenses(tenantId, branchId, day, day),
      this.branchPlReport(tenantId, branchId, monthFrom, day),
      this.branchExpenses(tenantId, branchId, monthFrom, day),
    ]);

    const productMap = new Map<
      string,
      { productName: string; variantName?: string | null; qty: number; amount: number }
    >();
    const paymentSplit = { cash: 0, upi: 0, bank: 0, other: 0 };

    for (const bill of sales.bills ?? []) {
      const mode = String(bill.paymentMode ?? 'CASH').toUpperCase();
      const amt = Number(bill.grandTotal ?? 0);
      if (mode === 'CASH') paymentSplit.cash += amt;
      else if (mode === 'UPI') paymentSplit.upi += amt;
      else if (mode === 'BANK' || mode === 'CARD') paymentSplit.bank += amt;
      else paymentSplit.other += amt;

      const lines = (bill as { lines?: Array<{ variantId?: string; productName?: string; variantName?: string | null; quantity?: number; lineTotal?: number }> }).lines ?? [];
      for (const l of lines) {
        const key = l.variantId ?? l.productName ?? 'unknown';
        const row = productMap.get(key) ?? {
          productName: l.productName ?? 'Product',
          variantName: l.variantName,
          qty: 0,
          amount: 0,
        };
        row.qty += Number(l.quantity ?? 0);
        row.amount += Number(l.lineTotal ?? 0);
        productMap.set(key, row);
      }
    }

    const { start, end } = this.parseRange(day, day);
    const ledgerRows = await this.prisma.manufactureCashBookEntry.findMany({
      where: {
        tenantId,
        retailBranchId: branchId,
        entryDate: { gte: start, lte: end },
      },
      select: {
        account: true,
        direction: true,
        amount: true,
        sourceType: true,
        narration: true,
        refNo: true,
        entryDate: true,
      },
      orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
    });

    const moneyByAccount: Record<string, { in: number; out: number }> = {};
    let totalIn = 0;
    let totalOut = 0;
    for (const e of ledgerRows) {
      const acc = String(e.account);
      if (!moneyByAccount[acc]) moneyByAccount[acc] = { in: 0, out: 0 };
      const n = Number(e.amount);
      if (e.direction === 'IN') {
        moneyByAccount[acc].in = round2(moneyByAccount[acc].in + n);
        totalIn += n;
      } else {
        moneyByAccount[acc].out = round2(moneyByAccount[acc].out + n);
        totalOut += n;
      }
    }

    const rentMonth = round2(
      monthExpenses.expenses
        .filter((ex) => /rent|lease|occupancy/i.test(`${ex.description ?? ''} ${ex.categoryLabel ?? ''}`))
        .reduce((s, ex) => s + ex.amount, 0),
    );

    const pendingIncentiveRun = await this.prisma.manufactureRetailBranchIncentiveRun.findFirst({
      where: {
        tenantId,
        retailBranchId: branchId,
        periodMonth: { gte: new Date(monthFrom), lte: end },
        status: 'DRAFT',
      },
      select: { id: true, periodMonth: true, netIncentive: true, status: true },
      orderBy: { periodMonth: 'desc' },
    });

    return {
      date: day,
      branch: dayPl.branch,
      sales: {
        billCount: sales.summary?.billCount ?? 0,
        grossTotal: round2(Number(sales.summary?.grandTotal ?? 0)),
        gst: round2(Number(sales.summary?.taxAmount ?? 0)),
        taxable: round2(dayPl.revenue.taxableSales),
        byStaff: sales.byStaff,
        byProduct: [...productMap.values()].sort((a, b) => b.amount - a.amount),
        paymentSplit: {
          cash: round2(paymentSplit.cash),
          upi: round2(paymentSplit.upi),
          bank: round2(paymentSplit.bank),
          other: round2(paymentSplit.other),
        },
        invoices: (sales.bills ?? []).map((b) => ({
          id: b.id,
          billNo: b.billNo,
          billDate: b.billDate,
          customerName: b.customerName,
          grandTotal: Number(b.grandTotal ?? 0),
          taxAmount: Number((b as { taxAmount?: number }).taxAmount ?? 0),
          paymentMode: b.paymentMode,
          paymentLabel: (b as { paymentLabel?: string }).paymentLabel,
          soldByName: b.soldByName,
          soldByCode: b.soldByCode,
        })),
      },
      stockIn: dayPl.stockInflow,
      money: {
        byAccount: moneyByAccount,
        totalIn: round2(totalIn),
        totalOut: round2(totalOut),
        net: round2(totalIn - totalOut),
        ledgerLines: ledgerRows.map((e) => ({
          account: e.account,
          direction: e.direction,
          amount: Number(e.amount),
          sourceType: e.sourceType,
          refNo: e.refNo,
          narration: e.narration,
          entryDate: e.entryDate.toISOString().slice(0, 10),
        })),
      },
      expenses: {
        approvedTotal: dayExpenses.summary?.approvedTotal ?? 0,
        pendingTotal: dayExpenses.summary?.pendingTotal ?? 0,
        items: dayExpenses.expenses,
        pending: dayExpenses.pendingExpenses,
      },
      profit: {
        cogs: dayPl.cogs,
        grossProfit: dayPl.grossProfit,
        operatingExpenses: dayPl.expenses.total,
        netProfit: dayPl.netBranchProfit,
        note: dayPl.note,
      },
      monthBook: {
        from: monthPl.period.from,
        to: monthPl.period.to,
        grossSales: monthPl.revenue.grossSales,
        gstCollected: monthPl.revenue.taxCollected,
        incentivesApproved: monthPl.expenses.incentives,
        incentivesPendingApprox: pendingIncentiveRun
          ? round2(Number(pendingIncentiveRun.netIncentive))
          : 0,
        incentivesPendingStatus: pendingIncentiveRun?.status ?? null,
        branchExpensesApproved: monthPl.expenses.branchExpenses,
        rentAndLease: rentMonth,
        partnerCommission: monthPl.expenses.partnerCommission,
        netProfitMonth: monthPl.netBranchProfit,
        salariesNote:
          'Staff salaries are paid from company payroll (HRM), not branch day book — use month P&L and payroll exports for salary totals.',
      },
    };
  }

  async consolidatedPerformance(tenantId: string, from?: string, to?: string) {
    const { from: fromStr, to: toStr } = this.parseRange(from, to);

    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });

    const rows = await Promise.all(
      branches.map(async (b) => {
        const pl = await this.branchPlReport(tenantId, b.id, fromStr, toStr);
        return {
          branchId: b.id,
          code: b.code,
          name: b.name,
          branchType: b.branchType,
          city: b.city,
          state: b.state,
          billCount: pl.revenue.billCount,
          grossSales: pl.revenue.grossSales,
          grossProfit: pl.grossProfit,
          expenses: pl.expenses.total,
          netBranchProfit: pl.netBranchProfit,
        };
      }),
    );

    const summary = {
      branchCount: rows.length,
      grossSales: round2(rows.reduce((s, r) => s + r.grossSales, 0)),
      grossProfit: round2(rows.reduce((s, r) => s + r.grossProfit, 0)),
      totalExpenses: round2(rows.reduce((s, r) => s + r.expenses, 0)),
      netProfit: round2(rows.reduce((s, r) => s + r.netBranchProfit, 0)),
    };

    return {
      period: { from: fromStr, to: toStr },
      summary,
      branches: rows.sort((a, b) => b.netBranchProfit - a.netBranchProfit),
      note: 'Consolidated branch performance — management view. Reconcile with company books before tax filing.',
    };
  }

  async gstr3bReconciliationHints(tenantId: string, month: string) {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m || m < 1 || m > 12) {
      throw new BadRequestException('month must be YYYY-MM');
    }
    const from = `${month}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const to = `${month}-${String(lastDay).padStart(2, '0')}`;
    const start = new Date(from);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    const [summary, gstr3b, branchBills] = await Promise.all([
      this.gstFilingSummary(tenantId, month),
      this.accounting.gstr3bSummary(tenantId, from, to),
      this.prisma.manufactureSupplyBill.findMany({
        where: {
          tenantId,
          retailBranchId: { not: null },
          billDate: { gte: start, lte: end },
          status: { not: ManufactureSupplyBillStatus.CANCELLED },
        },
        select: { gstInvoiceNo: true, subtotal: true, taxAmount: true },
      }),
    ]);

    const branchTaxable = summary.summary?.taxable ?? 0;
    const branchTax = summary.summary?.totalTax ?? 0;
    const table31 = gstr3b.gstr3b.table31;
    const hoOutputTax = round2(
      table31.integratedTax + table31.centralTax + table31.stateTax,
    );
    const hoTaxable = table31.taxable;

    const withGst = branchBills.filter((b) => b.gstInvoiceNo?.trim());
    const withoutGst = branchBills.filter((b) => !b.gstInvoiceNo?.trim());
    const sumTax = (rows: Array<{ taxAmount: unknown }>) =>
      round2(rows.reduce((s, b) => s + Number(b.taxAmount), 0));
    const sumTaxable = (rows: Array<{ subtotal: unknown }>) =>
      round2(rows.reduce((s, b) => s + Number(b.subtotal), 0));

    const branchSharePct =
      hoTaxable > 0 ? round2((branchTaxable / hoTaxable) * 100) : branchTaxable > 0 ? 100 : 0;
    const taxGap = round2(branchTax - sumTax(withGst));

    const hints: Array<{ id: string; severity: 'info' | 'warn' | 'ok'; message: string }> = [];

    if (withoutGst.length > 0) {
      hints.push({
        id: 'missing-gst-invoice',
        severity: 'warn',
        message: `${withoutGst.length} branch counter bill(s) lack GST invoice number — taxable ${inr(sumTaxable(withoutGst))}, tax ${inr(sumTax(withoutGst))}. Include in GSTR-1 B2C or issue tax invoices before filing.`,
      });
    } else if (branchBills.length > 0) {
      hints.push({
        id: 'gst-invoice-ok',
        severity: 'ok',
        message: 'All branch counter bills in period have GST invoice numbers mapped to GSTR-1.',
      });
    }

    if (branchTaxable > 0 && branchSharePct < 5) {
      hints.push({
        id: 'low-branch-share',
        severity: 'info',
        message: `Branch B2C is ${branchSharePct}% of GSTR-3B Table 3.1 taxable — confirm head-office outward includes all godown counter sales.`,
      });
    } else if (branchSharePct >= 5) {
      hints.push({
        id: 'branch-share',
        severity: 'info',
        message: `Branch counter sales are ~${branchSharePct}% of books Table 3.1 taxable (${inr(branchTaxable)} of ${inr(hoTaxable)}).`,
      });
    }

    if (Math.abs(taxGap) > 1) {
      hints.push({
        id: 'tax-variance',
        severity: 'warn',
        message: `Branch pack tax (${inr(branchTax)}) differs from branch bills with GST invoice (${inr(sumTax(withGst))}) by ${inr(Math.abs(taxGap))} — reconcile line items with CA.`,
      });
    }

    const net = gstr3b.gstr3b.netTaxPayable;
    if (net.total > 0) {
      hints.push({
        id: 'net-payable',
        severity: 'info',
        message: `Approx net GST payable for period: ${inr(net.total)} (CGST ${inr(net.cgst)} + SGST ${inr(net.sgst)} + IGST ${inr(net.igst)}). Offset eligible ITC ${inr(gstr3b.gstr3b.table4.eligibleItc)} in Table 4.`,
      });
    }

    return {
      month,
      period: { from, to },
      branchSales: {
        taxable: branchTaxable,
        tax: branchTax,
        invoiceCount: summary.summary?.invoiceCount ?? 0,
        branchCount: summary.summary?.branchCount ?? 0,
      },
      gstr3bTable31: {
        taxable: hoTaxable,
        cgst: table31.centralTax,
        sgst: table31.stateTax,
        igst: table31.integratedTax,
        totalOutputTax: hoOutputTax,
      },
      netTaxPayable: net,
      eligibleItc: gstr3b.gstr3b.table4.eligibleItc,
      gstr1Inclusion: {
        branchBillCount: branchBills.length,
        withGstInvoice: {
          count: withGst.length,
          taxable: sumTaxable(withGst),
          tax: sumTax(withGst),
        },
        withoutGstInvoice: {
          count: withoutGst.length,
          taxable: sumTaxable(withoutGst),
          tax: sumTax(withoutGst),
        },
      },
      branchShareOfTable31Pct: branchSharePct,
      hints,
      checklist: [
        ...gstr3b.filingChecklist,
        'Merge branch B2C HSN with head office GSTR-1 Table 12',
        'Verify branch godown place-of-supply on counter tax invoices',
      ],
      note:
        'Reconciliation hints — branch counter sales vs company GSTR-3B books. Not a substitute for portal GSTR-2B matching or CA sign-off.',
    };
  }

  async exportLeaderboardCsv(tenantId: string, from?: string, to?: string) {
    const data = await this.consolidatedPerformance(tenantId, from, to);
    const headers = [
      'Rank',
      'Branch Code',
      'Branch Name',
      'Type',
      'City',
      'Bills',
      'Gross Sales',
      'Gross Profit',
      'Gross Margin %',
      'Expenses',
      'Net Profit',
      'Net Margin %',
    ];
    const rows = (data.branches as Array<Record<string, unknown>>).map((b, i) => {
      const sales = Number(b.grossSales ?? 0);
      const grossProfit = Number(b.grossProfit ?? 0);
      const net = Number(b.netBranchProfit ?? 0);
      const grossMarginPct = sales > 0 ? round2((grossProfit / sales) * 100) : 0;
      const netMarginPct = sales > 0 ? round2((net / sales) * 100) : 0;
      return [
        String(i + 1),
        String(b.code),
        String(b.name),
        String(b.branchType),
        String(b.city ?? ''),
        String(b.billCount),
        String(b.grossSales),
        String(b.grossProfit),
        String(grossMarginPct),
        String(b.expenses),
        String(b.netBranchProfit),
        String(netMarginPct),
      ];
    });
    const period = data.period as { from: string; to: string };
    return {
      csv: rowsToCsv(headers, rows),
      filename: `branch-profit-leaderboard-${period.from}-${period.to}.csv`,
    };
  }

  async exportPerformanceCsv(tenantId: string, from?: string, to?: string) {
    const data = await this.consolidatedPerformance(tenantId, from, to);
    const headers = ['Branch Code', 'Branch Name', 'Type', 'Bills', 'Gross Sales', 'Gross Profit', 'Expenses', 'Net Profit'];
    const rows = (data.branches as Array<Record<string, unknown>>).map((b) => [
      String(b.code),
      String(b.name),
      String(b.branchType),
      String(b.billCount),
      String(b.grossSales),
      String(b.grossProfit),
      String(b.expenses),
      String(b.netBranchProfit),
    ]);
    const period = data.period as { from: string; to: string };
    return {
      csv: rowsToCsv(headers, rows),
      filename: `branch-performance-${period.from}-${period.to}.csv`,
    };
  }

  async exportTdsCsv(tenantId: string, month: string) {
    const data = await this.branchOps.tdsComplianceReport(tenantId, month);
    const headers = [
      'Branch Code',
      'Branch Name',
      'Partner',
      'PAN',
      'Gross Sales',
      'Commission',
      'TDS %',
      'TDS Amount',
      'Net Payable',
    ];
    const partners = (data.partners ?? []) as Array<Record<string, unknown>>;
    const rows = partners.map((p) => [
      String(p.branchCode),
      String(p.branchName),
      String(p.partnerName ?? ''),
      String(p.partnerPan ?? ''),
      String(p.grossSales),
      String(p.commissionAmount),
      String(p.tdsRatePct),
      String(p.tdsAmount),
      String(p.netPayable),
    ]);
    return { csv: rowsToCsv(headers, rows), filename: `branch-tds-${month}.csv` };
  }

  async exportSalesCsv(
    tenantId: string,
    params: { branchId?: string; from?: string; to?: string },
  ) {
    const data = await this.branches.branchSalesReport(tenantId, params);
    const headers = [
      'Bill No',
      'Date',
      'Branch',
      'Branch code',
      'Customer',
      'Payment',
      'Pay ref / UTR',
      'Total',
      'Status',
    ];
    const bills = (data.bills ?? []) as Array<Record<string, unknown>>;
    const rows = bills.map((b) => {
      const payments = (b.payments ?? []) as Array<{
        paymentMode?: string;
        amount?: number;
        notes?: string | null;
        transactionRef?: string | null;
      }>;
      const upi = payments
        .filter((p) => String(p.paymentMode ?? '').toUpperCase() === 'UPI' && Number(p.amount) > 0)
        .sort((a, b) => Number(b.amount) - Number(a.amount))[0];
      const ref = formatRetailPaymentRefFromTender(
        upi ? { ...upi, amount: upi.amount ?? 0 } : undefined,
      );
      const branch = b.branch as { name?: string; code?: string } | null | undefined;
      return [
        String(b.billNo),
        String(b.billDate),
        String(branch?.name ?? ''),
        String(branch?.code ?? ''),
        String(b.customerName ?? ''),
        String(b.paymentLabel ?? b.paymentMode),
        ref ?? '',
        String(b.grandTotal),
        String(b.status),
      ];
    });
    const period = data.period as { from: string; to: string };
    return {
      csv: rowsToCsv(headers, rows),
      filename: `branch-sales-${period.from}-${period.to}.csv`,
    };
  }

  /** Weighted-average unit cost from company stock transfers received at the branch warehouse. */
  private async branchTransferCostMap(tenantId: string, branchId: string, variantIds: string[]) {
    if (!variantIds.length) return new Map<string, number>();
    const warehouseId = await this.branches.ensureRetailBranchWarehouse(tenantId, branchId);
    const lines = await this.prisma.manufactureStockTransferLine.findMany({
      where: {
        tenantId,
        tenantProductVariantId: { in: variantIds },
        transfer: {
          toWarehouseId: warehouseId,
          status: ManufactureStockTransferStatus.RECEIVED,
        },
      },
      select: { tenantProductVariantId: true, quantity: true, unitCost: true },
    });
    const acc = new Map<string, { qty: number; value: number }>();
    for (const l of lines) {
      const vid = l.tenantProductVariantId;
      const q = Number(l.quantity);
      const c = Number(l.unitCost);
      if (q <= 0) continue;
      const prev = acc.get(vid) ?? { qty: 0, value: 0 };
      acc.set(vid, { qty: prev.qty + q, value: prev.value + q * c });
    }
    const map = new Map<string, number>();
    for (const vid of variantIds) {
      const a = acc.get(vid);
      if (a && a.qty > 0) map.set(vid, round2(a.value / a.qty));
    }
    return map;
  }

  private async variantCostMap(tenantId: string, variantIds: string[]) {
    if (!variantIds.length) return new Map<string, number>();
    const variants = await this.prisma.tenantProductVariant.findMany({
      where: { id: { in: variantIds }, tenantId },
      select: { id: true, tenantProductId: true },
    });
    const productIds = [...new Set(variants.map((v) => v.tenantProductId))];
    const profiles = productIds.length
      ? await this.prisma.manufactureProductProfile.findMany({
          where: { tenantId, tenantProductId: { in: productIds } },
          select: { tenantProductId: true, buyPrice: true },
        })
      : [];
    const profileMap = new Map(
      profiles.map((p) => [p.tenantProductId, p.buyPrice != null ? Number(p.buyPrice) : 0]),
    );
    return new Map(variants.map((v) => [v.id, profileMap.get(v.tenantProductId) ?? 0]));
  }
}
