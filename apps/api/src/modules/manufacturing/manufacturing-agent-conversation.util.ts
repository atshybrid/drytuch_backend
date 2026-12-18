import { addIstCalendarDays, istCalendarDate } from './manufacturing-date.util';
import type { AgentCashExamState } from './manufacturing-agent-cash-examination.util';
import type { BranchPaymentSalesSession } from './manufacturing-agent-branch-payment-sales.util';

export type AgentChatMessage = { role: 'user' | 'assistant'; content: string };

export type AgentSessionState = {
  pendingSlot?: 'period' | 'metric' | 'scope' | 'cash_exam' | 'branch_sales_pay';
  /** Original user intent while waiting for a clarifying answer */
  draftQuestion?: string;
  cashExam?: AgentCashExamState;
  branchPaymentSales?: BranchPaymentSalesSession;
};

export type AgentScopeEntity = { id: string; legalName: string; isPrimary?: boolean };

export type ResolvedAgentQuery = {
  effectiveQuestion: string;
  period: { from: string; to: string };
  confidence: 'high' | 'medium' | 'low';
  missingSlot: 'period' | 'metric' | 'scope' | null;
  metricHint: string | null;
  /** Set when user picks a GST company in scope follow-up; null = all companies */
  scopeLegalEntityId?: string | null;
};

const SCOPE_METRICS = new Set(['sales', 'profit', 'gst', 'expense', 'attendance', 'discount', 'low', 'entity']);

const BUSINESS_RE =
  /sales?|profit|gst|tax|expense|branch|company|bill|margin|revenue|low|least|loss|child|entity|ammak|anni|all branch|attend|attand|attad|hajaru|హాజరు|punch|staff in|అమ్మక|లాభ|పన్ను|ఖర్చ|శాఖ|ఎంత|ఎన్ని|entha|enta|enti|enni|ivvu|cheppu/i;

const METRIC_RE = {
  attendance:
    /attend|attand|attad|attadance|attendance|hajaru|హాజరు|హాజరా|హాజరు ఎంత|ఈరోజు హాజరు|punch|check.?in|who came|staff in|present count|absent|not marked|not mark/i,
  sales: /\bsales?\b|revenue|turnover|అమ్మక|ammak|bill count|enti sale|enta sale/i,
  profit: /profit|margin|net|gross|లాభ/i,
  gst: /gst|tax|gstr|పన్ను/i,
  expense: /expense|spend|ఖర్చ/i,
  low: /low|least|weak|loss|minimum|తక్కువ/i,
  entity: /child|company|entity|brand|gst company|పిల్ల/i,
  discount: /discount|coupon|scheme|offer|code|రాయితీ/i,
  cash_examination:
    /cash exam|examination|physical cash|cash dispute|ledger.*physical|safe cash|employee.*mistake|నగదు పరిశీలన|ఫిజికల్ నగదు|లెడ్జర్/i,
};

function periodFromText(q: string): { from: string; to: string } | null {
  const today = istCalendarDate();
  if (/today|eeroju|ee roju|ఈరోజు|this day/i.test(q)) {
    return { from: today, to: today };
  }
  if (/yesterday|ninna|నిన్న/i.test(q)) {
    const y = addIstCalendarDays(today, -1);
    return { from: y, to: y };
  }
  if (/this month|month|30 days|nela|నెల/i.test(q)) {
    const from = `${today.slice(0, 7)}-01`;
    return { from, to: today };
  }
  if (/last 7|7 days|week|వార/i.test(q)) {
    const from = addIstCalendarDays(today, -6);
    return { from, to: today };
  }
  return null;
}

function detectMetric(q: string): string | null {
  const n = q.trim().toLowerCase();
  // Attendance before generic “enta → sales”
  if (METRIC_RE.attendance.test(n)) return 'attendance';
  for (const [key, re] of Object.entries(METRIC_RE)) {
    if (key === 'attendance') continue;
    if (re.test(n)) return key;
  }
  // Hinglish / Telugu: "today all sale enta", "sales enti", "eeroju ammakam"
  if (/\b(sale|sales|bill|bills|ammak|అమ్మక)\b/.test(n)) return 'sales';
  if (/(enta|enti|entha|cheppu|ivvu|ఎంత|ఎన్ని)/.test(n) && /\b(sale|sales|bill|profit|gst|expense)\b/.test(n)) {
    return detectMetric(n.replace(/(enta|enti|entha)/g, ' ')) ?? 'sales';
  }
  return null;
}

