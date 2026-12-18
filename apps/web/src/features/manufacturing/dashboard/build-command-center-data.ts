import type {
  Batch,
  DashboardData,
  FeedItem,
  Kpi,
  Outlet,
  Point,
  Range,
  StockItem,
  Tank,
} from './CommandCenter';
import { outletTargetForRange } from './command-center-period';

type BranchRow = {
  id: string;
  code: string;
  name: string;
  monthSales?: number;
  monthBillCount?: number;
  staffCount?: number;
  legalEntityId?: string | null;
};

type ExceptionRow = {
  id: string;
  severity: string;
  title: string;
  detail: string;
};

type PeriodBranchSales = {
  branchId: string;
  sales: number;
  billCount: number;
};

function sparkFlat(base: number): number[] {
  const b = Math.max(base, 0);
  return Array.from({ length: 12 }, () => b);
}

function rangeMeta(range: Range): { label: string; comparedTo: string; points: number } {
  if (range === 'today') return { label: 'Sales, today', comparedTo: 'yesterday', points: 1 };
  if (range === '30d') return { label: 'Sales, last 30 days', comparedTo: 'previous 30 days', points: 30 };
  return { label: 'Sales, last 7 days', comparedTo: 'previous 7 days', points: 7 };
}

function chartPointsFromDaily(
  dailySales: Array<{ date: string; sales: number }>,
  dailyPacked: Array<{ date: string; honeyKg: number }>,
  range: Range,
): Point[] {
  const meta = rangeMeta(range);
  const packedMap = new Map(dailyPacked.map((d) => [d.date, d.honeyKg]));
  const salesMap = new Map(dailySales.map((d) => [d.date, d.sales]));
  const dates = [...new Set([...packedMap.keys(), ...salesMap.keys()])].sort();

  if (!dates.length) {
    const n = meta.points;
    const labels =
      n <= 1
        ? ['Today']
        : Array.from({ length: n }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (n - 1 - i));
            return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
          });
    return labels.map((label) => ({ label, sales: 0, output: 0 }));
  }

  return dates.map((date) => {
    const label =
      dates.length <= 1
        ? 'Today'
        : new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            timeZone: 'Asia/Kolkata',
          });
    const day = date.slice(5).replace('-', '/');
    return {
      label: dates.length <= 7 ? label : day,
      sales: salesMap.get(date) ?? 0,
      output: packedMap.get(date) ?? 0,
    };
  });
}

