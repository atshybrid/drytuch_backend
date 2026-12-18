'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { manufacturingApi } from '@/lib/api/manufacturing';
import '../dashboard/command-center.css';
import './factory-pulse.css';
import {
  filterBranches,
  istToday,
  sumPaymentBreakdowns,
  type RetailBillLike,
} from './factory-pulse-aggregate';

const LIVE_MS = 45_000;

const fmtInr = (n: number) =>
  n >= 1e7
    ? `₹${(n / 1e7).toFixed(2)} Cr`
    : n >= 1e5
      ? `₹${(n / 1e5).toFixed(2)}L`
      : n >= 1e3
        ? `₹${(n / 1e3).toFixed(1)}K`
        : `₹${Math.round(n).toLocaleString('en-IN')}`;

type BranchMeta = {
  id: string;
  code?: string;
  name?: string;
  legalEntityId?: string | null;
  branchType?: string | null;
};

type EmployeeRow = {
  id: string;
  isActive?: boolean;
  primaryRetailBranch?: { id: string } | null;
};

function Donut({
  segments,
}: {
  segments: Array<{ label: string; value: number; className: string }>;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  if (total <= 0) {
    return (
      <p className="text-center text-sm" style={{ color: 'var(--cc-muted)' }}>
        No collections yet today
      </p>
    );
  }
  let acc = 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const slices = segments
    .filter((s) => s.value > 0)
    .map((seg) => {
      const pct = seg.value / total;
      const dash = pct * c;
      const offset = c * (1 - acc);
      acc += pct;
      return { ...seg, dash, offset };
    });

  return (
    <div className="fp-donut-wrap">
      <svg width={120} height={120} viewBox="0 0 120 120" aria-hidden>
        <circle cx={60} cy={60} r={r} fill="none" stroke="var(--cc-line)" strokeWidth={14} />
        <g transform="rotate(-90 60 60)">
          {slices.map((s) => (
            <circle
              key={s.label}
              cx={60}
              cy={60}
              r={r}
              fill="none"
              strokeWidth={14}
              strokeDasharray={`${s.dash} ${c - s.dash}`}
              strokeDashoffset={s.offset}
              className={s.className}
              style={{ stroke: 'currentColor' }}
            />
          ))}
        </g>
      </svg>
      <div className="fp-donut-legend">
        {segments.map((s) => (
          <span key={s.label}>
            <i className={s.className} style={{ background: 'currentColor', color: `var(--cc-${s.className === 'cash' ? 's1' : s.className === 'upi' ? 's3' : s.className === 'card' ? 's2' : 's4'})` }} />
            {s.label} · <b>{fmtInr(s.value)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

export function FactoryPulseDashboard() {
  const today = istToday();
  const [entityFilter, setEntityFilter] = useState('');

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    staleTime: 300_000,
  });

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-active'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
    staleTime: 120_000,
  });

  const salesQ = useQuery({
    queryKey: ['mfg-pulse-sales', today],
    queryFn: () => manufacturingApi.retailBranchSalesReport({ from: today, to: today }),
    refetchInterval: LIVE_MS,
  });

  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    isPrimary?: boolean;
  }>;
  const primaryEntityId = legalEntities.find((e) => e.isPrimary)?.id;

  const dayBookLegalEntityId = useMemo(() => {
    if (!entityFilter) return undefined;
    if (entityFilter === 'primary') return primaryEntityId;
    return entityFilter;
  }, [entityFilter, primaryEntityId]);

  const dayBookQ = useQuery({
    queryKey: ['mfg-pulse-daybook', today, dayBookLegalEntityId],
    queryFn: () => manufacturingApi.dayBook(today, today, undefined, dayBookLegalEntityId),
    refetchInterval: LIVE_MS,
    enabled: entityFilter !== 'primary' || Boolean(primaryEntityId),
  });

  const fleetQ = useQuery({
    queryKey: ['mfg-pulse-fleet-km', today],
    queryFn: () => manufacturingApi.fleetKmReport(today, today),
    refetchInterval: LIVE_MS,
  });

  const punchesQ = useQuery({
    queryKey: ['mfg-pulse-punches', today],
    queryFn: () => manufacturingApi.hrmAttendancePunches(today, today),
    refetchInterval: LIVE_MS,
  });

  const employeesQ = useQuery({
    queryKey: ['mfg-pulse-employees'],
    queryFn: () => manufacturingApi.employees(true, { workforceScope: 'company' }),
    staleTime: 120_000,
  });

  const allBranches = (branchesQ.data?.branches ?? []) as BranchMeta[];
  const scopedBranches = useMemo(
    () => filterBranches(allBranches, primaryEntityId, entityFilter),
    [allBranches, primaryEntityId, entityFilter],
  );
  const scopedIds = useMemo(() => new Set(scopedBranches.map((b) => b.id)), [scopedBranches]);

  const bills = (salesQ.data?.bills ?? []) as RetailBillLike[];
  const scopedBills = useMemo(
    () => bills.filter((b) => b.retailBranchId && scopedIds.has(b.retailBranchId)),
    [bills, scopedIds],
  );

  const salesTotal = scopedBills.reduce((s, b) => s + Number(b.grandTotal ?? 0), 0);
  const billCount = scopedBills.length;
  const payments = useMemo(() => sumPaymentBreakdowns(scopedBills), [scopedBills]);

  const byBranchSales = useMemo(() => {
    const map = new Map<string, { id: string; label: string; sales: number; bills: number }>();
    for (const b of scopedBranches) {
      map.set(b.id, {
        id: b.id,
        label: b.code ? `${b.code} · ${b.name}` : String(b.name ?? b.id),
        sales: 0,
        bills: 0,
      });
    }
    for (const bill of scopedBills) {
      const id = bill.retailBranchId!;
      const row = map.get(id);
      if (!row) continue;
      row.sales += Number(bill.grandTotal ?? 0);
      row.bills += 1;
    }
    return [...map.values()].filter((r) => r.sales > 0 || r.bills > 0).sort((a, b) => b.sales - a.sales);
  }, [scopedBills, scopedBranches]);

  const maxBranchSales = Math.max(...byBranchSales.map((r) => r.sales), 1);

  const expensesOut = Number(dayBookQ.data?.periodOut ?? 0);

  const fleetByBranch = (fleetQ.data?.byBranch ?? []) as Array<{
    branchId: string;
    branchCode?: string;
    branchName?: string;
    totalKm: number;
  }>;
  const scopedFleet = fleetByBranch.filter((r) => scopedIds.has(r.branchId));
  const totalKm = scopedFleet.reduce((s, r) => s + r.totalKm, 0);
  const maxKm = Math.max(...scopedFleet.map((r) => r.totalKm), 1);

  const vehicleKmToday = (fleetQ.data?.days ?? []) as Array<{
    retailBranchId?: string;
    vehicleRegistrationNo: string;
    km: number;
  }>;
  const scopedVehicleKm = vehicleKmToday
    .filter((d) => d.retailBranchId && scopedIds.has(d.retailBranchId))
    .sort((a, b) => b.km - a.km)
    .slice(0, 8);

  const employees = (employeesQ.data?.employees ?? []) as EmployeeRow[];
  const staffByBranch = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of employees) {
      if (!e.isActive) continue;
      const bid = e.primaryRetailBranch?.id;
      if (!bid || !scopedIds.has(bid)) continue;
      map.set(bid, (map.get(bid) ?? 0) + 1);
    }
    return map;
  }, [employees, scopedIds]);

  const presentIds = useMemo(() => {
    const set = new Set<string>();
    const punches = (punchesQ.data?.punches ?? []) as Array<{
      employeeId: string;
      punchType?: string;
    }>;
    for (const p of punches) {
      if (String(p.punchType).toUpperCase() === 'CHECK_IN') set.add(p.employeeId);
    }
    return set;
  }, [punchesQ.data]);

  const staffTotal = useMemo(() => {
    let n = 0;
    for (const e of employees) {
      if (!e.isActive) continue;
      const bid = e.primaryRetailBranch?.id;
      if (bid && scopedIds.has(bid)) n += 1;
    }
    return n;
  }, [employees, scopedIds]);

  const presentInScope = useMemo(() => {
    let n = 0;
    for (const e of employees) {
      if (!e.isActive) continue;
      const bid = e.primaryRetailBranch?.id;
      if (!bid || !scopedIds.has(bid)) continue;
      if (presentIds.has(e.id)) n += 1;
    }
    return n;
  }, [employees, presentIds, scopedIds]);

  const attPct = staffTotal > 0 ? Math.round((presentInScope / staffTotal) * 100) : 0;

  const companyLabel =
    entityFilter === 'primary'
      ? legalEntities.find((e) => e.id === primaryEntityId)?.legalName ?? 'Factory (primary)'
      : entityFilter
        ? legalEntities.find((e) => e.id === entityFilter)?.legalName ?? 'Child company'
        : 'All branches · today';

  const refreshing =
    salesQ.isFetching || dayBookQ.isFetching || fleetQ.isFetching || punchesQ.isFetching;

  const updatedAt = useMemo(() => {
    const ts = Math.max(salesQ.dataUpdatedAt, fleetQ.dataUpdatedAt);
    if (!ts) return undefined;
    return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }, [salesQ.dataUpdatedAt, fleetQ.dataUpdatedAt]);

  const paymentSegments = [
    { label: 'Cash', value: payments.cash, className: 'cash' },
    { label: 'UPI', value: payments.upi, className: 'upi' },
    { label: 'Card / bank', value: payments.card, className: 'card' },
    { label: 'Credit / other', value: payments.other, className: 'other' },
  ];

  return (
    <div className="cc-root cc-embedded">
      <div className="cc-page">
        <header className="cc-head">
          <div>
            <h1 className="cc-title" style={{ fontSize: 32 }}>News pulse</h1>
            <p className="cc-sub">
              Day-book view for factory HQ — {today} (IST) · {companyLabel}
            </p>
          </div>
          <div className="cc-filters">
            {updatedAt ? (
              <span className="cc-live">
                <i /> Updated {updatedAt}
              </span>
            ) : null}
            <label className="cc-scope">
              <span className="sr">Company scope</span>
              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                aria-label="Filter by GST company"
              >
                <option value="">All companies</option>
                {primaryEntityId ? (
                  <option value="primary">Factory / primary company</option>
                ) : null}
                {legalEntities
                  .filter((e) => !e.isPrimary)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.legalName}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </header>

        <div className={`fp-grid cc-grid ${refreshing ? 'refreshing' : ''}`}>
          <article className="cc-card fp-hero cc-hero" style={{ '--i': 0 } as CSSProperties}>
            <p className="lbl">Today&apos;s retail sales</p>
            <p className="val" style={{ fontSize: 42 }}>{fmtInr(salesTotal)}</p>
            <p className="sub">
              {billCount} bill{billCount === 1 ? '' : 's'} across {scopedBranches.length} branch
              {scopedBranches.length === 1 ? '' : 'es'}
            </p>
          </article>

          <article className="cc-card fp-kpi" style={{ '--i': 1 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Expenses out</h2>
              <p>Treasury day book</p>
            </div>
            <p className="text-2xl font-bold tabular-nums">{fmtInr(expensesOut)}</p>
            <Link href="/manufacturing/accounts/day-book" className="text-xs font-semibold text-emerald-800">
              Open day book →
            </Link>
          </article>

          <article className="cc-card fp-kpi" style={{ '--i': 2 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Field KM</h2>
              <p>Approved odometer</p>
            </div>
            <p className="text-2xl font-bold tabular-nums">{totalKm.toLocaleString('en-IN')} km</p>
            <Link href="/manufacturing/field" className="text-xs font-semibold text-emerald-800">
              Fleet desk →
            </Link>
          </article>

          <article className="cc-card fp-kpi" style={{ '--i': 3 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Attendance</h2>
              <p>Checked in today</p>
            </div>
            <p className="text-2xl font-bold tabular-nums">
              {presentInScope}
              <span className="text-base font-medium text-stone-500"> / {staffTotal}</span>
            </p>
            <Link href="/manufacturing/hrm/attendance" className="text-xs font-semibold text-emerald-800">
              HR attendance →
            </Link>
          </article>

          <article className="cc-card fp-kpi" style={{ '--i': 4 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Branches selling</h2>
            </div>
            <p className="text-2xl font-bold tabular-nums">{byBranchSales.length}</p>
            <p className="text-xs text-stone-500">With at least one bill today</p>
          </article>

          <article className="cc-card fp-wide" style={{ '--i': 5 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Sales by branch</h2>
              <p>Today · {entityFilter ? 'filtered' : 'all outlets'}</p>
            </div>
            <div className="fp-branch-list">
              {byBranchSales.length === 0 ? (
                <p style={{ color: 'var(--cc-muted)' }}>No sales recorded yet today.</p>
              ) : (
                byBranchSales.map((row) => (
                  <div key={row.id} className="fp-branch-row">
                    <span className="truncate font-medium">{row.label}</span>
                    <div className="fp-branch-bar">
                      <div
                        className="fp-branch-fill"
                        style={{ width: `${(row.sales / maxBranchSales) * 100}%` }}
                      />
                    </div>
                    <span className="tabular-nums font-semibold">{fmtInr(row.sales)}</span>
                  </div>
                ))
              )}
            </div>
          </article>

          <article className="cc-card fp-side" style={{ '--i': 6 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Payment mix</h2>
              <p>From today&apos;s bills</p>
            </div>
            <Donut segments={paymentSegments} />
            <div className="fp-pay-row">
              {paymentSegments.map((s) => {
                const sum = payments.cash + payments.upi + payments.card + payments.other;
                const w = sum > 0 ? (s.value / sum) * 100 : 0;
                return (
                  <div key={s.label} className="fp-pay-item">
                    <span>{s.label}</span>
                    <div className="fp-pay-bar">
                      <div className={`fp-pay-fill ${s.className}`} style={{ width: `${w}%` }} />
                    </div>
                    <span className="tabular-nums font-semibold">{fmtInr(s.value)}</span>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="cc-card fp-half" style={{ '--i': 7 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Odometer KM by branch</h2>
              <p>Approved day start → end</p>
            </div>
            <div className="fp-branch-list">
              {scopedFleet.length === 0 ? (
                <p style={{ color: 'var(--cc-muted)' }}>No approved KM pairs for today.</p>
              ) : (
                scopedFleet.map((row) => (
                  <div key={row.branchId} className="fp-branch-row">
                    <span className="truncate">
                      {row.branchCode ? `${row.branchCode} · ` : ''}
                      {row.branchName ?? row.branchId}
                    </span>
                    <div className="fp-branch-bar">
                      <div
                        className="fp-branch-fill"
                        style={{ width: `${(row.totalKm / maxKm) * 100}%`, opacity: 0.85 }}
                      />
                    </div>
                    <span className="tabular-nums font-semibold">{row.totalKm} km</span>
                  </div>
                ))
              )}
            </div>
          </article>

          <article className="cc-card fp-half" style={{ '--i': 8 } as CSSProperties}>
            <div className="cc-ch">
              <h2>Attendance snapshot</h2>
              <p>Outlet staff with primary branch</p>
            </div>
            <div className="fp-att-ring">
              <svg width={120} height={120} viewBox="0 0 120 120">
                <circle cx={60} cy={60} r={48} fill="none" stroke="var(--cc-line)" strokeWidth={10} />
                <circle
                  cx={60}
                  cy={60}
                  r={48}
                  fill="none"
                  stroke="var(--cc-brand)"
                  strokeWidth={10}
                  strokeDasharray={`${(attPct / 100) * 2 * Math.PI * 48} ${2 * Math.PI * 48}`}
                  transform="rotate(-90 60 60)"
                  strokeLinecap="round"
                />
              </svg>
              <div className="fp-att-center">
                {attPct}%
                <span className="fp-att-sub">present</span>
              </div>
            </div>
            <div className="fp-branch-list" style={{ maxHeight: 200 }}>
              {scopedBranches
                .map((b) => {
                  const staff = staffByBranch.get(b.id) ?? 0;
                  if (staff === 0) return null;
                  let present = 0;
                  for (const e of employees) {
                    if (!e.isActive || e.primaryRetailBranch?.id !== b.id) continue;
                    if (presentIds.has(e.id)) present += 1;
                  }
                  return { id: b.id, label: b.code ?? b.name ?? b.id, staff, present };
                })
                .filter(Boolean)
                .sort((a, b) => (b!.staff - b!.present) - (a!.staff - a!.present))
                .slice(0, 10)
                .map((row) => (
                  <div key={row!.id} className="fp-branch-row text-sm">
                    <span className="truncate">{row!.label}</span>
                    <span />
                    <span className="tabular-nums">
                      {row!.present}/{row!.staff}
                    </span>
                  </div>
                ))}
            </div>
          </article>

          {scopedVehicleKm.length > 0 ? (
            <article className="cc-card fp-hero" style={{ '--i': 9 } as CSSProperties}>
              <div className="cc-ch">
                <h2>Top vehicles today</h2>
                <p>By approved KM</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4">
                {scopedVehicleKm.map((v, i) => (
                  <div
                    key={`${v.vehicleRegistrationNo}-${i}`}
                    className="rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2"
                  >
                    <p className="text-xs uppercase tracking-wide text-stone-500">Vehicle</p>
                    <p className="font-semibold">{v.vehicleRegistrationNo}</p>
                    <p className="text-lg font-bold tabular-nums text-emerald-900">{v.km} km</p>
                  </div>
                ))}
              </div>
            </article>
          ) : null}
        </div>

        <p className="text-center text-xs text-stone-500 pb-2">
          <Link href="/manufacturing/agent" className="font-semibold text-emerald-800 hover:underline">
            Business agent
          </Link>
          {' · '}
          <Link href="/manufacturing" className="font-semibold text-emerald-800 hover:underline">
            Command center
          </Link>
          {' · '}
          <Link href="/manufacturing/branches/analytics" className="font-semibold text-emerald-800 hover:underline">
            Branch analytics
          </Link>
        </p>
      </div>
    </div>
  );
}
