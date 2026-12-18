import { Injectable } from '@nestjs/common';
import type { TenantContext } from '@gumasta/types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingBranchReportsService } from './manufacturing-branch-reports.service';
import { ManufacturingBranchService } from './manufacturing-branch.service';
import { ManufacturingBranchDiscountService } from './manufacturing-branch-discount.service';
import { ManufacturingAgentEnhanceService } from './manufacturing-agent-enhance.service';
import { istCalendarDate } from './manufacturing-date.util';
import { round2 } from './manufacturing-branch-incentive.util';
import {
  type AgentChatMessage,
  type AgentSessionState,
  buildClarificationResponse,
  detectAgentLanguage,
  needsScopeClarification,
  resolveAgentQuery,
  type AgentReplyLanguage,
} from './manufacturing-agent-conversation.util';
import {
  mergeKeywordAndVectorRag,
  mergeMetricHint,
  retrieveAgentKnowledge,
} from './manufacturing-agent-rag.util';
import { KnowledgeRetrievalService } from '../knowledge/knowledge-retrieval.service';
import {
  agentTopicDeniedMessage,
  agentTopicFromMetric,
  canAccessAgentTopic,
} from './manufacturing-agent-access.util';
import { agentDeskToCsv, agentDeskToPrintHtml } from './manufacturing-agent-export.util';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import {
  formatBranchListForAgent,
  formatStaffListForAgent,
  isCashExaminationIntent,
  loadActiveBranches,
  loadBranchStaff,
  matchBranchFromText,
  matchStaffFromText,
  parseInrAmountFromText,
  periodFromCashExamText,
  runCashExamination,
  type AgentCashExamPayload,
  type AgentCashExamState,
} from './manufacturing-agent-cash-examination.util';
import {
  formatBranchListForPaymentSales,
  isBranchPaymentSalesIntent,
  resolveBranchForPaymentSales,
  resolveBranchPaymentSalesPeriod,
  runBranchPaymentSalesReport,
  type BranchPaymentSalesSession,
} from './manufacturing-agent-branch-payment-sales.util';

export type AgentAskResult = {
  answer: string;
  focus: string;
  suggestions: string[];
  needsClarification: boolean;
  clarifyingQuestions: string[];
  replyOptions: string[];
  session: AgentSessionState;
  understood: boolean;
  periodUsed: { from: string; to: string };
  usedAi?: boolean;
  ragSnippets?: string[];
  cashExam?: AgentCashExamPayload;
  branchPaymentSales?: import('./manufacturing-agent-branch-payment-sales.util').AgentBranchPaymentSalesPayload;
};

export type AgentDeskRow = {
  branchId: string;
  code: string;
  name: string;
  branchType: string;
  legalEntityId: string | null;
  legalEntityName: string | null;
  billCount: number;
  grossSales: number;
  taxCollected: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
};

export type AgentDeskPayload = {
  period: { from: string; to: string };
  scope: { legalEntityId: string | null; label: string };
  totals: {
    grossSales: number;
    taxCollected: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
    billCount: number;
  };
  gst: {
    outputTaxCollected: number;
    taxableHint: string;
    filingNote: string;
  };
  byLegalEntity: Array<{
    legalEntityId: string | null;
    legalName: string;
    isPrimary: boolean;
    totals: AgentDeskPayload['totals'];
    branches: AgentDeskRow[];
  }>;
  branches: AgentDeskRow[];
  lowestSalesBranches: AgentDeskRow[];
  topNetProfitBranches: AgentDeskRow[];
  attendance: {
    activeEmployees: number;
    marked: number;
    present: number;
    absent: number;
    leave: number;
    notMarked: number;
    rows: Array<{ name: string; code: string; status: string }>;
    absentNames: string[];
    leaveNames: string[];
    notMarkedNames: string[];
  };
  note: string;
};