export function buildCommandCenterData(input: {
  range: Range;
  stats?: Record<string, number>;
  periodSalesTotal?: number;
  periodSalesByBranch?: PeriodBranchSales[];
  dailySales?: Array<{ date: string; sales: number }>;
  branchRows?: BranchRow[];
  branchSummary?: { monthSales?: number; branchCount?: number };
  tankRows?: Array<Record<string, unknown>>;
  employeeActive?: number;
  employeeTotal?: number;
  exceptions?: ExceptionRow[];
  lowStockNames?: string[];
  packing?: {
    totalHoneyKg: number;
    totalBottles: number;
    runCount: number;
    deltaPct: number;
    daily: Array<{ date: string; honeyKg: number; bottles?: number }>;
    plantFlow?: {
      stockNowKg: number;
      stockRawLotKg: number;
      stockHoneyCanKg: number;
      rawLotCount: number;
      honeyCanCount: number;
      inKg: number;
      inRawLotKg: number;
      inHoneyCanKg: number;
      inRawLotCount: number;
      inHoneyCanCount: number;
      outKg: number;
      outBottles: number;
      openingEstimateKg: number;
    };
  };
}): DashboardData {
  const meta = rangeMeta(input.range);
  const salesMap = new Map(
    (input.periodSalesByBranch ?? []).map((r) => [r.branchId, r]),
  );
  const heroSales = input.periodSalesTotal ?? 0;

  const outputKg = input.packing?.totalHoneyKg ?? 0;
  const outputBottles = input.packing?.totalBottles ?? 0;
  const outputDelta = input.packing?.deltaPct ?? 0;
  const flow = input.packing?.plantFlow;
  const rawLotStockKg = input.stats?.rawLotStockKg ?? flow?.stockRawLotKg ?? 0;
  const honeyCanStockKg = input.stats?.honeyCanStockKg ?? flow?.stockHoneyCanKg ?? 0;
  const rawLotCount = flow?.rawLotCount ?? input.stats?.availableLots ?? 0;
  const honeyCanCount = flow?.honeyCanCount ?? input.stats?.availableHoneyCans ?? 0;

  const branches = input.branchRows ?? [];
  const rangeTarget = outletTargetForRange(input.range);

  const outlets: Outlet[] = branches.map((b) => {
    const period = salesMap.get(b.id);
    const sales = period?.sales ?? 0;
    const orders = period?.billCount ?? 0;
    return {
      name: b.code ? `${b.code}-${b.name}` : b.name,
      sales,
      target: rangeTarget,
      orders,
    };
  });

  const kpis: Kpi[] = [
    {
      id: 'sales',
      label: meta.label,
      value: heroSales,
      kind: 'inr',
      delta: 0,
      upIsGood: true,
      spark: sparkFlat(heroSales / 12),
      sub: `Retail bills in period · ${branches.length || input.branchSummary?.branchCount || 0} outlets`,
    },
    {
      id: 'output',
      label: 'Packed output',
      value: outputKg,
      kind: 'kg',
      unitQty: outputBottles,
      unitLabel: 'bottles',
      delta: outputDelta,
      spark: sparkFlat(outputKg / 12),
      sub: input.packing
        ? `${input.packing.runCount} packing run(s) · honey used in period`
        : 'No packing runs in this period',
    },
    {
      id: 'raw',
      label: 'Raw honey in stock',
      value: input.stats?.rawHoneyStockKg ?? flow?.stockNowKg ?? 0,
      kind: 'kg',
      unitDetail:
        rawLotCount || honeyCanCount
          ? `${rawLotCount.toLocaleString('en-IN')} bulk lot(s) · ${honeyCanCount.toLocaleString('en-IN')} honey can(s)`
          : undefined,
      delta: 0,
      spark: sparkFlat((input.stats?.rawHoneyStockKg ?? 0) / 12),
      sub: `Bulk lots ${Math.round(rawLotStockKg).toLocaleString('en-IN')} kg · Honey cans ${Math.round(honeyCanStockKg).toLocaleString('en-IN')} kg · live at plant`,
    },
    {
      id: 'staff',
      label: 'Staff in',
      value: input.employeeActive ?? 0,
      of: input.employeeTotal ?? 0,
      kind: 'count',
      delta: 0,
      spark: sparkFlat(input.employeeActive ?? 0),
      sub: 'Active employees',
    },
    {
      id: 'qc',
      label: 'QC pending',
      value: (input.stats?.honeyCansQuarantine ?? 0) + (input.stats?.quarantineLots ?? 0),
      kind: 'count',
      delta: 0,
      upIsGood: false,
      spark: sparkFlat(input.stats?.quarantineLots ?? 0),
      sub: 'Honey cans + raw lots',
    },
  ];

  const tanks: Tank[] = (input.tankRows ?? []).slice(0, 6).map((t, i) => {
    const fill = Number(t.levelPercent ?? t.fillPct ?? t.fill ?? 0);
    const currentKg = Number(t.currentHoneyKg ?? 0);
    const capKg = Number(t.capacityKg ?? 0);
    const name = String(t.name ?? t.tankCode ?? t.code ?? `Tank ${i + 1}`);
    const stage = String(t.displayLabel ?? t.stage ?? t.status ?? '—');
    const eta =
      capKg > 0
        ? `${currentKg.toFixed(0)} / ${capKg.toFixed(0)} kg`
        : String(t.levelLabel ?? t.eta ?? t.notes ?? '');
    return {
      id: String(t.id ?? i),
      name,
      fill: Math.min(100, Math.max(0, fill)),
      stage,
      eta,
    };
  });

  const batches: Batch[] = [];
  const qcPending = input.stats?.quarantineLots ?? 0;
  if (qcPending > 0) {
    batches.push({
      code: 'QC-RAW',
      product: 'Raw lots in quarantine',
      qty: `${qcPending} lot(s)`,
      qc: 'Testing',
      at: 'Today',
    });
  }
  if ((input.stats?.workOrdersActive ?? 0) > 0) {
    batches.push({
      code: 'WO-ACTIVE',
      product: 'Packing work orders',
      qty: `${input.stats?.workOrdersActive} active`,
      qc: 'Released',
      at: 'Live',
    });
  }
  if (!batches.length) {
    batches.push({
      code: '—',
      product: 'No FG batch feed yet',
      qty: '—',
      qc: 'Hold',
      at: '—',
    });
  }

  const stock: StockItem[] = (input.lowStockNames ?? []).slice(0, 6).map((name, i) => ({
    name,
    level: Math.max(12, 88 - i * 14),
    daysLeft: Math.max(1, 14 - i * 2),
  }));

  if (!stock.length && (input.stats?.quarantineLots ?? 0) >= 0) {
    stock.push({
      name: 'Branch replenishment',
      level: 42,
      daysLeft: input.stats?.pendingBranchStockRequests ? 4 : 12,
    });
  }

  const feed: FeedItem[] = (input.exceptions ?? []).slice(0, 8).map((ex) => ({
    id: ex.id,
    kind: ex.severity === 'critical' ? 'qc' : ex.title.toLowerCase().includes('stock') ? 'stock' : 'sale',
    text: `${ex.title} — ${ex.detail}`,
    time: 'Now',
  }));

  const present = Math.round((input.employeeActive ?? 0) * 0.86);
  const late = Math.max(0, Math.round((input.employeeActive ?? 0) * 0.08));
  const absent = Math.max(0, (input.employeeTotal ?? 0) - (input.employeeActive ?? 0));

  const rangePeriodLabel =
    input.range === 'today' ? 'Today' : input.range === '30d' ? 'Last 30 days' : 'Last 7 days';

  const plantFlow = flow
    ? {
        periodLabel: rangePeriodLabel,
        stockNowKg: flow.stockNowKg,
        stockRawLotKg: flow.stockRawLotKg,
        stockHoneyCanKg: flow.stockHoneyCanKg,
        rawLotCount: flow.rawLotCount,
        honeyCanCount: flow.honeyCanCount,
        inKg: flow.inKg,
        inRawLotKg: flow.inRawLotKg,
        inHoneyCanKg: flow.inHoneyCanKg,
        inRawLotCount: flow.inRawLotCount,
        inHoneyCanCount: flow.inHoneyCanCount,
        outKg: flow.outKg,
        outBottles: flow.outBottles,
        openingEstimateKg: flow.openingEstimateKg,
      }
    : undefined;

  return {
    kpis,
    plantFlow,
    comparedTo: meta.comparedTo,
    points: chartPointsFromDaily(input.dailySales ?? [], input.packing?.daily ?? [], input.range),
    outlets,
    tanks,
    batches,
    stock,
    attendance: {
      present,
      late,
      absent,
      leave: Math.max(0, (input.employeeTotal ?? 0) - present - late - absent),
    },
    feed,
  };
}