export type AgentReplyLanguage = 'te' | 'en' | 'hi' | 'auto';

/** Telugu script or common romanized Telugu in voice/chat. */
export function detectAgentLanguage(q: string): AgentReplyLanguage {
  const t = q.trim();
  if (/[\u0C00-\u0C7F]/.test(t)) return 'te';
  if (
    /\b(eeroju|ee roju|ninna|nela|entha|enti|enta|cheppu|ivvu|ammak|hajaru|namaste|anni)\b/i.test(
      t,
    )
  ) {
    return 'te';
  }
  if (/\b(aaj|kal|kitna|batao)\b/i.test(t)) return 'hi';
  return 'auto';
}

function isGreetingOnly(q: string) {
  return /^(hi|hello|hey|namaste|నమస్తే|help|\?)$/.test(q.trim());
}

export function questionSpecifiesScope(q: string) {
  const n = q.toLowerCase();
  return (
    /all compan|all branch|all child|anni|every company|మొత్తం|primary|plant only|child company|gst company/i.test(
      n,
    ) || /branch\s+[a-z0-9-]+/i.test(n)
  );
}

export function parseScopeFromUserReply(
  q: string,
  entities: AgentScopeEntity[],
): string | null | undefined {
  const n = q.trim().toLowerCase();
  if (!n) return undefined;
  if (/all compan|all branch|all child|anni|every|మొత్తం|together/i.test(n)) {
    return null;
  }
  if (/primary|main company|plant|hq/i.test(n)) {
    const primary = entities.find((e) => e.isPrimary);
    return primary?.id ?? null;
  }
  for (const ent of entities) {
    const name = ent.legalName.toLowerCase();
    if (n.includes(name) || name.split(/\s+/).some((w) => w.length > 3 && n.includes(w))) {
      return ent.id;
    }
  }
  return undefined;
}

export function needsScopeClarification(
  metricHint: string | null,
  legalEntityIdFilter: string | null | undefined,
  entityCount: number,
  question: string,
) {
  if (legalEntityIdFilter) return false;
  if (entityCount <= 1) return false;
  if (!metricHint || !SCOPE_METRICS.has(metricHint)) return false;
  if (questionSpecifiesScope(question)) return false;
  if (/child company wise|by entity|by company/i.test(question)) return false;
  return true;
}

/** Voice often appends extra phrases — keep the first clear metric only. */
export function focusQuestionForMetric(question: string, metricHint: string | null): string {
  if (!metricHint) return question;
  const q = question.trim();
  if (metricHint === 'attendance') {
    const cut = q.split(/\b(and|sales|profit|gst|revenue|bills?)\b/i)[0];
    return cut?.trim() || q;
  }
  return q;
}

