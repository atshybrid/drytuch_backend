'use client';

import { cn } from '@/lib/utils';

export type AgentDeskRow = {
  branchId: string;
  code: string;
  name: string;
  legalEntityName: string | null;
  grossSales: number;
  taxCollected: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
  billCount?: number;
};

export type AgentDeskSnapshot = {
  period: { from: string; to: string };
  scope?: { label: string };
  totals: {
    grossSales: number;
    taxCollected: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
    billCount: number;
  };
  gst?: {
    outputTaxCollected: number;
    filingNote: string;
    taxableHint?: string;
  };
  byLegalEntity?: Array<{
    legalEntityId: string | null;
    legalName: string;
    isPrimary: boolean;
    totals: AgentDeskSnapshot['totals'];
    branches: AgentDeskRow[];
  }>;
  branches?: AgentDeskRow[];
  lowestSalesBranches?: AgentDeskRow[];
  topNetProfitBranches?: AgentDeskRow[];
  attendance?: {
    activeEmployees: number;
    marked: number;
    present: number;
    absent: number;
    leave: number;
    notMarked: number;
    rows: Array<{ name: string; code: string; status: string }>;
  };
  note?: string;
};

function inr(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function periodLabel(p: { from: string; to: string }) {
  return p.from === p.to ? p.from : `${p.from} → ${p.to}`;
}

function BarRows({
  rows,
  valueKey,
  warnIds,
  maxItems = 8,
}: {
  rows: AgentDeskRow[];
  valueKey: 'grossSales' | 'netProfit' | 'taxCollected';
  warnIds?: Set<string>;
  maxItems?: number;
}) {
  const slice = rows.slice(0, maxItems);
  const max = Math.max(...slice.map((r) => r[valueKey]), 1);
  if (slice.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-stone-500">No branch data for this period.</p>
    );
  }
  return (
    <div className="ga-bar-list">
      {slice.map((b) => {
        const v = b[valueKey];
        const pct = Math.max(4, (v / max) * 100);
        const warn = warnIds?.has(b.branchId);
        return (
          <div key={b.branchId} className="ga-bar-row">
            <div className="min-w-0">
              <div className="truncate font-semibold text-stone-800">{b.code}</div>
              <div className="truncate text-2xs text-stone-500">{b.name}</div>
            </div>
            <div className="ga-bar-track">
              <div
                className={cn('ga-bar-fill', warn && 'warn', v < 0 && 'bad')}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums text-stone-800">{inr(v)}</span>
          </div>
        );
      })}
    </div>
  );
}

