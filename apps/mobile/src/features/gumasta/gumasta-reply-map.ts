import type { AnswerCard, GumastaReply } from './types';

type DeskRow = {
  branchId?: string;
  code?: string;
  name?: string;
  grossSales?: number;
  netProfit?: number;
  taxCollected?: number;
};

type AgentDesk = {
  period?: { from: string; to: string };
  scope?: { label?: string };
  totals?: {
    grossSales?: number;
    netProfit?: number;
    taxCollected?: number;
    grossProfit?: number;
    expenses?: number;
    billCount?: number;
  };
  gst?: { outputTaxCollected?: number };
  branches?: DeskRow[];
  lowestSalesBranches?: DeskRow[];
  topNetProfitBranches?: DeskRow[];
  attendance?: {
    activeEmployees?: number;
    present?: number;
    absent?: number;
    leave?: number;
    notMarked?: number;
    marked?: number;
  };
};

export type AgentTurnPayload = {
  answer?: string;
  focus?: string;
  desk?: AgentDesk;
  needsClarification?: boolean;
  replyOptions?: string[];
  ttsHeadline?: string;
};

function periodLabel(desk: AgentDesk): string {
  const from = desk.period?.from;
  const to = desk.period?.to;
  if (!from || !to) return '';
  return from === to ? from : `${from} → ${to}`;
}

function titleWithPeriod(desk: AgentDesk, headline: string): string {
  const p = periodLabel(desk);
  return p ? `${headline} · ${p}` : headline;
}

function uniqueTopBranches(
  rows: DeskRow[],
  valueKey: 'grossSales' | 'netProfit',
  limit = 5,
): DeskRow[] {
  const seen = new Set<string>();
  const sorted = [...rows].sort(
    (a, b) => Number(b[valueKey] ?? 0) - Number(a[valueKey] ?? 0),
  );
  const out: DeskRow[] = [];
  for (const row of sorted) {
    const id = row.branchId ?? `${row.code ?? ''}|${row.name ?? ''}`;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(row);
    if (out.length >= limit) break;
  }
  return out;
}

type SalesBar = { id: string; label: string; total: number; highlight?: boolean };

function barRows(rows: DeskRow[], valueKey: 'grossSales' | 'netProfit'): SalesBar[] {
  const top = uniqueTopBranches(rows, valueKey);
  return top.map((b, i) => {
    const code = String(b.code ?? '').trim();
    const name = String(b.name ?? '').trim();
    const label = code || name.slice(0, 10) || '—';
    return {
      id: b.branchId ?? `${code}-${name}-${i}`,
      label: label.length > 10 ? `${label.slice(0, 9)}…` : label,
      total: Number(b[valueKey] ?? 0),
      highlight: i === 0,
    };
  });
}

function deskSalesCard(desk: AgentDesk, focus: string, valueKey: 'grossSales' | 'netProfit'): AnswerCard | undefined {
  const total =
    valueKey === 'netProfit'
      ? desk.totals?.netProfit
      : desk.totals?.grossSales;
  if (total == null) return undefined;

  const pool =
    valueKey === 'netProfit'
      ? desk.topNetProfitBranches?.length
        ? desk.topNetProfitBranches
        : desk.branches
      : /low/i.test(focus) && desk.lowestSalesBranches?.length
        ? desk.lowestSalesBranches
        : desk.branches;

  const rows = pool ?? [];
  const days =
    rows.length > 0
      ? barRows(rows, valueKey)
      : [
          {
            id: 'period-total',
            label: desk.period?.from === desk.period?.to ? 'Today' : 'Total',
            total: Number(total),
            highlight: true,
          },
        ];

  const headline =
    valueKey === 'netProfit'
      ? 'Net profit'
      : /low/i.test(focus)
        ? 'Lowest sales branches'
        : 'Gross sales';

  return {
    type: 'sales',
    title: titleWithPeriod(desk, desk.scope?.label ?? headline),
    total: Number(total),
    days,
    mix: { cash: 0, upi: 0, card: 0 },
  };
}

type MetricItem = { id: string; label: string; value: number; format?: 'inr' | 'count' };