function inr(n: number) {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

@Injectable()
export class ManufacturingAgentDeskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branchReports: ManufacturingBranchReportsService,
    private readonly branches: ManufacturingBranchService,
    private readonly branchDiscount: ManufacturingBranchDiscountService,
    private readonly enhance: ManufacturingAgentEnhanceService,
    private readonly treasury: ManufacturingTreasuryService,
    private readonly knowledge: KnowledgeRetrievalService,
  ) {}

  exportDeskCsv(desk: AgentDeskPayload) {
    const from = desk.period.from;
    const to = desk.period.to;
    return {
      csv: agentDeskToCsv(desk),
      filename: `gumasta-agent-desk-${from}-${to}.csv`,
    };
  }

  exportDeskPdfHtml(desk: AgentDeskPayload) {
    const from = desk.period.from;
    const to = desk.period.to;
    return {
      html: agentDeskToPrintHtml(desk),
      filename: `gumasta-agent-desk-${from}-${to}.html`,
    };
  }

  async listScopeEntities(tenantId: string) {
    return this.prisma.legalEntity.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true, legalName: true, isPrimary: true },
      orderBy: [{ isPrimary: 'desc' }, { legalName: 'asc' }],
    });
  }

  private async loadAttendanceSnapshot(
    tenantId: string,
    from: string,
    to: string,
    legalEntityId?: string | null,
  ) {
    const start = new Date(`${from.slice(0, 10)}T00:00:00+05:30`);
    const end = new Date(`${to.slice(0, 10)}T23:59:59+05:30`);
    const employeeWhere = {
      tenantId,
      isActive: true,
      ...(legalEntityId ? { legalEntityId } : {}),
    };
    const [rows, employees] = await Promise.all([
      this.prisma.manufactureEmployeeAttendance.findMany({
        where: {
          tenantId,
          workDate: { gte: start, lte: end },
          ...(legalEntityId ? { employee: { legalEntityId } } : {}),
        },
        include: { employee: { select: { fullName: true, employeeCode: true } } },
        orderBy: { employee: { fullName: 'asc' } },
      }),
      this.prisma.manufactureEmployee.findMany({
        where: employeeWhere,
        select: { id: true, fullName: true, employeeCode: true },
        orderBy: { fullName: 'asc' },
      }),
    ]);
    const activeEmployees = employees.length;
    const markedIds = new Set(rows.map((r) => r.employeeId));
    const present = rows.filter((r) =>
      ['PRESENT', 'ON_DUTY', 'HALF_DAY'].includes(String(r.status)),
    ).length;
    const absentRows = rows.filter((r) => String(r.status) === 'ABSENT');
    const leaveRows = rows.filter((r) => String(r.status) === 'LEAVE');
    const absent = absentRows.length;
    const leave = leaveRows.length;
    const marked = rows.length;
    const notMarkedEmployees = employees.filter((e) => !markedIds.has(e.id));
    const fmt = (name: string, code: string) => `${code} ${name}`.trim();
    return {
      activeEmployees,
      marked,
      present,
      absent,
      leave,
      notMarked: notMarkedEmployees.length,
      rows: rows.slice(0, 15).map((r) => ({
        name: r.employee.fullName,
        code: r.employee.employeeCode,
        status: String(r.status),
      })),
      absentNames: absentRows.slice(0, 12).map((r) => fmt(r.employee.fullName, r.employee.employeeCode)),
      leaveNames: leaveRows.slice(0, 12).map((r) => fmt(r.employee.fullName, r.employee.employeeCode)),
      notMarkedNames: notMarkedEmployees.slice(0, 12).map((e) => fmt(e.fullName, e.employeeCode)),
    };
  }

  async composeDesk(
    tenantId: string,
    opts?: { from?: string; to?: string; legalEntityId?: string },
  ): Promise<AgentDeskPayload> {
    const today = istCalendarDate();
    const from = opts?.from?.slice(0, 10) ?? today;
    const to = opts?.to?.slice(0, 10) ?? today;
    const filterEntity = opts?.legalEntityId?.trim() || null;

    const [perf, salesReport, branchMeta, entities, attendance] = await Promise.all([
      this.branchReports.consolidatedPerformance(tenantId, from, to),
      this.branches.branchSalesReport(tenantId, { from, to }),
      this.prisma.manufactureRetailBranch.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: { id: true, code: true, name: true, branchId: true },
      }),
      this.prisma.legalEntity.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: { id: true, legalName: true, isPrimary: true },
      }),
      this.loadAttendanceSnapshot(tenantId, from, to, filterEntity),
    ]);

    const identityBranchIds = [...new Set(branchMeta.map((b) => b.branchId))];
    const identityBranches = identityBranchIds.length
      ? await this.prisma.branch.findMany({
          where: { tenantId, id: { in: identityBranchIds }, deletedAt: null },
          select: { id: true, legalEntityId: true },
        })
      : [];
    const legalEntityByIdentityBranch = new Map(
      identityBranches.map((b) => [b.id, b.legalEntityId]),
    );

    const entityMap = new Map(entities.map((e) => [e.id, e]));
    const metaMap = new Map(
      branchMeta.map((b) => [
        b.id,
        {
          ...b,
          legalEntityId: legalEntityByIdentityBranch.get(b.branchId) ?? null,
        },
      ]),
    );
    const taxByBranch = new Map(
      (salesReport.byBranch ?? []).map((b: { branchId: string; taxAmount?: number }) => [
        b.branchId,
        round2(Number(b.taxAmount ?? 0)),
      ]),
    );

    let rows: AgentDeskRow[] = perf.branches.map((r) => {
      const meta = metaMap.get(r.branchId);
      const leId = meta?.legalEntityId ?? null;
      const le = leId ? entityMap.get(leId) : undefined;
      return {
        branchId: r.branchId,
        code: r.code ?? meta?.code ?? '',
        name: r.name ?? meta?.name ?? '',
        branchType: String(r.branchType ?? ''),
        legalEntityId: leId,
        legalEntityName: le?.legalName ?? (leId ? 'GST company' : 'Unassigned'),
        billCount: r.billCount,
        grossSales: round2(r.grossSales),
        taxCollected: taxByBranch.get(r.branchId) ?? 0,
        grossProfit: round2(r.grossProfit),
        expenses: round2(r.expenses),
        netProfit: round2(r.netBranchProfit),
      };
    });

    if (filterEntity) {
      rows = rows.filter((r) => r.legalEntityId === filterEntity);
    }

    const totals = {
      grossSales: round2(rows.reduce((s, r) => s + r.grossSales, 0)),
      taxCollected: round2(rows.reduce((s, r) => s + r.taxCollected, 0)),
      grossProfit: round2(rows.reduce((s, r) => s + r.grossProfit, 0)),
      expenses: round2(rows.reduce((s, r) => s + r.expenses, 0)),
      netProfit: round2(rows.reduce((s, r) => s + r.netProfit, 0)),
      billCount: rows.reduce((s, r) => s + r.billCount, 0),
    };

    const byEntityKey = new Map<string | null, AgentDeskRow[]>();
    for (const row of rows) {
      const key = row.legalEntityId;
      const list = byEntityKey.get(key) ?? [];
      list.push(row);
      byEntityKey.set(key, list);
    }

    const byLegalEntity = [...byEntityKey.entries()]
      .map(([legalEntityId, branches]) => {
        const le = legalEntityId ? entityMap.get(legalEntityId) : undefined;
        const branchTotals = {
          grossSales: round2(branches.reduce((s, r) => s + r.grossSales, 0)),
          taxCollected: round2(branches.reduce((s, r) => s + r.taxCollected, 0)),
          grossProfit: round2(branches.reduce((s, r) => s + r.grossProfit, 0)),
          expenses: round2(branches.reduce((s, r) => s + r.expenses, 0)),
          netProfit: round2(branches.reduce((s, r) => s + r.netProfit, 0)),
          billCount: branches.reduce((s, r) => s + r.billCount, 0),
        };
        return {
          legalEntityId,
          legalName: le?.legalName ?? 'No GST company',
          isPrimary: Boolean(le?.isPrimary),
          totals: branchTotals,
          branches: branches.sort((a, b) => b.grossSales - a.grossSales),
        };
      })
      .sort((a, b) => b.totals.grossSales - a.totals.grossSales);

    const sortedSales = [...rows].sort((a, b) => a.grossSales - b.grossSales);
    const lowestSalesBranches = sortedSales.filter((r) => r.grossSales > 0).slice(0, 8);
    const topNetProfitBranches = [...rows].sort((a, b) => b.netProfit - a.netProfit).slice(0, 8);

    const scopeLabel = filterEntity
      ? entityMap.get(filterEntity)?.legalName ?? 'Selected company'
      : 'All branches & child companies';

    const month = from.slice(0, 7);

    return {
      period: { from, to },
      scope: { legalEntityId: filterEntity, label: scopeLabel },
      totals,
      gst: {
        outputTaxCollected: totals.taxCollected,
        taxableHint: `Output GST collected on retail bills in this period (approx.). Month ${month} GSTR must be reconciled in GST filing reports.`,
        filingNote:
          'GST payable to government depends on input credit, HO purchases, and GSTR-3B — use Manufacturing → GST filing summary for the month, not this daily desk alone.',
      },
      byLegalEntity,
      branches: [...rows].sort((a, b) => b.grossSales - a.grossSales),
      lowestSalesBranches,
      topNetProfitBranches,
      attendance,
      note: perf.note ?? 'Branch P&L uses transfer costs for COGS where available. Confirm with CA before tax filing.',
    };
  }

  async converse(
    ctx: TenantContext,
    question: string,
    desk: AgentDeskPayload,
    opts?: {
      messages?: AgentChatMessage[];
      session?: AgentSessionState;
      legalEntityId?: string;
      language?: AgentReplyLanguage;
      permissions?: string[];
    },
  ): Promise<AgentAskResult> {
    const replyLangEarly =
      opts?.language && opts.language !== 'auto'
        ? opts.language
        : detectAgentLanguage(question);
    const cashExamResult = await this.tryCashExaminationConverse(
      ctx.tenantId,
      question,
      opts?.session,
      replyLangEarly === 'te',
      opts?.permissions,
    );
    if (cashExamResult) return cashExamResult;

    const paymentSalesResult = await this.tryBranchPaymentSalesConverse(
      ctx.tenantId,
      question,
      opts?.session,
      replyLangEarly === 'te',
      opts?.permissions,
    );
    if (paymentSalesResult) return paymentSalesResult;

    const entities = await this.listScopeEntities(ctx.tenantId);
    const resolved = resolveAgentQuery({
      question,
      messages: opts?.messages,
      session: opts?.session,
      legalEntities: entities,
    });
    const keywordRag = retrieveAgentKnowledge(resolved.effectiveQuestion || question);
    const industryCode = await this.resolveTenantIndustryCode(ctx.tenantId);
    const vectorHits = await this.knowledge.searchChunks({
      question: resolved.effectiveQuestion || question,
      industryCode,
      tenantId: ctx.tenantId,
      limit: 4,
    });
    const vectorChunks = this.knowledge.hitsToAgentChunks(vectorHits);
    const vectorMetric =
      vectorHits.find((h) => h.metricHint && h.score >= 0.7)?.metricHint ?? null;
    const rag = mergeKeywordAndVectorRag(keywordRag, vectorChunks, vectorMetric);
    const replyLang =
      opts?.language && opts.language !== 'auto'
        ? opts.language
        : detectAgentLanguage(question);
    const metricHint = mergeMetricHint(
      resolved.metricHint,
      rag,
      resolved.effectiveQuestion || question,
    );

    if (resolved.missingSlot) {
      const clar = buildClarificationResponse(
        resolved.missingSlot,
        resolved.effectiveQuestion || question,
      );
      return {
        answer: clar.answer,
        focus: resolved.missingSlot,
        suggestions: clar.replyOptions,
        needsClarification: true,
        clarifyingQuestions: clar.clarifyingQuestions,
        replyOptions: clar.replyOptions,
        session: {
          pendingSlot: clar.pendingSlot,
          draftQuestion: clar.draftQuestion,
        },
        understood: false,
        periodUsed: desk.period,
        ragSnippets: rag.chunks.map((c) => c.snippet),
      };
    }

    const scopeFilter = opts?.legalEntityId ?? desk.scope.legalEntityId ?? null;
    const entityCount = desk.byLegalEntity.length;
    const ambiguousCompany =
      /\b(company|branch|శాఖ|కంపెనీ|gst)\b/i.test(question) &&
      !/\b(all|anni|మొత్తం|primary)\b/i.test(question);
    if (
      ambiguousCompany &&
      needsScopeClarification(metricHint, scopeFilter, entityCount, question) &&
      !opts?.session?.pendingSlot
    ) {
      const clar = buildClarificationResponse('scope', resolved.effectiveQuestion || question);
      return {
        answer: clar.answer,
        focus: 'scope',
        suggestions: clar.replyOptions,
        needsClarification: true,
        clarifyingQuestions: clar.clarifyingQuestions,
        replyOptions: clar.replyOptions,
        session: {
          pendingSlot: clar.pendingSlot,
          draftQuestion: clar.draftQuestion,
        },
        understood: false,
        periodUsed: desk.period,
        ragSnippets: rag.chunks.map((c) => c.snippet),
      };
    }

    const topicForAccess =
      resolved.missingSlot === 'scope' || resolved.missingSlot === 'period'
        ? 'help'
        : agentTopicFromMetric(metricHint);
    if (!canAccessAgentTopic(opts?.permissions, topicForAccess)) {
      const te = replyLang === 'te';
      return {
        answer: agentTopicDeniedMessage(topicForAccess, te),
        focus: 'denied',
        suggestions: te
          ? ['ఈరోజు హాజరు ఎంతమంది', 'Today all branches sales and net profit']
          : ['Today attendance', 'Today sales'],
        needsClarification: false,
        clarifyingQuestions: [],
        replyOptions: [],
        session: {},
        understood: false,
        periodUsed: desk.period,
        ragSnippets: rag.chunks.map((c) => c.snippet),
      };
    }

    const inner = await this.answerFromQuestion(
      ctx.tenantId,
      resolved.effectiveQuestion || question,
      desk,
      metricHint,
    );

    if (!canAccessAgentTopic(opts?.permissions, inner.focus)) {
      const te = replyLang === 'te';
      return {
        answer: agentTopicDeniedMessage(inner.focus, te),
        focus: 'denied',
        suggestions: [],
        needsClarification: false,
        clarifyingQuestions: [],
        replyOptions: [],
        session: {},
        understood: false,
        periodUsed: desk.period,
        ragSnippets: rag.chunks.map((c) => c.snippet),
      };
    }

    const wantsTeluguReply = replyLang === 'te';

    const needsAiPolish =
      wantsTeluguReply ||
      metricHint === 'help' ||
      inner.focus === 'help' ||
      rag.metricHint === 'help' ||
      rag.metricHint === 'stock' ||
      rag.metricHint === 'wholesale' ||
      rag.metricHint === 'packing' ||
      rag.metricHint === 'payroll';

    let answer = inner.answer;
    let usedAi = false;
    if (needsAiPolish) {
      const enhanced = await this.enhance.tryAssistantAnswer(
        ctx,
        question,
        desk,
        inner.answer,
        rag.chunks,
        replyLang,
        metricHint === 'help' || inner.focus === 'help' ? 'intent' : 'rephrase',
      );
      answer = enhanced.answer;
      usedAi = enhanced.usedAi;
    }

    return {
      answer,
      focus: inner.focus,
      suggestions: inner.suggestions,
      needsClarification: false,
      clarifyingQuestions: [],
      replyOptions: inner.suggestions,
      session: {},
      understood: true,
      periodUsed: desk.period,
      usedAi,
      ragSnippets: rag.chunks.map((c) => c.snippet),
    };
  }

  /** Short line for voice TTS — one topic only. */
  private async tryBranchPaymentSalesConverse(
    tenantId: string,
    question: string,
    session: AgentSessionState | undefined,
    telugu: boolean,
    permissions?: string[],
  ): Promise<AgentAskResult | null> {
    const q = question.trim();
    if (!q) return null;
    if (
      !isBranchPaymentSalesIntent(q, session) &&
      session?.pendingSlot !== 'branch_sales_pay'
    ) {
      return null;
    }
    if (!canAccessAgentTopic(permissions, 'branch_payment_sales')) {
      return {
        answer: agentTopicDeniedMessage('sales', telugu),
        focus: 'denied',
        suggestions: [],
        needsClarification: false,
        clarifyingQuestions: [],
        replyOptions: [],
        session: {},
        understood: false,
        periodUsed: { from: istCalendarDate(), to: istCalendarDate() },
      };
    }

    let state: BranchPaymentSalesSession = { ...(session?.branchPaymentSales ?? {}) };
    const { branch, branches } = await resolveBranchForPaymentSales(
      this.prisma,
      tenantId,
      q,
      state,
    );

    if (branch && !state.branchId) {
      state.branchId = branch.id;
      state.branchCode = branch.code;
      state.branchName = branch.name;
    }

    if (!state.branchId) {
      return {
        answer: formatBranchListForPaymentSales(branches),
        focus: 'branch_payment_sales',
        suggestions: branches.slice(0, 4).map((b) => `${b.name} (${b.code})`),
        needsClarification: true,
        clarifyingQuestions: ['Which branch?'],
        replyOptions: branches.slice(0, 6).map((b) => b.code),
        session: { pendingSlot: 'branch_sales_pay', branchPaymentSales: { step: 'branch' } },
        understood: false,
        periodUsed: { from: istCalendarDate(), to: istCalendarDate() },
      };
    }

    const period = resolveBranchPaymentSalesPeriod(q, state);
    state.from = period.from;
    state.to = period.to;

    const report = await runBranchPaymentSalesReport(
      this.prisma,
      tenantId,
      state.branchId,
      period.from,
      period.to,
    );

    const periodLabel =
      period.from === period.to ? period.from : `${period.from} → ${period.to}`;
    const answer = telugu
      ? `${report.branchName}: ${periodLabel} — Cash ${inr(report.totals.cash)}, UPI ${inr(report.totals.upi)}, Card ${inr(report.totals.card)}`
      : `${report.branchName} (${periodLabel}): Cash ${inr(report.totals.cash)}, UPI ${inr(report.totals.upi)}, Card ${inr(report.totals.card)}`;

    return {
      answer,
      focus: 'branch_payment_sales',
      suggestions: ['Today kesava cash upi card sales', 'This month branch sales payment wise'],
      needsClarification: false,
      clarifyingQuestions: [],
      replyOptions: ['Cash examination another branch'],
      session: {},
      understood: true,
      periodUsed: period,
      branchPaymentSales: report,
    };
  }

  private async tryCashExaminationConverse(
    tenantId: string,
    question: string,
    session: AgentSessionState | undefined,
    telugu: boolean,
    permissions?: string[],
  ): Promise<AgentAskResult | null> {
    const q = question.trim();
    if (!q) return null;
    if (!isCashExaminationIntent(q, session) && session?.pendingSlot !== 'cash_exam') {
      return null;
    }
    if (!canAccessAgentTopic(permissions, 'cash_examination')) {
      return {
        answer: agentTopicDeniedMessage('cash_examination', telugu),
        focus: 'denied',
        suggestions: [],
        needsClarification: false,
        clarifyingQuestions: [],
        replyOptions: [],
        session: {},
        understood: false,
        periodUsed: { from: istCalendarDate(), to: istCalendarDate() },
      };
    }

    const today = istCalendarDate();
    let state: AgentCashExamState = { ...(session?.cashExam ?? {}) };
    const branches = await loadActiveBranches(this.prisma, tenantId);

    if (state.branchId && !state.branchCode) {
      const known = branches.find((b) => b.id === state.branchId);
      if (known) {
        state.branchCode = known.code;
        state.branchName = known.name;
        state.branchLabel = `${known.name} (${known.code})`;
      }
    }

    const branchHit = state.branchId
      ? branches.find((b) => b.id === state.branchId) ?? null
      : matchBranchFromText(q, branches);
    if (branchHit && !state.branchId) {
      state.branchId = branchHit.id;
      state.branchLabel = `${branchHit.name} (${branchHit.code})`;
      state.branchCode = branchHit.code;
      state.branchName = branchHit.name;
      state.step = 'employee';
    }

    if (!state.branchId) {
      const answer = formatBranchListForAgent(branches);
      return {
        answer,
        focus: 'cash_examination',
        suggestions: branches.slice(0, 4).map((b) => b.code),
        needsClarification: true,
        clarifyingQuestions: ['Which branch?'],
        replyOptions: branches.slice(0, 6).map((b) => `${b.name} (${b.code})`),
        session: { pendingSlot: 'cash_exam', cashExam: { step: 'branch' } },
        understood: false,
        periodUsed: { from: today, to: today },
      };
    }

    const staff = await loadBranchStaff(this.prisma, tenantId, state.branchId);
    if (!state.employeeId) {
      const staffHit = matchStaffFromText(q, staff);
      if (staffHit) {
        state.employeeId = staffHit.id;
        state.employeeName = staffHit.fullName;
        state.employeeMobile = staffHit.mobile ?? undefined;
        state.employeeCode = staffHit.employeeCode;
        state.step = 'physical';
      } else if (state.step === 'employee' || session?.pendingSlot === 'cash_exam') {
        const answer = formatStaffListForAgent(state.branchLabel ?? 'Branch', staff);
        return {
          answer,
          focus: 'cash_examination',
          suggestions: staff.slice(0, 3).map((s) => s.mobile ?? s.fullName),
          needsClarification: true,
          clarifyingQuestions: ['Which employee mobile or name?'],
          replyOptions: staff.slice(0, 5).map((s) => `${s.fullName} ${s.mobile ?? ''}`.trim()),
          session: {
            pendingSlot: 'cash_exam',
            cashExam: { ...state, step: 'employee', branchLabel: state.branchLabel },
          },
          understood: false,
          periodUsed: { from: today, to: today },
        };
      }
    }

    const period =
      periodFromCashExamText(q) ??
      (state.from && state.to ? { from: state.from, to: state.to } : null) ??
      periodFromCashExamText(session?.draftQuestion ?? '') ?? {
        from: `${today.slice(0, 7)}-01`,
        to: today,
      };
    state.from = period.from;
    state.to = period.to;

    const physical =
      parseInrAmountFromText(q) ??
      (state.physicalCash != null ? state.physicalCash : null);
    if (physical != null) state.physicalCash = physical;

    if (state.physicalCash == null || state.physicalCash < 0) {
      const who = state.employeeName
        ? `${state.employeeName}${state.employeeMobile ? ` (${state.employeeMobile})` : ''}`
        : 'the branch manager';
      const answer = telugu
        ? `${state.branchLabel} · ${who}\n\nచేతిలో ఉన్న **ఫిజికల్ నగదు** ఎంత? (ఉదా: physical 20350)\nకాలం: ${period.from} → ${period.to} (మార్చడానికి "this month" లేదా dates చెప్పండి).`
        : `${state.branchLabel} · ${who}\n\nWhat **physical cash** is in the safe? (e.g. physical 20350)\nPeriod: ${period.from} → ${period.to} (say "this month" or dates to change).`;
      return {
        answer,
        focus: 'cash_examination',
        suggestions: ['physical 20350', 'this month'],
        needsClarification: true,
        clarifyingQuestions: ['Physical cash amount?'],
        replyOptions: ['physical 20350', 'physical 24000', `this month`],
        session: {
          pendingSlot: 'cash_exam',
          cashExam: { ...state, step: 'physical' },
        },
        understood: false,
        periodUsed: period,
      };
    }

    const branchCode = state.branchCode ?? 'branch';
    const branchName = state.branchName ?? state.branchLabel ?? branchCode;

    const exam = await runCashExamination(this.prisma, this.treasury, tenantId, {
      branchId: state.branchId,
      branchLabel: state.branchLabel ?? state.branchId,
      branchCode,
      branchName,
      from: period.from,
      to: period.to,
      employeeId: state.employeeId,
      employeeName: state.employeeName,
      employeeMobile: state.employeeMobile,
      physicalCash: state.physicalCash,
    });

    const answer = telugu ? exam.verdictTe : exam.verdictEn;
    const suggestions = ['Cash examination another branch', 'Download ledger PDF on card below'];

    return {
      answer,
      focus: 'cash_examination',
      suggestions,
      needsClarification: false,
      clarifyingQuestions: [],
      replyOptions: suggestions,
      session: {},
      understood: true,
      periodUsed: period,
      cashExam: exam,
    };
  }

  ttsHeadline(answer: string, focus: string): string {
    const first = answer.split('\n').find((l) => l.trim().length > 0) ?? answer;
    if (focus === 'attendance' && first.length > 220) {
      return first.slice(0, 217) + '…';
    }
    return first.slice(0, 320);
  }

  private async answerFromQuestion(
    tenantId: string,
    question: string,
    desk: AgentDeskPayload,
    metricHint?: string | null,
  ): Promise<{ answer: string; focus: string; suggestions: string[] }> {
    const q = question.trim().toLowerCase();
    const { period, totals, scope } = desk;
    const periodLabel = period.from === period.to ? period.from : `${period.from} → ${period.to}`;

    const lines: string[] = [];
    let focus = 'overview';

    if (metricHint === 'help' || /^(hi|hello|hey|namaste|నమస్తే|help|\?)$/.test(q)) {
      focus = 'help';
      const te = /[\u0C00-\u0C7F]|namaste|eeroju/i.test(question);
      lines.push(
        te
          ? 'నమస్తే — Gumasta business agent. ఒక విషయం అడగండి: హాజరు, sales, GST, profit, discount. ఉదా: “ఈరోజు హాజరు”.'
          : 'Hi — ask one topic at a time: attendance, sales, GST, profit, or discount. Example: “Today attendance”.',
      );
      return {
        answer: lines.join('\n'),
        focus,
        suggestions: [
          'ఈరోజు హాజరు ఎంతమంది',
          'Cash examination — branch cash vs physical',
          'Today all branches sales and net profit',
          'GST collected and what to file',
        ],
      };
    }

    const wantsDiscount =
      metricHint === 'discount' || /discount|coupon|scheme|offer|రాయితీ/.test(q);
    const wantsAttendance =
      (metricHint === 'attendance' ||
        /attend|attand|attad|attadance|hajaru|హాజరు|punch|staff in|who came|not mark/.test(q)) &&
      !wantsDiscount;
    const wantsGst = /gst|tax|gstr|పన్ను/.test(q) && !wantsAttendance;
    const wantsLow = /low|least|loss|weak|minimum|తక్కువ|లాభం లేదు/.test(q) && !wantsAttendance;
    const wantsProfit = /profit|margin|net|gross|లాభ/.test(q) && !wantsAttendance;
    const wantsEntity = /child|company|brand|entity|gst company|పిల్ల/.test(q) && !wantsAttendance;
    const wantsBranch = /branch|outlet|శాఖ|anni/.test(q) && !wantsAttendance;
    let wantsSales =
      (/\bsales?\b|revenue|turnover|అమ్మక|ammak|bill/.test(q) ||
        (metricHint === 'sales' && !wantsAttendance)) &&
      !wantsGst &&
      !wantsProfit &&
      !wantsLow &&
      !wantsAttendance &&
      !wantsDiscount;
    if (
      !wantsSales &&
      !wantsAttendance &&
      !wantsGst &&
      !wantsProfit &&
      !wantsLow &&
      !wantsEntity &&
      metricHint === 'sales' &&
      /enta|enti|entha|cheppu|ivvu/.test(q)
    ) {
      wantsSales = true;
    }

    if (!q) {
      focus = 'overview';
      lines.push(
        `${scope.label} · ${periodLabel} (IST): Sales ${inr(totals.grossSales)} (${totals.billCount} bills), expenses ${inr(totals.expenses)}, gross profit ${inr(totals.grossProfit)}, net profit ${inr(totals.netProfit)}.`,
      );
      lines.push(`GST collected on bills: ${inr(totals.taxCollected)}. ${desk.gst.filingNote}`);
    } else if (wantsDiscount) {
      focus = 'discount';
      let report: Awaited<ReturnType<ManufacturingBranchDiscountService['discountReport']>>;
      try {
        report = await this.branchDiscount.discountReport(tenantId, {
          from: desk.period.from,
          to: desk.period.to,
        });
      } catch {
        lines.push(
          `Discount report could not be loaded for ${periodLabel}. Open Manufacturing → Reports → Discount reporter.`,
        );
        return { answer: lines.join('\n'), focus, suggestions: [] };
      }
      const s = report.summary;
      lines.push(
        `Discount report (${periodLabel}): ${s.billCount} bill(s) with discount, total discount ${inr(s.discountTotal)}, gross before discount ${inr(s.grossBeforeDiscount)}.`,
      );
      if (report.byBranch.length) {
        lines.push('Top branches by discount given:');
        for (const b of report.byBranch.slice(0, 5)) {
          lines.push(
            `• ${b.branch?.name ?? b.key}: ${inr(b.discountTotal)} (${b.billCount} bills, avg ${b.avgDiscountPct}%)`,
          );
        }
      }
      if (report.byEmployee.length) {
        lines.push('Top employees by discount on bills:');
        for (const e of report.byEmployee.slice(0, 5)) {
          lines.push(
            `• ${e.label ?? e.employeeCode ?? 'Staff'}: ${inr(e.discountTotal)} (${e.billCount} bills)`,
          );
        }
      }
      lines.push('Full line detail: Manufacturing → Reports → Discount reporter, or download CSV from this agent page.');
    } else if (wantsAttendance) {
      focus = 'attendance';
      const att = desk.attendance;
      const scopeNote = scope.label ? ` (${scope.label})` : '';
      const dayLead = period.from === period.to ? `Today (${periodLabel})` : periodLabel;
      if (att.activeEmployees === 0) {
        lines.push(`${dayLead}${scopeNote} — no active employees in HR for this scope.`);
      } else if (att.marked === 0) {
        lines.push(
          `${dayLead}${scopeNote} — nobody marked yet (${att.activeEmployees} active). This is **not marked**, not absent.`,
        );
        if (att.notMarkedNames.length) {
          lines.push(`Still to mark: ${att.notMarkedNames.join(', ')}${att.notMarked > att.notMarkedNames.length ? ` …+${att.notMarked - att.notMarkedNames.length}` : ''}.`);
        }
        lines.push('Mark via HR → Attendance or branch face check-in.');
      } else {
        lines.push(
          `${dayLead}${scopeNote}: **${att.present} present** · **${att.absent} absent** · **${att.leave} on leave** · **${att.notMarked} not marked yet** (${att.activeEmployees} active).`,
        );
        if (att.absent > 0 && att.absentNames.length) {
          lines.push(
            `Absent (marked absent): ${att.absentNames.join(', ')}${att.absent > att.absentNames.length ? ` …+${att.absent - att.absentNames.length}` : ''}.`,
          );
        }
        if (att.leave > 0 && att.leaveNames.length) {
          lines.push(`On leave: ${att.leaveNames.join(', ')}.`);
        }
        if (att.notMarked > 0) {
          lines.push(
            `Not marked yet (shift not started / no punch — not counted as absent): ${att.notMarkedNames.join(', ') || 'see HR'}${att.notMarked > att.notMarkedNames.length ? ` …+${att.notMarked - att.notMarkedNames.length}` : ''}.`,
          );
        }
      }
    } else if (wantsLow) {
      focus = 'low_sales';
      if (desk.lowestSalesBranches.length === 0) {
        lines.push(`No branch sales recorded for ${periodLabel}.`);
      } else {
        lines.push(`Lowest sales branches (${periodLabel}):`);
        for (const b of desk.lowestSalesBranches) {
          lines.push(
            `• ${b.code} ${b.name} (${b.legalEntityName}): sales ${inr(b.grossSales)}, net profit ${inr(b.netProfit)}`,
          );
        }
      }
    } else if (wantsGst) {
      focus = 'gst';
      lines.push(
        `GST output collected on retail bills (${periodLabel}): ${inr(desk.gst.outputTaxCollected)}.`,
      );
      lines.push(desk.gst.filingNote);
    } else if (wantsEntity || wantsBranch) {
      focus = 'by_entity';
      lines.push(`Branch-wise by GST company (${periodLabel}):`);
      for (const g of desk.byLegalEntity) {
        lines.push(
          `• ${g.legalName}${g.isPrimary ? ' (primary)' : ''}: sales ${inr(g.totals.grossSales)}, expenses ${inr(g.totals.expenses)}, net profit ${inr(g.totals.netProfit)} — ${g.branches.length} branch(es)`,
        );
      }
    } else if (wantsProfit) {
      focus = 'profit';
      lines.push(
        `${periodLabel} — Gross profit ${inr(totals.grossProfit)}, operating expenses ${inr(totals.expenses)}, net profit ${inr(totals.netProfit)}.`,
      );
      lines.push('Top net profit branches:');
      for (const b of desk.topNetProfitBranches.slice(0, 5)) {
        lines.push(`• ${b.code} ${b.name}: ${inr(b.netProfit)}`);
      }
    } else if (wantsSales) {
      focus = 'overview';
      const dayLead = period.from === period.to ? `Today (${periodLabel})` : periodLabel;
      lines.push(
        `${dayLead} — total sales ${inr(totals.grossSales)} from ${totals.billCount} retail bill(s). (${scope.label})`,
      );
      const withSales = desk.branches.filter((b) => b.grossSales > 0);
      if (withSales.length === 1) {
        const b = withSales[0];
        lines.push(`All from ${b.code} ${b.name}.`);
      } else if (withSales.length > 1) {
        const top = withSales[0];
        lines.push(`Top branch: ${top.code} ${top.name} — ${inr(top.grossSales)}.`);
      } else if (totals.billCount === 0) {
        lines.push('No retail bills posted for this period yet.');
      }
      lines.push(
        `Net profit ${inr(totals.netProfit)} · expenses ${inr(totals.expenses)} · GST on bills ${inr(totals.taxCollected)}.`,
      );
    } else {
      focus = 'overview';
      lines.push(
        `${scope.label} · ${periodLabel}: Sales ${inr(totals.grossSales)}, expenses ${inr(totals.expenses)}, GST collected ${inr(totals.taxCollected)}, gross profit ${inr(totals.grossProfit)}, net profit ${inr(totals.netProfit)}.`,
      );
    }

    const focused =
      focus === 'attendance' ||
      focus === 'gst' ||
      focus === 'profit' ||
      focus === 'low_sales' ||
      focus === 'discount' ||
      focus === 'by_entity';
    if (!focused) {
      lines.push(
        '— Live from branch P&L · period ' +
          (period.from === period.to ? period.from : `${period.from} → ${period.to}`) +
          ' (IST). Ask: attendance, GST, profit, sales, lowest branches.',
      );
    } else if (focus === 'attendance') {
      lines.push(`— HR attendance · ${periodLabel} (IST)${scope.label ? ` · ${scope.label}` : ''}.`);
    }

    const suggestions = [
      'Today attendance summary',
      'Today all branches sales and net profit',
      'Branch wise discount report today',
      'Child company wise list',
      'Lowest sales branches today',
      'GST collected and what to file',
    ];

    return { answer: lines.join('\n'), focus, suggestions };
  }

  private async resolveTenantIndustryCode(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { industry: { select: { code: true } } },
    });
    return tenant?.industry?.code ?? 'MANUFACTURING';
  }
}
