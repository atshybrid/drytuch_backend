"use client";

/**
 * Command center dashboard for a Next.js (App Router) admin panel.
 * Plain React + the CSS file next to it. Charts are hand-built SVG, no chart library.
 *
 *   components/CommandCenter.tsx    (this file)
 *   components/command-center.css
 *
 * It renders the page content only (no sidebar), so drop it inside your existing layout.
 * Everything is driven by one `data` object and a `range`; scope changes re-render every card.
 *
 * <CommandCenter
 *   title="Command center"
 *   subtitle="CO Foods · Manufacturing and retail"
 *   range={range}
 *   onRangeChange={setRange}          // "today" | "7d" | "30d"
 *   refreshing={isFetching}           // dims the cards while new data loads, no layout jump
 *   data={data}                       // see DashboardData
 *   onReorder={(item) => ...}
 * />
 *
 * Fonts (optional, app/layout.tsx): Bricolage Grotesque (page title only), Geist, Geist Mono.
 */

import './command-center.css';
import * as React from "react";

/* ------------------------------------------------------------------ types */
export type Range = "today" | "7d" | "30d";
export type Kpi = {
  id: string;
  label: string;
  value: number;
  kind: "inr" | "kg" | "count";
  /** shown as "/ of" next to the value, e.g. staff in 31 / 36 */
  of?: number;
  /** secondary count line under the main figure (e.g. bottles packed) */
  unitQty?: number;
  unitLabel?: string;
  /** free-form qty line (e.g. lots + cans) */
  unitDetail?: string;
  /** percent change vs the compared period */
  delta: number;
  upIsGood?: boolean;
  /** 12 points, oldest first; the last 3 are drawn as the current period */
  spark: number[];
  sub: string;
};
export type PlantFlow = {
  periodLabel: string;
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
export type Point = { label: string; sales: number; output: number };
export type Outlet = { name: string; sales: number; target: number; orders: number };
export type Tank = { id: string; name: string; fill: number; stage: string; eta: string };
export type Batch = { code: string; product: string; qty: string; qc: "Released" | "Testing" | "Hold"; at: string };
export type StockItem = { name: string; level: number; daysLeft: number };
export type Attendance = { present: number; late: number; absent: number; leave: number };
export type FeedItem = { id: string; kind: "sale" | "qc" | "stock" | "staff" | "po"; text: string; time: string };
export type DashboardData = {
  kpis: Kpi[]; // first one is the hero figure
  plantFlow?: PlantFlow;
  comparedTo: string; // "yesterday", "previous 7 days"
  points: Point[];
  outlets: Outlet[];
  tanks: Tank[];
  batches: Batch[];
  stock: StockItem[];
  attendance: Attendance;
  feed: FeedItem[];
};

type Props = {
  data: DashboardData;
  range: Range;
  onRangeChange: (r: Range) => void;
  title?: string;
  subtitle?: string;
  refreshing?: boolean;
  updatedAt?: string;
  embedded?: boolean;
  legalEntities?: Array<{ id: string; legalName: string; name?: string }>;
  legalEntityId?: string;
  onLegalEntityChange?: (id: string) => void;
  onReorder?: (item: StockItem) => void;
};

const RANGES: { id: Range; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
];

/* ---------------------------------------------------------------- helpers */
const cssVars = (o: Record<string, string | number>) => o as React.CSSProperties;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const fmtInr = (n: number) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr`
  : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)}L`
  : n >= 1e3 ? `₹${(n / 1e3).toFixed(1)}K`
  : `₹${Math.round(n)}`;
/** Weight in kg (Indian grouping). Tonnes only in subtitle — never bare “t”. */
const fmtKg = (n: number) => `${Math.round(n).toLocaleString('en-IN')} kg`;
const fmtKgPrecise = (n: number) =>
  `${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })} kg`;
const fmtKgTonnesHint = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(2)} tonnes` : '';
const fmtCount = (n: number) => n.toLocaleString('en-IN');
const fmtKpi = (k: Kpi) => (v: number) => (k.kind === "inr" ? fmtInr(v) : k.kind === "kg" ? fmtKg(v) : String(Math.round(v)));
const axisInr = (n: number) => (n === 0 ? "₹0" : n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}K` : `₹${n}`);
const axisNum = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}K` : String(Math.round(n)));

function niceScale(max: number, ticks: number) {
  const raw = Math.max(max, 1) / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { step, max: step * ticks };
}

/* ------------------------------------------------------------------ icons */
const PATHS = {
  sale: "M7 5h10M7 9h10M9 5c4 0 6 1.4 6 4s-2 4-6 4l6 6",
  qc: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4",
  stock: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  staff: "M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5A6.5 6.5 0 0 1 21.5 20",
  po: "M7 3h8l4 4v14H7zM15 3v4h4M10 13h6M10 17h6",
  check: "m5 12 4.5 4.5L19 7",
  clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
  alert: "M12 4l9 16H3zM12 10v4M12 17v.4",
  up: "M12 6l7 11H5z",
  down: "M12 18 5 7h14z",
} as const;
type IconName = keyof typeof PATHS;
const Icon = ({ name, cls = "cc-i" }: { name: IconName; cls?: string }) => (
  <svg className={cls} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

/* -------------------------------------------------------------- small bits */
function CountUp({ to, fmt }: { to: number; fmt: (v: number) => string }) {
  const [v, setV] = React.useState(reduced() ? to : 0);
  const from = React.useRef(0);
  React.useEffect(() => {
    if (reduced()) return setV(to);
    let raf = 0;
    let t0 = 0;
    const start = from.current;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / 1000);
      const cur = start + (to - start) * (1 - Math.pow(1 - p, 3));
      from.current = cur;
      setV(cur);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{fmt(v)}</>;
}

function Delta({ v, upIsGood = true }: { v: number; upIsGood?: boolean }) {
  const tone = v === 0 ? "flat" : v > 0 === upIsGood ? "good" : "bad";
  return (
    <span className={`cc-delta ${tone}`}>
      {v !== 0 && <Icon name={v > 0 ? "up" : "down"} />}
      {v > 0 ? "+" : ""}{v.toFixed(1)}%
    </span>
  );
}

function Spark({ data, big = false }: { data: number[]; big?: boolean }) {
  const w = big ? 380 : 120;
  const h = big ? 64 : 36;
  const pad = 5;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i) => [pad + (i * (w - pad * 2)) / (data.length - 1), pad + (1 - (v - min) / (max - min || 1)) * (h - pad * 2)]);
  const line = (p: number[][]) => p.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className={`cc-spark${big ? " big" : ""}`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMaxYMid meet" aria-hidden="true">
      {big && <path className="area" d={`${line(pts)} L${last[0]} ${h} L${pts[0][0]} ${h}Z`} />}
      <path className="base" d={line(pts)} pathLength={1} />
      <path className="hi" d={line(pts.slice(-3))} pathLength={1} />
      <circle className="dot" cx={last[0]} cy={last[1]} r={4} />
    </svg>
  );
}

function PlantFlowStrip({ f }: { f: PlantFlow }) {
  return (
    <section className="cc-card c-flow cc-plant-flow" style={cssVars({ "--i": 5 })} aria-label="Plant honey stock movement">
      <header className="cc-ch">
        <div>
          <h2>Plant honey — stock & movement</h2>
          <p>
            {f.periodLabel}: what came in (GRN / weighment) vs honey used in packing. Closing stock is live now.
          </p>
        </div>
      </header>
      <div className="cc-flow-grid">
        <div className="cc-flow-col">
          <span className="cc-flow-k">Opening (est.)</span>
          <strong className="cc-flow-v">{fmtKgPrecise(f.openingEstimateKg)}</strong>
          <span className="cc-flow-hint">Start of {f.periodLabel.toLowerCase()}</span>
        </div>
        <div className="cc-flow-col in">
          <span className="cc-flow-k">Received (in)</span>
          <strong className="cc-flow-v">{fmtKgPrecise(f.inKg)}</strong>
          <span className="cc-flow-hint">
            Bulk {fmtKgPrecise(f.inRawLotKg)} ({fmtCount(f.inRawLotCount)} lot(s)) · Cans {fmtKgPrecise(f.inHoneyCanKg)} ({fmtCount(f.inHoneyCanCount)} can(s))
          </span>
        </div>
        <div className="cc-flow-col out">
          <span className="cc-flow-k">Packed (out)</span>
          <strong className="cc-flow-v">{fmtKgPrecise(f.outKg)}</strong>
          <span className="cc-flow-hint">{fmtCount(f.outBottles)} bottle(s) filled</span>
        </div>
        <div className="cc-flow-col now">
          <span className="cc-flow-k">Stock now</span>
          <strong className="cc-flow-v">{fmtKgPrecise(f.stockNowKg)}</strong>
          <span className="cc-flow-hint">
            {fmtCount(f.rawLotCount)} lot(s) · {fmtCount(f.honeyCanCount)} can(s) · bulk {fmtKgPrecise(f.stockRawLotKg)} + cans {fmtKgPrecise(f.stockHoneyCanKg)}
          </span>
        </div>
      </div>
      <p className="cc-flow-eq" title="Approximate when other adjustments exist">
        ≈ Opening + In − Out = Now ({fmtKgPrecise(f.openingEstimateKg)} + {fmtKgPrecise(f.inKg)} − {fmtKgPrecise(f.outKg)} ≈ {fmtKgPrecise(f.stockNowKg)})
      </p>
    </section>
  );
}

function Card({ cls, title, caption, right, children }: { cls: string; title: string; caption?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`cc-card ${cls}`}>
      <header className="cc-ch">
        <div><h2>{title}</h2>{caption && <p>{caption}</p>}</div>
        {right}
      </header>
      {children}
    </section>
  );
}

/* ------------------------------------------------------- sales + output */
function Chart({ points, animKey }: { points: Point[]; animKey: string }) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(640);
  const [hi, setHi] = React.useState<number | null>(null);
  const [view, setView] = React.useState<"chart" | "table">("chart");

  React.useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const upd = () => setW(Math.max(280, el.clientWidth));
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  const padL = 54, padR = 16, padT = 12, aH = 168, gap = 20, bH = 64, axH = 28;
  const H = padT + aH + gap + bH + axH;
  const n = points.length;
  const plotW = Math.max(10, w - padL - padR);
  const step = plotW / n;
  const X = (i: number) => padL + step * (i + 0.5);
  const sMax = niceScale(Math.max(...points.map((p) => p.sales)), 4);
  const oMax = niceScale(Math.max(...points.map((p) => p.output)), 2);
  const yA = (v: number) => padT + aH - (v / sMax.max) * aH;
  const bTop = padT + aH + gap;
  const bBase = bTop + bH;
  const yB = (v: number) => bBase - (v / oMax.max) * bH;
  const bw = Math.min(24, step * 0.6);
  const r = 4;

  const linePath = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${yA(p.sales).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${X(n - 1).toFixed(1)} ${padT + aH} L${X(0).toFixed(1)} ${padT + aH}Z`;
  const barPath = (x: number, v: number) => {
    const top = yB(v);
    const hh = Math.max(1, bBase - top);
    const rr = Math.min(r, hh);
    return `M${x - bw / 2} ${bBase}V${top + rr}Q${x - bw / 2} ${top} ${x - bw / 2 + rr} ${top}H${x + bw / 2 - rr}Q${x + bw / 2} ${top} ${x + bw / 2} ${top + rr}V${bBase}Z`;
  };
  const peak = points.reduce((b, p, i) => (p.output > points[b].output ? i : b), 0);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 62))));
  const sTicks = Array.from({ length: 5 }, (_, i) => i * sMax.step);
  const oTicks = Array.from({ length: 3 }, (_, i) => i * oMax.step);
  const lastI = n - 1;

  const idxFrom = (clientX: number) => {
    const b = boxRef.current?.getBoundingClientRect();
    if (!b) return 0;
    return clamp(Math.floor((clientX - b.left - padL) / step), 0, n - 1);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); setHi((h) => clamp((h ?? -1) + 1, 0, n - 1)); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setHi((h) => clamp((h ?? n) - 1, 0, n - 1)); }
    if (e.key === "Escape") setHi(null);
  };
  const tipLeft = hi === null ? 0 : X(hi) + 190 > w ? X(hi) - 14 - 170 : X(hi) + 14;

  return (
    <>
      <div className="cc-legend-row">
        <ul className="cc-legend">
          <li><i className="k line s1" />Sales (₹)</li>
          <li><i className="k bar s2" />Packed honey (kg)</li>
        </ul>
        <div className="cc-mini-seg" role="group" aria-label="Chart or table">
          <button aria-pressed={view === "chart"} onClick={() => setView("chart")}>Chart</button>
          <button aria-pressed={view === "table"} onClick={() => setView("table")}>Table</button>
        </div>
      </div>

      {view === "chart" ? (
        <div className="cc-chart" ref={boxRef} style={{ height: H }}>
          <svg width={w} height={H} onKeyDown={onKey} tabIndex={0} onBlur={() => setHi(null)} aria-label="Sales and packed output over time. Use left and right arrow keys to inspect each period.">
            {/* grid + axes */}
            {sTicks.map((t) => (
              <g key={`a${t}`}>
                <line className={t === 0 ? "axis" : "grid"} x1={padL} x2={w - padR} y1={yA(t)} y2={yA(t)} />
                <text className="tick" x={padL - 8} y={yA(t) + 4} textAnchor="end">{axisInr(t)}</text>
              </g>
            ))}
            {oTicks.map((t) => (
              <g key={`b${t}`}>
                <line className={t === 0 ? "axis" : "grid"} x1={padL} x2={w - padR} y1={yB(t)} y2={yB(t)} />
                <text className="tick" x={padL - 8} y={yB(t) + 4} textAnchor="end">{axisNum(t)}</text>
              </g>
            ))}
            {points.map((p, i) => (i % every === 0 ? <text key={p.label} className="tick" x={X(i)} y={H - 8} textAnchor="middle">{p.label}</text> : null))}

            {/* marks, keyed so a new range redraws them */}
            <g key={animKey}>
              <path className="cc-area" d={areaPath} />
              <path className="cc-line" d={linePath} pathLength={1} />
              {points.map((p, i) => (
                <path key={p.label} className={`cc-bar${hi === i ? " on" : ""}`} d={barPath(X(i), p.output)} style={cssVars({ "--d": i })} />
              ))}
            </g>

            {/* selective direct labels: endpoint of sales, peak of output */}
            <circle className="cc-dot" cx={X(lastI)} cy={yA(points[lastI].sales)} r={4} />
            <text className="cc-lbl" x={Math.min(X(lastI) + 4, w - padR)} y={yA(points[lastI].sales) - 12} textAnchor="end">{fmtInr(points[lastI].sales)}</text>
            <text className="cc-lbl" x={X(peak)} y={yB(points[peak].output) - 6} textAnchor="middle">{axisNum(points[peak].output)}</text>

            {/* crosshair */}
            {hi !== null && (
              <g pointerEvents="none">
                <line className="cc-cross" x1={X(hi)} x2={X(hi)} y1={padT} y2={bBase} />
                <circle className="cc-dot" cx={X(hi)} cy={yA(points[hi].sales)} r={4} />
              </g>
            )}
            <rect
              x={padL} y={padT} width={plotW} height={bBase - padT} fill="transparent" style={{ touchAction: "pan-y" }}
              onPointerMove={(e) => setHi(idxFrom(e.clientX))}
              onPointerDown={(e) => setHi(idxFrom(e.clientX))}
              onPointerLeave={(e) => { if (e.pointerType === "mouse") setHi(null); }}
            />
          </svg>
          {hi !== null && (
            <div className="cc-ctip" style={{ left: tipLeft, top: padT + 4 }} role="status">
              <span className="when">{points[hi].label}</span>
              <div><i className="k line s1" /><b>{fmtInr(points[hi].sales)}</b><span>Sales</span></div>
              <div><i className="k line s2" /><b>{fmtKg(points[hi].output)}</b><span>Packed</span></div>
            </div>
          )}
        </div>
      ) : (
        <div className="cc-tablewrap">
          <table className="cc-table">
            <caption className="sr">Sales and packed output by period</caption>
            <thead><tr><th>Period</th><th className="r">Sales</th><th className="r">Packed output</th></tr></thead>
            <tbody>
              {points.map((p) => (<tr key={p.label}><td>{p.label}</td><td className="r">{fmtInr(p.sales)}</td><td className="r">{fmtKg(p.output)}</td></tr>))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ tanks */
function TankView({ t }: { t: Tank }) {
  const id = React.useId().replace(/:/g, "");
  const [on, setOn] = React.useState(false);
  React.useEffect(() => { const f = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(f); }, []);
  const top = 6 + 92 * (1 - t.fill / 100);
  const wave = "M0 0Q9-5 18 0T36 0T54 0T72 0T90 0T108 0T126 0T144 0V120H0Z";
  return (
    <div className="cc-tank" role="group" aria-label={`${t.name}, ${t.fill}% full, ${t.stage}, ${t.eta}`}>
      <svg viewBox="0 0 72 104" aria-hidden="true">
        <defs><clipPath id={`c${id}`}><rect x="4" y="6" width="64" height="92" rx="14" /></clipPath></defs>
        <g clipPath={`url(#c${id})`}>
          <g className="liquid" style={{ transform: `translateY(${on ? top : 110}px)` }}>
            <path className="w2" d={wave} />
            <path className="w1" d={wave} />
          </g>
        </g>
        {[25, 50, 75].map((p) => (<line key={p} className="mark" x1="52" x2="64" y1={6 + 92 * (1 - p / 100)} y2={6 + 92 * (1 - p / 100)} />))}
        <rect className="shell" x="4" y="6" width="64" height="92" rx="14" />
      </svg>
      <b>{t.name}</b>
      <span className="pct">{t.fill}%</span>
      <small>{t.stage}</small>
      <small className="eta">{t.eta}</small>
    </div>
  );
}

/* --------------------------------------------------------------- attendance */
function Donut({ a, onTip, offTip }: { a: Attendance; onTip: (e: React.PointerEvent, title: string, rows: [string, string][]) => void; offTip: () => void }) {
  const total = a.present + a.late + a.absent + a.leave || 1;
  const segs = [
    { k: "Present", v: a.present, c: "s1" },
    { k: "Late", v: a.late, c: "s2" },
    { k: "On leave", v: a.leave, c: "s3" },
    { k: "Absent", v: a.absent, c: "s4" },
  ];
  let acc = 0;
  const gapU = 1.4;
  return (
    <>
      <div className="cc-donut">
        <svg viewBox="0 0 120 120" role="img" aria-label={`${a.present + a.late} of ${total} staff in today`}>
          <circle className="track" cx="60" cy="60" r="44" />
          {segs.map((s) => {
            const len = (s.v / total) * 100;
            const start = acc;
            acc += len;
            if (s.v === 0) return null;
            return (
              <circle
                key={s.k}
                className={`seg ${s.c}`}
                cx="60" cy="60" r="44" pathLength={100}
                style={{ strokeDasharray: `${Math.max(0.5, len - gapU)} ${100 - Math.max(0.5, len - gapU)}`, strokeDashoffset: -start - gapU / 2 }}
                onPointerMove={(e) => onTip(e, s.k, [["Staff", String(s.v)], ["Share", `${Math.round((s.v / total) * 100)}%`]])}
                onPointerLeave={offTip}
              />
            );
          })}
        </svg>
        <div className="mid"><b><CountUp to={a.present + a.late} fmt={(v) => String(Math.round(v))} /></b><span>of {total} in</span></div>
      </div>
      <ul className="cc-keys">
        {segs.map((s) => (
          <li key={s.k}><i className={`k bar ${s.c}`} /><span>{s.k}</span><b>{s.v}</b></li>
        ))}
      </ul>
    </>
  );
}

/* --------------------------------------------------------------------- main */
export function CommandCenter({
  data,
  range,
  onRangeChange,
  title = 'Command center',
  subtitle,
  refreshing = false,
  updatedAt,
  embedded = false,
  legalEntities,
  legalEntityId = '',
  onLegalEntityChange,
  onReorder,
}: Props) {
  const [tip, setTip] = React.useState<{ x: number; y: number; title: string; rows: [string, string][] } | null>(null);
  const [toast, setToast] = React.useState("");

  /* sliding range thumb */
  const rRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = React.useState({ x: 0, w: 0 });
  React.useLayoutEffect(() => {
    const move = () => { const b = rRefs.current[range]; if (b) setThumb({ x: b.offsetLeft, w: b.offsetWidth }); };
    move();
    window.addEventListener("resize", move);
    document.fonts?.ready.then(move);
    return () => window.removeEventListener("resize", move);
  }, [range]);

  const showTip = (e: React.PointerEvent, title: string, rows: [string, string][]) =>
    setTip({ x: clamp(e.clientX + 14, 8, window.innerWidth - 200), y: e.clientY + 14, title, rows });
  const flash = (m: string) => { setToast(m); window.setTimeout(() => setToast(""), 1800); };

  const [hero, ...small] = data.kpis;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  const maxOutlet =
    (data.outlets.length
      ? Math.max(...data.outlets.map((o) => Math.max(o.sales, o.target)))
      : 1) * 1.08;
  const qcIcon: Record<Batch["qc"], IconName> = { Released: "check", Testing: "clock", Hold: "alert" };
  const sev = (d: number) => (d < 3 ? { c: "crit", label: "Critical", icon: "alert" as IconName } : d < 7 ? { c: "warn", label: "Low", icon: "clock" as IconName } : { c: "good", label: "OK", icon: "check" as IconName });
  const stock = [...data.stock].sort((a, b) => a.daysLeft - b.daysLeft);

  return (
    <div className={`cc-root${embedded ? ' cc-embedded' : ''}`}>
      <div className="cc-page">
        <header className="cc-head">
          <div>
            <h1 className="cc-title">{title}</h1>
            <p className="cc-sub">{subtitle ? `${subtitle} · ` : ''}{today}</p>
          </div>
          <div className="cc-filters">
            <span className="cc-live"><i />Live{updatedAt ? ` · ${updatedAt}` : ''}</span>
            {legalEntities && legalEntities.length > 0 && onLegalEntityChange ? (
              <div className="cc-scope">
                <select
                  value={legalEntityId}
                  onChange={(e) => onLegalEntityChange(e.target.value)}
                  aria-label="Child company"
                >
                  <option value="">All companies (group)</option>
                  {legalEntities.map((le) => (
                    <option key={le.id} value={le.id}>{le.legalName ?? le.name}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="cc-seg" role="tablist" aria-label="Date range">
              <span className="thumb" style={{ width: thumb.w, transform: `translateX(${thumb.x}px)` }} />
              {RANGES.map((r) => (
                <button key={r.id} ref={(el) => { rRefs.current[r.id] = el; }} role="tab" aria-selected={range === r.id} onClick={() => onRangeChange(r.id)}>{r.label}</button>
              ))}
            </div>
          </div>
        </header>

        <div className={`cc-grid${refreshing ? " refreshing" : ""}`} aria-busy={refreshing}>
          {/* hero figure */}
          <section className="cc-card c-hero cc-hero" style={cssVars({ "--i": 0 })}>
            <p className="lbl">{hero.label}</p>
            <div className="big"><CountUp to={hero.value} fmt={fmtKpi(hero)} /></div>
            <div className="meta"><Delta v={hero.delta} upIsGood={hero.upIsGood} /><span>vs {data.comparedTo}</span></div>
            <Spark key={hero.spark.join()} data={hero.spark} big />
            <p className="sub">{hero.sub}</p>
          </section>

          {small.map((k, i) => (
            <section key={k.id} className="cc-card c-kpi cc-kpi" style={cssVars({ "--i": i + 1 })}>
              <p className="lbl">{k.label}</p>
              <div className="val">
                <CountUp to={k.value} fmt={fmtKpi(k)} />
                {k.of !== undefined && <small>/ {k.of}</small>}
              </div>
              {k.unitQty !== undefined && k.unitLabel ? (
                <p className="cc-unit-qty">{fmtCount(Math.round(k.unitQty))} {k.unitLabel}</p>
              ) : null}
              {k.unitDetail ? <p className="cc-unit-detail">{k.unitDetail}</p> : null}
              {k.kind === 'kg' && fmtKgTonnesHint(k.value) ? (
                <p className="cc-tonne-hint">{fmtKgTonnesHint(k.value)}</p>
              ) : null}
              <div className="meta"><Delta v={k.delta} upIsGood={k.upIsGood} /><span>vs {data.comparedTo}</span></div>
              <Spark key={k.spark.join()} data={k.spark} />
              {k.sub ? <p className="sub">{k.sub}</p> : null}
            </section>
          ))}

          {data.plantFlow ? <PlantFlowStrip f={data.plantFlow} /> : null}

          <Card cls="c-chart" title="Sales and packed output" caption="Two panels share one time axis. Hover or use the arrow keys.">
            <Chart points={data.points} animKey={range} />
          </Card>

          <Card cls="c-outlets" title="Outlets against target" caption="Sales for the selected range">
            <ul className="cc-outlets">
              {!data.outlets.length ? (
                <li className="cc-outlets-empty">
                  <p>No retail outlets for this company filter yet.</p>
                </li>
              ) : null}
              {data.outlets.map((o) => {
                const pct = o.target > 0 ? Math.round((o.sales / o.target) * 100) : 0;
                return (
                  <li
                    key={o.name}
                    onPointerMove={(e) => showTip(e, o.name, [["Sales", fmtInr(o.sales)], ["Target", fmtInr(o.target)], ["Orders", String(o.orders)]])}
                    onPointerLeave={() => setTip(null)}
                  >
                    <div className="row"><span className="nm">{o.name}</span><b>{fmtInr(o.sales)}</b></div>
                    <div className="track">
                      <i className="fill" style={cssVars({ "--w": `${(o.sales / maxOutlet) * 100}%` })} />
                      <i className="tick" style={{ left: `${(o.target / maxOutlet) * 100}%` }} />
                    </div>
                    <div className="row sm">
                      <span>{pct >= 100 ? <><Icon name="check" />Target met</> : "Target"} · {fmtInr(o.target)}</span>
                      <span>{pct}% · {o.orders} orders</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card cls="c-tanks" title="Processing tanks" caption="Live fill level and what each tank is doing">
            {data.tanks.length ? (
              <div className="cc-tanks">{data.tanks.map((t) => <TankView key={t.id} t={t} />)}</div>
            ) : (
              <p className="cc-outlets-empty">
                No tanks yet — add them under{' '}
                <a href="/manufacturing/tanks" className="font-semibold text-emerald-800 underline">
                  Processing tanks
                </a>
                .
              </p>
            )}
          </Card>

          <Card cls="c-batches" title="Finished goods batches" caption="Latest packed lots and quality release">
            <ul className="cc-batches">
              {data.batches.map((b) => (
                <li key={b.code}>
                  <div><b>{b.product}</b><small>{b.code} · {b.qty}</small></div>
                  <span className={`cc-pill ${b.qc.toLowerCase()}`}><Icon name={qcIcon[b.qc]} />{b.qc}</span>
                  <time>{b.at}</time>
                </li>
              ))}
            </ul>
          </Card>

          <Card cls="c-att" title="Staff today" caption="Attendance by status">
            <Donut a={data.attendance} onTip={showTip} offTip={() => setTip(null)} />
          </Card>

          <Card cls="c-stock" title="Stock running low" caption="Sorted by days of cover left">
            <ul className="cc-stock">
              {stock.map((s) => {
                const v = sev(s.daysLeft);
                return (
                  <li key={s.name}>
                    <div className="top"><span className="nm">{s.name}</span><span className={`st ${v.c}`}><Icon name={v.icon} />{s.daysLeft} {s.daysLeft === 1 ? "day" : "days"} left · {v.label}</span></div>
                    <div className={`meter ${v.c}`}><i style={cssVars({ "--w": `${s.level}%` })} /></div>
                    <button className="cc-ghost" onClick={() => { onReorder?.(s); flash(`Reorder started · ${s.name}`); }}>Reorder</button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card cls="c-feed" title="Activity" caption="What just happened across the business">
            <ul className="cc-feed">
              {data.feed.map((f) => (
                <li key={f.id}>
                  <span className="ic"><Icon name={f.kind} /></span>
                  <p>{f.text}</p>
                  <time>{f.time}</time>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <div className={`cc-tip${tip ? " on" : ""}`} style={tip ? { left: tip.x, top: tip.y } : undefined} role="tooltip">
        {tip && (<><span className="t">{tip.title}</span>{tip.rows.map(([k, v]) => (<div key={k}><b>{v}</b><span>{k}</span></div>))}</>)}
      </div>
      <div className={`cc-toast${toast ? " on" : ""}`} role="status">{toast}</div>
    </div>
  );
}