/** Merge follow-up (“today”) with prior unclear question (“sales enti”). */
export function resolveAgentQuery(input: {
  question: string;
  messages?: AgentChatMessage[];
  session?: AgentSessionState;
  legalEntities?: AgentScopeEntity[];
}): ResolvedAgentQuery {
  const today = istCalendarDate();
  const q = input.question.trim();
  const session = input.session ?? {};
  let draft = (session.draftQuestion ?? '').trim();
  const pending = session.pendingSlot;

  if (pending === 'period' && draft) {
    const period = periodFromText(q) ?? { from: today, to: today };
    const effective = `${period.from === period.to ? 'today' : 'period'} ${draft}`;
    return {
      effectiveQuestion: effective,
      period,
      confidence: 'high',
      missingSlot: null,
      metricHint: detectMetric(draft),
    };
  }

  if (pending === 'metric' && q) {
    const metric = detectMetric(q) ?? q;
    const period = periodFromText(draft) ?? periodFromText(q) ?? { from: today, to: today };
    return {
      effectiveQuestion: `${draft} ${metric}`.trim(),
      period,
      confidence: 'high',
      missingSlot: null,
      metricHint: detectMetric(metric),
    };
  }

  if (pending === 'scope' && q) {
    const period = periodFromText(draft) ?? periodFromText(q) ?? { from: today, to: today };
    const entities = input.legalEntities ?? [];
    const scopeLegalEntityId = parseScopeFromUserReply(q, entities);
    const metricHint = detectMetric(draft) ?? detectMetric(q);
    if (scopeLegalEntityId === undefined) {
      return {
        effectiveQuestion: draft || q,
        period,
        confidence: 'medium',
        missingSlot: 'scope',
        metricHint,
      };
    }
    return {
      effectiveQuestion: focusQuestionForMetric(draft || q, metricHint),
      period,
      confidence: 'high',
      missingSlot: null,
      metricHint,
      scopeLegalEntityId,
    };
  }

  const historyText = (input.messages ?? [])
    .slice(-4)
    .map((m) => m.content)
    .join(' ');
  const combined = `${historyText} ${q}`.toLowerCase();

  let period = periodFromText(q) ?? periodFromText(combined) ?? { from: today, to: today };
  const metric = detectMetric(q) ?? detectMetric(combined);

  if (!q || isGreetingOnly(q)) {
    return {
      effectiveQuestion: q || 'help',
      period: { from: today, to: today },
      confidence: 'high',
      missingSlot: null,
      metricHint: 'help',
    };
  }

  const periodExplicit = Boolean(periodFromText(q) || periodFromText(combined));
  if (periodExplicit) {
    period = periodFromText(q) ?? periodFromText(combined) ?? period;
  }

  const hinted = metric ?? detectMetric(combined);

  if (!BUSINESS_RE.test(q) && !BUSINESS_RE.test(combined)) {
    if (!hinted && q.length > 1) {
      return {
        effectiveQuestion: q,
        period,
        confidence: 'medium',
        missingSlot: 'metric',
        metricHint: null,
      };
    }
    return {
      effectiveQuestion: q,
      period,
      confidence: 'high',
      missingSlot: null,
      metricHint: hinted,
    };
  }

  if (!hinted) {
    return {
      effectiveQuestion: q,
      period,
      confidence: 'medium',
      missingSlot: 'metric',
      metricHint: null,
    };
  }

  return {
    effectiveQuestion: focusQuestionForMetric(q, hinted),
    period,
    confidence: 'high',
    missingSlot: null,
    metricHint: hinted,
  };
}

export function buildClarificationResponse(slot: 'period' | 'metric' | 'scope', draft: string) {
  if (slot === 'period') {
    return {
      answer:
        'Which period do you want numbers for? (Default desk is today IST if you pick “Today”.)\n\n' +
        (draft ? `You asked about: “${draft}”. ` : '') +
        'Reply with: Today, Yesterday, This month, or Last 7 days.',
      clarifyingQuestions: [
        'Which period — today, yesterday, this month, or last 7 days?',
      ],
      replyOptions: ['Today', 'Yesterday', 'This month', 'Last 7 days'],
      pendingSlot: 'period' as const,
      draftQuestion: draft || 'business summary',
    };
  }
  if (slot === 'metric') {
    const te =
      /[\u0C00-\u0C7F]|eeroju|enti|enta|cheppu/i.test(draft);
    const answer = te
      ? 'ఏ విషయం కావాలి? ఒకటే చెప్తాను — అమ్మకాలు మొత్తం dump కాదు.\n\n' +
        '• ఈరోజు హాజరు (present / absent / mark చేయలేదు)\n• Sales & bills\n• GST\n• Profit\n• Discount report'
      : 'What should I answer? Pick one topic — I will give only that (not full P&L dump).\n\n' +
        '• Today attendance (present / absent / not marked)\n• Sales & bills\n• GST\n• Profit\n• Discount report';
    return {
      answer,
      clarifyingQuestions: ['What should I calculate — sales, expenses, GST, or profit?'],
      replyOptions: [
        'ఈరోజు హాజరు ఎంతమంది',
        'Today all branches sales and net profit',
        'GST collected and what to file',
        'Lowest sales branches today',
      ],
      pendingSlot: 'metric' as const,
      draftQuestion: draft,
    };
  }
  const topic =
    /attend|attad|hajaru|హాజరు/i.test(draft) ? 'attendance' : 'this question';
  return {
    answer:
      `For ${topic}, which scope do you want?\n\n` +
      '• **All companies** — every branch & child GST unit combined\n' +
      '• **One child company** — say the GST company name (e.g. from the dropdown)\n' +
      '• Or use the **GST company** filter at the top of this page',
    clarifyingQuestions: ['All companies, or one child GST company?'],
    replyOptions: ['All companies', 'Primary company only', 'Child company wise list'],
    pendingSlot: 'scope' as const,
    draftQuestion: draft,
  };
}