function EntityTable({ groups }: { groups: AgentDeskSnapshot['byLegalEntity'] }) {
  if (!groups?.length) return null;
  return (
    <div className="ga-table-wrap">
      <table className="ga-table">
        <thead>
          <tr>
            <th>GST company</th>
            <th className="num">Sales</th>
            <th className="num">Expenses</th>
            <th className="num">Net profit</th>
            <th className="num">Branches</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.legalEntityId ?? 'none'}>
              <td className="font-medium">
                {g.legalName}
                {g.isPrimary ? <span className="text-stone-400"> · primary</span> : null}
              </td>
              <td className="num">{inr(g.totals.grossSales)}</td>
              <td className="num">{inr(g.totals.expenses)}</td>
              <td className="num">{inr(g.totals.netProfit)}</td>
              <td className="num">{g.branches.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BranchTable({
  rows,
  highlightLow,
}: {
  rows: AgentDeskRow[];
  highlightLow?: AgentDeskRow[];
}) {
  const lowSet = new Set((highlightLow ?? []).map((b) => b.branchId));
  if (!rows.length) return null;
  return (
    <div className="ga-table-wrap">
      <table className="ga-table">
        <thead>
          <tr>
            <th>Branch</th>
            <th>Company</th>
            <th className="num">Sales</th>
            <th className="num">GST</th>
            <th className="num">Net profit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.branchId} className={cn(lowSet.has(b.branchId) && 'row-warn')}>
              <td className="font-medium">{b.code} {b.name}</td>
              <td className="text-stone-600">{b.legalEntityName ?? '—'}</td>
              <td className="num">{inr(b.grossSales)}</td>
              <td className="num">{inr(b.taxCollected)}</td>
              <td className="num">{inr(b.netProfit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function agentReplyHeadline(focus: string, desk: AgentDeskSnapshot): string {
  const p = periodLabel(desk.period);
  switch (focus) {
    case 'low_sales':
      return `Lowest sales branches · ${p}`;
    case 'gst':
      return `GST collected on bills · ${p}`;
    case 'by_entity':
      return `Child companies · ${p}`;
    case 'profit':
      return `Profit summary · ${p}`;
    case 'attendance':
      return `Attendance · ${p}`;
    case 'overview':
      return `${desk.scope?.label ?? 'All branches'} · ${p}`;
    default:
      return p;
  }
}

export function AgentReplyVisual({
  focus,
  desk,
  needsClarification,
  answer,
}: {
  focus: string;
  desk?: AgentDeskSnapshot;
  needsClarification?: boolean;
  answer: string;
}) {
  if (needsClarification || focus.startsWith('clarify')) {
    return <div className="ga-clarify whitespace-pre-wrap">{answer}</div>;
  }
  if (!desk) {
    return <div className="ga-clarify">{answer}</div>;
  }

  const warnIds = new Set((desk.lowestSalesBranches ?? []).map((b) => b.branchId));
  const pLabel = periodLabel(desk.period);

  if (focus === 'attendance' && desk.attendance) {
    const att = desk.attendance;
    return (
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div>
            <div className="ga-panel-title">Staff attendance</div>
            <div className="ga-panel-sub">{pLabel}</div>
          </div>
        </div>
        <div className="ga-profit-flow">
          <div className="ga-profit-block sales">
            <div className="text-2xs font-bold uppercase opacity-80">Present</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{att.present}</div>
          </div>
          <div className="ga-profit-block exp">
            <div className="text-2xs font-bold uppercase opacity-80">Absent</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{att.absent}</div>
          </div>
          <div className="ga-profit-block net">
            <div className="text-2xs font-bold uppercase opacity-80">Not marked</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{att.notMarked}</div>
          </div>
        </div>
        {att.rows.length ? (
          <div className="ga-table-wrap border-t border-stone-100">
            <table className="ga-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {att.rows.map((r) => (
                  <tr key={r.code + r.name}>
                    <td className="font-mono text-xs">{r.code}</td>
                    <td>{r.name}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-3 text-xs text-stone-600">No attendance rows for this date yet.</p>
        )}
      </div>
    );
  }

  if (focus === 'gst') {
    const gst = desk.gst?.outputTaxCollected ?? desk.totals.taxCollected;
    return (
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div>
            <div className="ga-panel-title">GST on retail bills</div>
            <div className="ga-panel-sub">{pLabel}</div>
          </div>
        </div>
        <div className="ga-gst-hero">
          <div className="ga-gst-amount">{inr(gst)}</div>
          <p className="mt-2 text-xs text-stone-600">Output tax collected in this period (approx.)</p>
        </div>
        {desk.gst?.filingNote ? (
          <p className="border-t border-stone-100 px-4 py-3 text-xs leading-relaxed text-stone-600">
            {desk.gst.filingNote}
          </p>
        ) : null}
      </div>
    );
  }

  if (focus === 'profit') {
    const t = desk.totals;
    return (
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div>
            <div className="ga-panel-title">Profit flow</div>
            <div className="ga-panel-sub">{pLabel}</div>
          </div>
        </div>
        <div className="ga-profit-flow">
          <div className="ga-profit-block sales">
            <div className="text-2xs font-bold uppercase opacity-80">Gross profit</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{inr(t.grossProfit)}</div>
          </div>
          <div className="ga-profit-block exp">
            <div className="text-2xs font-bold uppercase opacity-80">Expenses</div>
            <div className="mt-1 text-lg font-bold tabular-nums">−{inr(t.expenses)}</div>
          </div>
          <div className="ga-profit-block net">
            <div className="text-2xs font-bold uppercase opacity-80">Net profit</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{inr(t.netProfit)}</div>
          </div>
        </div>
        <div className="ga-panel-head border-t border-stone-100">
          <div className="ga-panel-title">Top net profit branches</div>
        </div>
        <BarRows rows={desk.topNetProfitBranches ?? []} valueKey="netProfit" maxItems={5} />
      </div>
    );
  }

  if (focus === 'low_sales') {
    const rows = desk.lowestSalesBranches ?? [];
    return (
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div>
            <div className="ga-panel-title">Weakest branches by sales</div>
            <div className="ga-panel-sub">{pLabel}</div>
          </div>
        </div>
        <BarRows rows={rows} valueKey="grossSales" warnIds={warnIds} />
        <BranchTable rows={rows} highlightLow={rows} />
      </div>
    );
  }

  if (focus === 'by_entity') {
    return (
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div>
            <div className="ga-panel-title">By GST company</div>
            <div className="ga-panel-sub">{pLabel}</div>
          </div>
        </div>
        <EntityTable groups={desk.byLegalEntity} />
        <div className="ga-panel-head border-t border-stone-100">
          <div className="ga-panel-title">Sales by branch</div>
        </div>
        <BarRows rows={desk.branches ?? []} valueKey="grossSales" warnIds={warnIds} maxItems={6} />
      </div>
    );
  }

  return (
    <div className="ga-panel">
      <div className="ga-panel-head">
        <div>
          <div className="ga-panel-title">Today&apos;s desk</div>
          <div className="ga-panel-sub">{desk.scope?.label ?? 'All branches'} · {pLabel}</div>
        </div>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-bold text-emerald-900">
          {desk.totals.billCount} bills
        </span>
      </div>
      <BarRows rows={desk.branches ?? []} valueKey="grossSales" warnIds={warnIds} />
      <EntityTable groups={desk.byLegalEntity} />
    </div>
  );
}

export function AgentDeskHero({ desk }: { desk: AgentDeskSnapshot }) {
  const t = desk.totals;
  const p = periodLabel(desk.period);
  return (
    <div className="ga-hero">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-white/90">Live branch P&amp;L</p>
          <p className="text-xs text-white/60">{desk.scope?.label ?? 'All child companies'}</p>
        </div>
        <span className="ga-period-pill">{p}</span>
      </div>
      <div className="ga-kpi-grid">
        {[
          { label: 'Sales', value: inr(t.grossSales) },
          { label: 'Expenses', value: inr(t.expenses) },
          { label: 'GST', value: inr(t.taxCollected) },
          { label: 'Gross profit', value: inr(t.grossProfit) },
          { label: 'Net profit', value: inr(t.netProfit) },
          { label: 'Bills', value: String(t.billCount) },
        ].map((k) => (
          <div key={k.label} className="ga-kpi">
            <div className="ga-kpi-label">{k.label}</div>
            <div className="ga-kpi-value">{k.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AgentLiveSidePanel({ desk }: { desk: AgentDeskSnapshot }) {
  const mix = [
    { label: 'Sales', value: desk.totals.grossSales, cls: 'ga-bar-fill' },
    { label: 'Expenses', value: desk.totals.expenses, cls: 'ga-bar-fill bad' },
    { label: 'Net profit', value: Math.max(0, desk.totals.netProfit), cls: 'ga-bar-fill warn' },
  ];
  const mixMax = Math.max(...mix.map((m) => m.value), 1);

  return (
    <div className="ga-side-sticky space-y-4">
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div className="ga-panel-title">P&amp;L mix</div>
          <div className="ga-panel-sub">Relative scale</div>
        </div>
        <div className="ga-bar-list">
          {mix.map((m) => (
            <div key={m.label} className="ga-bar-row">
              <span className="text-xs font-semibold text-stone-700">{m.label}</span>
              <div className="ga-bar-track">
                <div className={m.cls} style={{ width: `${Math.max(4, (m.value / mixMax) * 100)}%` }} />
              </div>
              <span className="text-xs font-bold tabular-nums">{inr(m.value)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="ga-panel">
        <div className="ga-panel-head">
          <div className="ga-panel-title">Branch leaderboard</div>
          <div className="ga-panel-sub">By sales</div>
        </div>
        <BarRows
          rows={(desk.branches ?? []).slice().sort((a, b) => b.grossSales - a.grossSales)}
          valueKey="grossSales"
          maxItems={6}
        />
      </div>
      {desk.note ? <p className="text-2xs leading-relaxed text-stone-500 px-1">{desk.note}</p> : null}
    </div>
  );
}
