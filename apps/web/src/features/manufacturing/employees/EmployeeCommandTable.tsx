"use client";

/**
 * Employee command table for a Next.js (App Router) admin panel.
 * Plain React + the CSS file next to it. No other packages.
 *
 *   components/EmployeeCommandTable.tsx   (this file)
 *   components/employee-command.css
 *
 * Features: sliding group switcher, search ("/" to focus), outlet/category/company filters,
 * status chips with live counts, sortable columns, hide/show columns, pinned first and last
 * columns, reorder animation on sort/filter/page, expandable detail rows (pay, attendance, leave),
 * inline Active/Inactive switch, bulk select with floating action bar, pagination, loading skeleton.
 *
 * Responsive: at 760px and below the table turns into a stack of cards (one card per employee,
 * same expand, switch, select and actions). A sort dropdown and "Select all on this page" appear
 * in the controls because the column headers are hidden in card view.
 *
 * Fonts (optional, add in app/layout.tsx): Bricolage Grotesque, Geist, Geist Mono.
 *
 * <EmployeeCommandTable
 *   employees={employees}
 *   loading={isLoading}
 *   onAction={(action, emp) => ...}          // "Face ID" | "Re-enroll face" | "Preview" | "PDF" | "QR" | "Edit"
 *   onStatusChange={(emp, active) => ...}    // update your API, then pass new data back in
 *   onBulk={(action, list) => ...}           // "Face ID reminder" | "ID cards"
 * />
 */

import "./employee-command.css";
import * as React from "react";

/* ------------------------------------------------------------------ types */
export type Att = "p" | "l" | "a" | "v"; // present, late, absent, leave

export type Employee = {
  /** Gumasta HRM employee UUID (for API actions). */
  recordId?: string;
  code: string;
  name: string;
  mobile: string;
  designation: string;
  /** Highlights child company / depot login desks in the role column. */
  designationKind?:
    | 'child_company_admin'
    | 'child_depot_admin'
    | 'branch_manager'
    | 'counter_sales'
    | 'head_office'
    | 'field'
    | 'plant'
    | 'warehouse'
    | 'other';
  appRole: string;
  type: string;
  group: "branch" | "hq";
  outlet: string;
  /** City / state or work location — shown under outlet name. */
  outletLocation?: string;
  company: string;
  category: string;
  status: "Active" | "Inactive";
  ctcPerMonth: number;
  faceEnrolled: boolean;
  /** last 14 days, oldest first */
  attendance?: Att[];
  incentivePct?: number;
  otHours?: number;
  /** days remaining */
  leave?: { casual: number; sick: number };
};

export type RowAction = "Face ID" | "Re-enroll face" | "Preview" | "PDF" | "QR" | "Edit" | "Reset MPIN";
export type BulkAction = "Face ID reminder" | "ID cards";

type Props = {
  employees: Employee[];
  loading?: boolean;
  pageSize?: number;
  /** Full-page mint background + outer padding (standalone demo). Off when embedded in HRM desk. */
  standalone?: boolean;
  /** Hide duplicate hero title when parent page already has HR header. */
  embedded?: boolean;
  /** Show reset MPIN action (HR manage permission). */
  canResetMpin?: boolean;
  onAction?: (action: RowAction, emp: Employee) => void;
  onStatusChange?: (emp: Employee, active: boolean) => void;
  onBulk?: (action: BulkAction, list: Employee[]) => void;
};

type Group = "all" | "branch" | "hq";
type Chip = "all" | "active" | "inactive" | "noface";
type SortKey = "name" | "designation" | "outlet" | "attendance" | "pay";
type ColId = "employee" | "role" | "outlet" | "attendance" | "perks" | "face" | "status" | "pay" | "actions";

type Col = { id: ColId; label: string; w: number; fr?: number; sort?: SortKey; pin?: "l" | "r"; hideable?: boolean };

const SELECT_W = 46;
const COLS: Col[] = [
  { id: "employee", label: "Employee", w: 300, sort: "name", pin: "l" },
  { id: "role", label: "Designation", w: 200, sort: "designation", hideable: true },
  { id: "outlet", label: "Outlet / Branch", w: 200, sort: "outlet", hideable: true },
  { id: "attendance", label: "Last 14 days", w: 176, sort: "attendance", hideable: true },
  { id: "perks", label: "INC · OT · Leave", w: 122, hideable: true },
  { id: "face", label: "Face ID", w: 176, hideable: true },
  { id: "status", label: "Status", w: 116, hideable: true },
  { id: "pay", label: "Pay", w: 112, sort: "pay", hideable: true },
  { id: "actions", label: "Actions", w: 196, pin: "r" },
];