function deskMetricsCard(desk: AgentDesk, items: MetricItem[], headline: string): AnswerCard {
  return {
    type: 'metrics',
    title: titleWithPeriod(desk, headline),
    items,
  };
}

function deskToCard(desk: AgentDesk, focus: string): AnswerCard | undefined {
  const f = focus.toLowerCase();

  if (f.includes('attend') || f === 'attendance') {
    const a = desk.attendance;
    if (!a) return undefined;
    return deskMetricsCard(desk, [
      { id: 'present', label: 'Present', value: Number(a.present ?? 0), format: 'count' },
      { id: 'absent', label: 'Absent', value: Number(a.absent ?? 0), format: 'count' },
      { id: 'leave', label: 'Leave', value: Number(a.leave ?? 0), format: 'count' },
      { id: 'not-marked', label: 'Not marked', value: Number(a.notMarked ?? 0), format: 'count' },
    ], desk.scope?.label ?? 'Attendance');
  }

  if (f.includes('gst') || f.includes('tax')) {
    const gst = Number(desk.gst?.outputTaxCollected ?? desk.totals?.taxCollected ?? 0);
    return deskMetricsCard(desk, [
      { id: 'gst', label: 'GST collected', value: gst, format: 'inr' },
      { id: 'sales', label: 'Gross sales', value: Number(desk.totals?.grossSales ?? 0), format: 'inr' },
      { id: 'bills', label: 'Bills', value: Number(desk.totals?.billCount ?? 0), format: 'count' },
    ], desk.scope?.label ?? 'GST');
  }

  if (f.includes('profit') || f.includes('margin') || f.includes('net')) {
    const card = deskSalesCard(desk, focus, 'netProfit');
    if (card) return card;
  }

  if (f.includes('sales') || f.includes('branch') || f.includes('overview') || f.includes('help')) {
    const salesCard = deskSalesCard(desk, focus, 'grossSales');
    if (
      salesCard?.type === 'sales' &&
      (salesCard.total > 0 || salesCard.days.some((d) => d.total > 0))
    ) {
      return salesCard;
    }
  }

  const t = desk.totals;
  if (!t) return undefined;
  return deskMetricsCard(desk, [
    { id: 'sales', label: 'Gross sales', value: Number(t.grossSales ?? 0), format: 'inr' },
    { id: 'profit', label: 'Net profit', value: Number(t.netProfit ?? 0), format: 'inr' },
    { id: 'gst', label: 'GST', value: Number(t.taxCollected ?? 0), format: 'inr' },
    { id: 'bills', label: 'Bills', value: Number(t.billCount ?? 0), format: 'count' },
  ], desk.scope?.label ?? 'Business desk');
}

export function mapAgentToGumastaReply(payload: AgentTurnPayload): GumastaReply {
  const answer = String(payload.answer ?? '').trim();
  const focus = String(payload.focus ?? 'overview');
  const desk = payload.desk;
  const followUps =
    (payload.replyOptions?.length ? payload.replyOptions : undefined) ??
    (payload.needsClarification ? [] : undefined);

  const deskCard =
    desk && !payload.needsClarification ? deskToCard(desk, focus) : undefined;

  const speakText =
    typeof payload.ttsHeadline === 'string' && payload.ttsHeadline.trim()
      ? payload.ttsHeadline.trim()
      : answer.split('\n')[0] || answer;

  const clarifyLines = answer
    .split('\n')
    .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);

  let card: AnswerCard | undefined = deskCard;
  if (!card && payload.needsClarification && clarifyLines.length) {
    card = { type: 'brief', title: speakText, lines: clarifyLines.slice(0, 8) };
  } else if (!card && payload.needsClarification === false && clarifyLines.length > 2) {
    card = { type: 'brief', title: speakText, lines: clarifyLines.slice(0, 5) };
  }

  const cardPrimary = card && (card.type === 'sales' || card.type === 'metrics');

  return {
    text: cardPrimary ? speakText : card?.type === 'brief' ? '' : speakText || answer || '—',
    card,
    followUps,
    ttsText: speakText,
  };
}