const GROUPS: { id: Group; label: string }[] = [
  { id: "all", label: "All staff" },
  { id: "branch", label: "Branch outlet" },
  { id: "hq", label: "Company / HQ" },
];

const SORT_OPTS: { v: string; label: string }[] = [
  { v: "name:1", label: "Name A–Z" },
  { v: "name:-1", label: "Name Z–A" },
  { v: "attendance:-1", label: "Attendance high to low" },
  { v: "attendance:1", label: "Attendance low to high" },
  { v: "pay:-1", label: "Pay high to low" },
  { v: "pay:1", label: "Pay low to high" },
  { v: "designation:1", label: "Designation" },
  { v: "outlet:1", label: "Outlet" },
];

const TIPS = {
  INC: ["Incentive", "Sales incentive slab applies to this designation."],
  OT: ["Overtime", "Overtime paid at 1.5x after 8 working hours."],
  LEAVE: ["Leave", "12 casual and 6 sick days a year, accrued monthly."],
} as const;

const ATT_LABEL: Record<Att, string> = { p: "Present", l: "Late", a: "Absent", v: "On leave" };

/* ---------------------------------------------------------------- helpers */
const cssVars = (o: Record<string, string | number>) => o as React.CSSProperties;
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
const hueOf = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};
const attPct = (e: Employee) => {
  const a = e.attendance ?? [];
  return a.length ? Math.round((a.filter((x) => x === "p" || x === "l").length / a.length) * 100) : 0;
};
const sortVal = (e: Employee, k: SortKey): string | number =>
  k === "name" ? e.name.toLowerCase()
  : k === "designation" ? e.designation
  : k === "outlet" ? e.outlet
  : k === "attendance" ? attPct(e)
  : e.ctcPerMonth;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rowId = (e: Employee) => e.recordId ?? e.code;

async function copyText(text: string) {
  const value = text.trim();
  if (!value || value === "—") return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

/* ------------------------------------------------------------------ icons */
const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5",
  users: "M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5A6.5 6.5 0 0 1 21.5 20",
  store: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  dl: "M12 3v12m0 0-4-4m4 4 4-4M4 19h16",
  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v3M14 20h3M20 20v1",
  edit: "M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4",
  key: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
  chev: "m9 6 6 6-6 6",
  up: "m6 15 6-6 6 6",
  x: "M6 6l12 12M18 6 6 18",
  cols: "M4 5h16v14H4zM9 5v14M15 5v14",
  bell: "M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0",
  card: "M3 5h18v14H3zM14 10h4M14 14h3M8 11a2 2 0 1 0 0 .01M5.5 16.5c.6-1.5 1.8-2 2.5-2s1.9.5 2.5 2",
  rows: "M4 6h16M4 12h16M4 18h16",
} as const;
type IconName = keyof typeof PATHS;
const Icon = ({ name, cls = "ec-i" }: { name: IconName; cls?: string }) => (
  <svg className={cls} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

/* -------------------------------------------------------------- small bits */
function CountUp({ to, money = false }: { to: number; money?: boolean }) {
  const [v, setV] = React.useState(reduced() ? to : 0);
  React.useEffect(() => {
    if (reduced()) return setV(to);
    let raf = 0;
    let t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / 1100);
      setV(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{money ? inr(v) : Math.round(v)}</>;
}

function dayTitle(i: number, total: number, v: Att) {
  const d = new Date();
  d.setDate(d.getDate() - (total - 1 - i));
  return `${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}: ${ATT_LABEL[v]}`;
}

function Strip({ a, big = false }: { a: Att[]; big?: boolean }) {
  return (
    <div className={`ec-strip${big ? " big" : ""}`} role="img" aria-label={`Attendance last ${a.length} days`}>
      {a.map((v, i) => (
        <i key={i} className={`s-${v}`} style={cssVars({ "--d": i })} title={dayTitle(i, a.length, v)} />
      ))}
    </div>
  );
}

function FaceRing({ ok }: { ok: boolean }) {
  return (
    <svg className={`ec-ring${ok ? " ok" : ""}`} viewBox="0 0 32 32" aria-hidden="true">
      <circle className="bg" cx="16" cy="16" r="13" />
      <circle className="fg" cx="16" cy="16" r="13" pathLength={100} />
      {ok ? <path className="mk" d="m10.5 16.5 3.5 3.5 7-7.5" /> : <path className="mk" d="M16 10.5v6M16 21v.4" />}
    </svg>
  );
}

function Detail({ e }: { e: Employee }) {
  const base = e.ctcPerMonth;
  const inc = base * ((e.incentivePct ?? 0) / 100);
  const ot = (e.otHours ?? 0) * (base / 26 / 8) * 1.5;
  const total = base + inc + ot;
  const a = e.attendance ?? [];
  const count = (k: Att) => a.filter((x) => x === k).length;
  const w = (n: number) => `${Math.max(2, Math.round((n / total) * 100))}%`;
  const lv = e.leave ?? { casual: 0, sick: 0 };
  return (
    <div className="ec-detail">
      <div className="ec-dclip">
        <div className="ec-dpin">
          <section>
            <h4 className="ec-dh">This month's pay</h4>
            <div className="ec-line"><span>Base</span><div className="ec-meter"><i style={cssVars({ "--w": w(base) })} /></div><b>{inr(base)}</b></div>
            <div className="ec-line"><span>Incentive</span><div className="ec-meter"><i className="i" style={cssVars({ "--w": w(inc) })} /></div><b>{inr(inc)}</b></div>
            <div className="ec-line"><span>Overtime</span><div className="ec-meter"><i className="m" style={cssVars({ "--w": w(ot) })} /></div><b>{inr(ot)}</b></div>
            <div className="ec-total"><span>Estimated total</span><b>{inr(total)}</b></div>
          </section>
          <section>
            <h4 className="ec-dh">Attendance, last {a.length} days</h4>
            <Strip a={a} big />
            <div className="ec-legend">
              <span style={cssVars({ "--c": "var(--ec-brand)" })}>{count("p")} present</span>
              <span style={cssVars({ "--c": "var(--ec-mark)" })}>{count("l")} late</span>
              <span style={cssVars({ "--c": "var(--ec-bad)" })}>{count("a")} absent</span>
              <span style={cssVars({ "--c": "var(--ec-info)" })}>{count("v")} leave</span>
            </div>
          </section>
          <section>
            <h4 className="ec-dh">Leave balance</h4>
            <div className="ec-line"><span>Casual</span><div className="ec-meter"><i style={cssVars({ "--w": `${(lv.casual / 12) * 100}%` })} /></div><b>{lv.casual} / 12</b></div>
            <div className="ec-line"><span>Sick</span><div className="ec-meter"><i className="i" style={cssVars({ "--w": `${(lv.sick / 6) * 100}%` })} /></div><b>{lv.sick} / 6</b></div>
            <div className="ec-line"><span>Overtime</span><div className="ec-meter"><i className="m" style={cssVars({ "--w": `${Math.min(100, ((e.otHours ?? 0) / 40) * 100)}%` })} /></div><b>{e.otHours ?? 0} h</b></div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- row */
type RowProps = {
  e: Employee;
  cols: Col[];
  gridTemplate: string;
  open: boolean;
  selected: boolean;
  onOpen: () => void;
  onSelect: () => void;
  onAction: (a: RowAction, e: Employee) => void;
  onStatus: (e: Employee, on: boolean) => void;
  onTip: (k: keyof typeof TIPS, el: HTMLElement, who: string) => void;
  offTip: () => void;
  onNotify: (msg: string) => void;
  canResetMpin: boolean;
};

function Row({ e, cols, gridTemplate, open, selected, onOpen, onSelect, onAction, onStatus, onTip, offTip, onNotify, canResetMpin }: RowProps) {
  const active = e.status === "Active";
  const cell = (c: Col): React.ReactNode => {
    switch (c.id) {
      case "employee":
        return (
          <div className="ec-emp">
            <div className="ec-av" style={cssVars({ "--h": hueOf(e.name) })}>{initials(e.name)}</div>
            <div>
              <b>{e.name}</b>
              <small className="ec-code-line" title={e.code}>
                {e.code}
              </small>
              {e.mobile !== "—" ? (
                <small className="ec-mob-row">
                  <span className="ec-mob">{e.mobile}</span>
                  <button
                    type="button"
                    className="ec-copy"
                    aria-label={`Copy mobile ${e.mobile}`}
                    title="Copy mobile"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      void copyText(e.mobile).then((ok) => {
                        if (ok) onNotify(`Mobile copied · ${e.mobile}`);
                        else onNotify("Could not copy mobile");
                      });
                    }}
                  >
                    Copy
                  </button>
                </small>
              ) : (
                <small className="ec-mob-row">
                  <span className="ec-mob-muted">No mobile</span>
                </small>
              )}
            </div>
            <button className="ec-chev" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} details for ${e.name}`} onClick={onOpen}><Icon name="chev" /></button>
          </div>
        );
      case "role":
        return (
          <div className="ec-role-stack">
            <span
              className={[
                'ec-t1 ec-role-line',
                e.designationKind === 'child_company_admin' ? 'ec-role-child-admin' : '',
                e.designationKind === 'child_depot_admin' ? 'ec-role-child-depot' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {e.designation}
            </span>
            {e.designationKind === 'child_company_admin' ? (
              <span className="ec-role ec-role-child-admin-pill">Web trade desk · child GST</span>
            ) : null}
            {e.designationKind === 'child_depot_admin' ? (
              <span className="ec-role ec-role-child-depot-pill">Depot mobile desk</span>
            ) : null}
          </div>
        );
      case "outlet":
        return (
          <>
            <div className="ec-where"><Icon name={e.group === "hq" ? "pin" : "store"} /><span className="ec-t1">{e.outlet}</span></div>
            <span className="ec-t2 ec-sm">{e.outletLocation || e.type}</span>
          </>
        );
      case "attendance":
        return e.attendance ? (<div className="ec-att"><Strip a={e.attendance} /><span>{attPct(e)}%</span></div>) : null;
      case "perks":
        return (
          <div className="ec-perks">
            {(["INC", "OT", "LEAVE"] as const).map((k) => (
              <span key={k} className={`ec-perk ${k.toLowerCase()}`} onPointerEnter={(ev) => onTip(k, ev.currentTarget, e.designation)} onPointerLeave={offTip}>{k}</span>
            ))}
          </div>
        );
      case "face":
        return (
          <div className="ec-face">
            <FaceRing ok={e.faceEnrolled} />
            <div>
              <b>{e.faceEnrolled ? "Approved" : "Not enrolled"}</b>
              <button className={e.faceEnrolled ? "" : "warn"} onClick={() => onAction(e.faceEnrolled ? "Re-enroll face" : "Face ID", e)}>
                {e.faceEnrolled ? "Re-enroll" : "Request Face ID"}
              </button>
            </div>
          </div>
        );
      case "status":
        return (
          <div className="ec-stat">
            <button type="button" role="switch" aria-checked={active} aria-label={`${e.name} is ${active ? "active" : "inactive"}`} className={`ec-sw${active ? " on" : ""}`} onClick={() => onStatus(e, !active)} />
            <span>{e.status}</span>
          </div>
        );
      case "pay":
        return (<div className="ec-pay"><b>{inr(e.ctcPerMonth)}</b><small>CTC / mo</small></div>);
      case "actions":
        return (
          <div className="ec-acts">
            <button className="ec-ib" title="Preview ID card" aria-label="Preview" onClick={() => onAction("Preview", e)}><Icon name="eye" /></button>
            <button className="ec-ib" title="Download PDF" aria-label="PDF" onClick={() => onAction("PDF", e)}><Icon name="dl" /></button>
            <button className="ec-ib" title="QR code" aria-label="QR" onClick={() => onAction("QR", e)}><Icon name="qr" /></button>
            <button className="ec-ib" title="Edit employee" aria-label="Edit" onClick={() => onAction("Edit", e)}><Icon name="edit" /></button>
            {canResetMpin ? (
              <button className="ec-ib" title="Reset login MPIN (last 4 of mobile)" aria-label="Reset MPIN" onClick={() => onAction("Reset MPIN", e)}><Icon name="key" /></button>
            ) : null}
          </div>
        );
    }
  };
  let left = SELECT_W;
  return (
    <div className={`ec-wrap${open ? " open" : ""}${selected ? " sel" : ""}`} data-key={rowId(e)} role="rowgroup">
      <div
        className="ec-row"
        role="row"
        style={{ gridTemplateColumns: gridTemplate }}
        onClick={(ev) => {
          if (!(ev.target as HTMLElement).closest("button,input,label,a")) onOpen();
        }}
      >
        <div className="ec-c chk ec-pl" style={{ left: 0 }}>
          <input type="checkbox" className="ec-check" aria-label={`Select ${e.name}`} checked={selected} onChange={onSelect} />
        </div>
        {cols.map((c) => {
          const style: React.CSSProperties | undefined = c.pin === "l" ? { left } : undefined;
          if (c.pin === "l") left += c.w;
          return (
            <div
              key={c.id}
              role="cell"
              data-label={c.id === "employee" || c.id === "actions" ? undefined : c.label}
              className={`ec-c ec-col-${c.id}${c.pin === "l" ? " ec-pl edge" : ""}${c.pin === "r" ? " ec-pr" : ""}`}
              style={style}
            >
              {cell(c)}
            </div>
          );
        })}
      </div>
      <Detail e={e} />
    </div>
  );
}

/* ------------------------------------------------------------------- main */
export function EmployeeCommandTable({
  employees,
  loading = false,
  pageSize = 10,
  standalone = false,
  embedded = false,
  canResetMpin = false,
  onAction,
  onStatusChange,
  onBulk,
}: Props) {
  const [group, setGroup] = React.useState<Group>("all");
  const [q, setQ] = React.useState("");
  const [outlet, setOutlet] = React.useState("All outlets");
  const [category, setCategory] = React.useState("All categories");
  const [company, setCompany] = React.useState("All companies");
  const [chip, setChip] = React.useState<Chip>("all");
  const [sort, setSort] = React.useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const [page, setPage] = React.useState(1);
  const [size, setSize] = React.useState(pageSize);
  const [open, setOpen] = React.useState<string | null>(null);
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [hidden, setHidden] = React.useState<Set<ColId>>(new Set());
  const [colMenu, setColMenu] = React.useState(false);
  const [compact, setCompact] = React.useState(false);
  const [tip, setTip] = React.useState<{ title: string; text: string; x: number; y: number } | null>(null);
  const [toast, setToast] = React.useState("");

  const searchRef = React.useRef<HTMLInputElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  /* filtering, sorting, paging */
  const uniq = (k: "outlet" | "category" | "company") => [...new Set(employees.map((e) => e[k]))];
  const base = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    return employees.filter((e) => {
      if (group !== "all" && e.group !== group) return false;
      if (outlet !== "All outlets" && e.outlet !== outlet) return false;
      if (category !== "All categories" && e.category !== category) return false;
      if (company !== "All companies" && e.company !== company) return false;
      if (needle && !`${e.name} ${e.code} ${e.mobile} ${e.designation} ${e.outlet}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [employees, group, q, outlet, category, company]);

  const counts = {
    all: base.length,
    active: base.filter((e) => e.status === "Active").length,
    inactive: base.filter((e) => e.status === "Inactive").length,
    noface: base.filter((e) => !e.faceEnrolled && e.status === "Active").length,
  };
  const sorted = React.useMemo(() => {
    const list = base.filter((e) =>
      chip === "all" ? true : chip === "active" ? e.status === "Active" : chip === "inactive" ? e.status === "Inactive" : !e.faceEnrolled && e.status === "Active"
    );
    return list.sort((a, b) => {
      const x = sortVal(a, sort.key);
      const y = sortVal(b, sort.key);
      return (typeof x === "number" ? x - (y as number) : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [base, chip, sort]);

  const safeSize = Math.max(1, size);
  const pages = Math.max(1, Math.ceil(sorted.length / safeSize));
  const cur = Math.min(page, pages);
  const view = sorted.slice((cur - 1) * safeSize, cur * safeSize);
  React.useEffect(() => { setPage(1); setOpen(null); }, [group, q, outlet, category, company, chip, size]);
  React.useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  /* columns */
  const cols = COLS.filter((c) => !hidden.has(c.id));
  const template = [
    `${SELECT_W}px`,
    ...cols.map((c) => `minmax(${c.w}px, ${c.fr ? `${c.fr}fr` : `${c.w}px`})`),
  ].join(" ");

  /* scroll shadows + width for detail panels */
  const [edges, setEdges] = React.useState({ l: false, r: false, w: 0 });
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const upd = () => setEdges((p) => {
      const n = { l: el.scrollLeft > 2, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 2, w: el.clientWidth };
      return p.l === n.l && p.r === n.r && p.w === n.w ? p : n;
    });
    upd();
    el.addEventListener("scroll", upd, { passive: true });
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", upd); ro.disconnect(); };
  }, [template]);

  /* sliding group thumb */
  const gRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = React.useState({ x: 0, w: 0 });
  React.useLayoutEffect(() => {
    const move = () => { const b = gRefs.current[group]; if (b) setThumb({ x: b.offsetLeft, w: b.offsetWidth }); };
    move();
    window.addEventListener("resize", move);
    document.fonts?.ready.then(move);
    return () => window.removeEventListener("resize", move);
  }, [group]);

  const viewRowKey = view.map((e) => rowId(e)).join("|");

  /* Client nav can leave horizontal scroll or stale inline transforms on rows — fix before paint. */
  React.useLayoutEffect(() => {
    if (loading) return;
    const sc = scrollRef.current;
    if (sc) sc.scrollLeft = 0;
    const body = bodyRef.current;
    if (!body) return;
    body.querySelectorAll<HTMLElement>("[data-key]").forEach((el) => {
      el.style.removeProperty("opacity");
      el.style.removeProperty("transform");
      el.style.removeProperty("visibility");
    });
  }, [loading, employees.length, view.length, cur, viewRowKey]);

  React.useEffect(() => {
    if (loading || view.length === 0) return;
    const sc = scrollRef.current;
    if (!sc) return;
    const reset = () => {
      sc.scrollLeft = 0;
    };
    reset();
    const id = requestAnimationFrame(reset);
    return () => cancelAnimationFrame(id);
  }, [loading, viewRowKey]);

  /* keyboard + outside click */
  React.useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA");
      if (ev.key === "/" && !typing) { ev.preventDefault(); searchRef.current?.focus(); }
      if (ev.key === "Escape") { setSel(new Set()); setOpen(null); setColMenu(false); }
    };
    const click = (ev: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(ev.target as Node)) setColMenu(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("click", click);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("click", click); };
  }, []);

  /* actions */
  const flash = (m: string) => { setToast(m); window.setTimeout(() => setToast(""), 1800); };
  const act = (a: RowAction, e: Employee) => {
    onAction?.(a, e);
    if (a !== "Reset MPIN") flash(`${a} · ${e.name}`);
  };
  const status = (e: Employee, on: boolean) => { onStatusChange?.(e, on); flash(`${e.name} marked ${on ? "active" : "inactive"}`); };
  const bulk = (a: BulkAction) => {
    const list = employees.filter((e) => sel.has(rowId(e)));
    onBulk?.(a, list);
    flash(`${a} · ${list.length} staff`);
    setSel(new Set());
  };
  const showTip = (k: keyof typeof TIPS, el: HTMLElement, who: string) => {
    const r = el.getBoundingClientRect();
    setTip({ title: `${TIPS[k][0]} · ${who}`, text: TIPS[k][1], x: Math.max(8, Math.min(window.innerWidth - 262, r.left)), y: r.bottom + 8 });
  };
  const toggleSel = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pageSel = view.filter((e) => sel.has(rowId(e))).length;
  const toggleAll = () => setSel((p) => {
    const n = new Set(p);
    if (pageSel === view.length) view.forEach((e) => n.delete(rowId(e))); else view.forEach((e) => n.add(rowId(e)));
    return n;
  });
  const sortBy = (k: SortKey) => { setOpen(null); setSort((s) => ({ key: k, dir: s.key === k ? ((-s.dir) as 1 | -1) : 1 })); };
  const groupCount = (g: Group) => employees.filter((e) => g === "all" || e.group === g).length;

  const kpi = {
    staff: employees.length,
    present: employees.filter((e) => { const l = e.attendance?.[e.attendance.length - 1]; return l === "p" || l === "l"; }).length,
    pending: employees.filter((e) => !e.faceEnrolled && e.status === "Active").length,
    payroll: employees.filter((e) => e.status === "Active").reduce((s, e) => s + e.ctcPerMonth, 0),
  };
  const from = sorted.length ? (cur - 1) * safeSize + 1 : 0;
  const pageNums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - cur) <= 1);

  return (
    <div className={`ec-root${standalone ? " ec-standalone" : ""}${embedded ? " ec-embedded" : ""}${compact ? " ec-compact" : ""}`}>
      <div className="ec-page">
        <header className={`ec-head${embedded ? " ec-head-embedded" : ""}`}>
          {!embedded ? (
            <div>
              <h1 className="ec-title">Employees</h1>
              <p className="ec-sub">Designation drives role, incentive, OT and leave. Click a row for the full picture.</p>
            </div>
          ) : (
            <p className="ec-sub ec-sub-embedded m-0">Tap a row for pay, attendance and leave. Use filters to narrow the list.</p>
          )}
          <div className="ec-kpis">
            <div className="ec-kpi"><b><CountUp to={kpi.staff} /></b><small>Staff</small></div>
            <div className="ec-kpi"><b><CountUp to={kpi.present} /></b><small>In today</small></div>
            <div className="ec-kpi"><b><CountUp to={kpi.pending} /></b><small>Need Face ID</small></div>
            <div className="ec-kpi"><b><CountUp to={kpi.payroll} money /></b><small>Payroll / mo</small></div>
          </div>
        </header>

        <div className="ec-toolbar-merged">
        <div className="ec-controls">
          <div className="ec-seg" role="tablist" aria-label="Staff groups">
            <span className="ec-thumb" style={{ width: thumb.w, transform: `translateX(${thumb.x}px)` }} />
            {GROUPS.map((g) => (
              <button key={g.id} ref={(el) => { gRefs.current[g.id] = el; }} role="tab" aria-selected={group === g.id} onClick={() => setGroup(g.id)}>
                {g.label} <em>{groupCount(g.id)}</em>
              </button>
            ))}
          </div>
          <div className="ec-search">
            <Icon name="search" />
            <input ref={searchRef} value={q} onChange={(ev) => setQ(ev.target.value)} type="search" placeholder="Search name, code, mobile, designation" aria-label="Search staff" />
            <span className="ec-kbd" aria-hidden="true">/</span>
          </div>
          <div className="ec-sel"><select value={outlet} onChange={(ev) => setOutlet(ev.target.value)} aria-label="Outlet">{["All outlets", ...uniq("outlet")].map((o) => <option key={o}>{o}</option>)}</select></div>
          <div className="ec-sel"><select value={category} onChange={(ev) => setCategory(ev.target.value)} aria-label="Category">{["All categories", ...uniq("category")].map((o) => <option key={o}>{o}</option>)}</select></div>
          <div className="ec-sel"><select value={company} onChange={(ev) => setCompany(ev.target.value)} aria-label="Company">{["All companies", ...uniq("company")].map((o) => <option key={o}>{o}</option>)}</select></div>
          {/* mobile only: headers are hidden in card view, so sorting and page-select live here */}
          <div className="ec-sel ec-mobile-only">
            <select
              value={`${sort.key}:${sort.dir}`}
              aria-label="Sort by"
              onChange={(ev) => {
                const [key, dir] = ev.target.value.split(":");
                setOpen(null);
                setSort({ key: key as SortKey, dir: Number(dir) as 1 | -1 });
              }}
            >
              {SORT_OPTS.map((o) => <option key={o.v} value={o.v}>Sort: {o.label}</option>)}
            </select>
          </div>
          <button className="ec-btn ec-mobile-only" onClick={toggleAll}>
            {view.length > 0 && pageSel === view.length ? "Clear page selection" : "Select all on this page"}
          </button>
          <button className="ec-btn ec-hide-m" onClick={() => setCompact((c) => !c)} aria-pressed={compact}><Icon name="rows" />{compact ? "Comfortable" : "Compact"}</button>
          <div className="ec-menuwrap ec-hide-m" ref={menuRef}>
            <button className="ec-btn" aria-expanded={colMenu} onClick={() => setColMenu((o) => !o)}><Icon name="cols" />Columns</button>
            {colMenu && (
              <div className="ec-menu">
                {COLS.filter((c) => c.hideable).map((c) => (
                  <label key={c.id}>
                    <input type="checkbox" className="ec-check" checked={!hidden.has(c.id)} onChange={() => setHidden((p) => { const n = new Set(p); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                    {c.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="ec-chips" role="group" aria-label="Quick filters">
          {([["all", "Everyone"], ["active", "Active"], ["inactive", "Inactive"], ["noface", "Needs Face ID"]] as [Chip, string][]).map(([id, label]) => (
            <button key={id} className="ec-chip" aria-pressed={chip === id} onClick={() => setChip(id)}>{label}<em>{counts[id]}</em></button>
          ))}
        </div>
        </div>

        <section className="ec-card">
          <div className={`ec-scroll${edges.l ? " sl" : ""}${edges.r ? " sr" : ""}`} ref={scrollRef} style={cssVars({ "--ec-sw": `${edges.w}px` })}>
            <div
              className="ec-inner"
              role="table"
              aria-label="Staff"
              style={cssVars({ "--ec-cols": template })}
            >
              <div className="ec-hrow" role="row" style={{ gridTemplateColumns: template }}>
                <div className="ec-c chk ec-pl" style={{ left: 0 }}>
                  <input
                    type="checkbox"
                    className="ec-check"
                    aria-label="Select this page"
                    checked={view.length > 0 && pageSel === view.length}
                    ref={(el) => { if (el) el.indeterminate = pageSel > 0 && pageSel < view.length; }}
                    onChange={toggleAll}
                  />
                </div>
                {(() => {
                  let left = SELECT_W;
                  return cols.map((c) => {
                    const style = c.pin === "l" ? { left } : undefined;
                    if (c.pin === "l") left += c.w;
                    const on = c.sort && sort.key === c.sort;
                    return (
                      <div key={c.id} role="columnheader" className={`ec-h${c.pin === "l" ? " ec-pl edge" : ""}${c.pin === "r" ? " ec-pr r" : ""}`} style={style}>
                        {c.sort ? (
                          <button className={`${on ? "on" : ""}${on && sort.dir === -1 ? " desc" : ""}`} onClick={() => sortBy(c.sort as SortKey)}>
                            {c.label}<Icon name="up" cls="ec-i arr" />
                          </button>
                        ) : c.label}
                      </div>
                    );
                  });
                })()}
              </div>

              <div className="ec-body" ref={bodyRef}>
                {loading ? (
                  <div className="ec-skel">
                    {Array.from({ length: 6 }, (_, i) => (
                      <div className="ec-wrap" key={i}>
                        <div className="ec-row" style={{ gridTemplateColumns: template }}>
                          <div className="ec-c chk"><div className="ec-bone" style={{ width: 18, height: 18 }} /></div>
                          {cols.map((c) => (
                            <div className={`ec-c ec-col-${c.id}`} key={c.id}>
                              {c.id === "employee" ? (
                                <div className="ec-emp"><div className="ec-bone round" /><div style={{ flex: 1 }}><div className="ec-bone" style={{ width: "70%", marginBottom: 7 }} /><div className="ec-bone" style={{ width: "45%", height: 9 }} /></div></div>
                              ) : (
                                <div className="ec-bone" style={{ width: `${55 + ((i * 17 + c.w) % 40)}%` }} />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : view.length === 0 ? (
                  <div className="ec-empty"><b>No staff match these filters</b><span>Clear the search or pick another group.</span></div>
                ) : (
                  view.map((e) => (
                    <Row
                      key={rowId(e)}
                      e={e}
                      cols={cols}
                      gridTemplate={template}
                      open={open === rowId(e)}
                      selected={sel.has(rowId(e))}
                      onOpen={() => setOpen((o) => (o === rowId(e) ? null : rowId(e)))}
                      onSelect={() => toggleSel(rowId(e))}
                      onAction={act}
                      onStatus={status}
                      onTip={showTip}
                      offTip={() => setTip(null)}
                      onNotify={flash}
                      canResetMpin={canResetMpin}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          <footer className="ec-foot">
            <span>
              {loading
                ? 'Loading employees…'
                : `${from}–${Math.min(cur * safeSize, sorted.length)} of ${sorted.length} employees`}
            </span>
            <div className="ec-pager">
              <label>Rows <select value={size} onChange={(ev) => setSize(Number(ev.target.value))}>{[5, 10, 25, 50].map((n) => <option key={n}>{n}</option>)}</select></label>
              <button className="ec-pg" disabled={cur === 1} onClick={() => { setOpen(null); setPage(cur - 1); }} aria-label="Previous page">‹</button>
              {pageNums.map((n, i) => (
                <React.Fragment key={n}>
                  {i > 0 && n - pageNums[i - 1] > 1 && <span>…</span>}
                  <button className="ec-pg" aria-current={n === cur ? "page" : undefined} onClick={() => { setOpen(null); setPage(n); }}>{n}</button>
                </React.Fragment>
              ))}
              <button className="ec-pg" disabled={cur === pages} onClick={() => { setOpen(null); setPage(cur + 1); }} aria-label="Next page">›</button>
            </div>
          </footer>
        </section>
      </div>

      <div className={`ec-bulk${sel.size ? " on" : ""}`} role="toolbar" aria-label="Bulk actions">
        <b>{sel.size} selected</b>
        <button onClick={() => bulk("Face ID reminder")}><Icon name="bell" />Face ID reminder</button>
        <button onClick={() => bulk("ID cards")}><Icon name="card" />ID cards</button>
        <button className="x" aria-label="Clear selection" onClick={() => setSel(new Set())}><Icon name="x" /></button>
      </div>
      <div className={`ec-tip${tip ? " on" : ""}`} style={tip ? { left: tip.x, top: tip.y } : undefined} role="tooltip">
        {tip && (<><b>{tip.title}</b><span>{tip.text}</span></>)}
      </div>
      <div className={`ec-toast${toast ? " on" : ""}`} role="status">{toast}</div>
    </div>
  );
}
