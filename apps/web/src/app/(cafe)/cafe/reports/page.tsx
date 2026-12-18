'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cafeApi } from '@/lib/api/cafe';
import { formatInr } from '@/lib/utils';

type Tab = 'analytics' | 'pnl' | 'bills';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function CafeReportsPage() {
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [tab, setTab] = useState<Tab>('analytics');

  const analyticsQ = useQuery({
    queryKey: ['cafe-analytics', from, to],
    queryFn: () => cafeApi.analytics(from, to),
    enabled: tab === 'analytics',
  });

  const pnlQ = useQuery({
    queryKey: ['cafe-pnl', from, to],
    queryFn: () => cafeApi.profitLoss(from, to),
    enabled: tab === 'pnl',
  });

  const billsQ = useQuery({
    queryKey: ['cafe-bills', from, to],
    queryFn: () => cafeApi.listBills(from, to),
    enabled: tab === 'bills',
  });

  const analytics = analyticsQ.data as {
    summary?: {
      totalRevenue?: number;
      billCount?: number;
      avgTicket?: number;
      passRedemptions?: number;
      peakHour?: number;
      peakHourRevenue?: number;
    };
    orderTypeBreakdown?: Record<string, { count: number; revenue: number }>;
    paymentBreakdown?: Record<string, number>;
    categorySales?: Array<{ category: string; revenue: number }>;
    hourlySales?: Array<{ hour: number; bills: number; revenue: number }>;
  };

  const pnl = pnlQ.data as {
    income?: { grossSales?: number; billCount?: number; taxCollected?: number };
    expenses?: { purchaseCost?: number; consumptionCost?: number; cogs?: number; laborCost?: number; totalExpenses?: number };
    profit?: { grossProfit?: number; netProfit?: number; marginPct?: number };
    notes?: string[];
  };

  const bills = (billsQ.data?.bills ?? []) as Array<{
    billNo: string;
    createdAt: string;
    total: number;
    payMethod: string;
    order?: { tokenNo?: string; customerName?: string };
  }>;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'analytics', label: 'Analytics' },
    { id: 'pnl', label: 'Profit & Loss' },
    { id: 'bills', label: 'Bills' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Reports & analytics</h1>
        <p className="text-sm text-stone-500">Sales analytics · P&L · bill history</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === t.id ? 'bg-amber-700 text-white' : 'bg-white text-stone-600 ring-1 ring-amber-100'
            }`}
          >
            {t.label}
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border px-2 py-1 text-sm" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border px-2 py-1 text-sm" />
        </div>
      </div>

      {tab === 'analytics' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Revenue', value: formatInr(analytics?.summary?.totalRevenue ?? 0) },
              { label: 'Bills', value: String(analytics?.summary?.billCount ?? 0) },
              { label: 'Avg ticket', value: formatInr(analytics?.summary?.avgTicket ?? 0) },
              { label: 'Pass redemptions', value: String(analytics?.summary?.passRedemptions ?? 0) },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
                <p className="text-xs uppercase text-stone-500">{s.label}</p>
                <p className="mt-1 text-xl font-bold">{analyticsQ.isLoading ? '…' : s.value}</p>
              </div>
            ))}
          </div>

          {analytics?.hourlySales && analytics.hourlySales.length > 0 && (
            <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
              <h2 className="mb-1 font-semibold">Hourly sales</h2>
              <p className="mb-3 text-xs text-stone-500">
                Peak: {analytics.summary?.peakHour}:00 · {formatInr(analytics.summary?.peakHourRevenue ?? 0)}
              </p>
              <div className="flex items-end gap-0.5 overflow-x-auto pb-2" style={{ minHeight: 100 }}>
                {analytics.hourlySales.map((h) => {
                  const max = Math.max(...analytics.hourlySales!.map((x) => x.revenue), 1);
                  const height = Math.max(6, (h.revenue / max) * 90);
                  return (
                    <div key={h.hour} className="flex min-w-7 flex-col items-center gap-1" title={formatInr(h.revenue)}>
                      <div className="w-4 rounded-t bg-amber-600" style={{ height }} />
                      <span className="text-3xs text-stone-400">{h.hour}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Order type</h2>
              <ul className="space-y-2 text-sm">
                {Object.entries(analytics?.orderTypeBreakdown ?? {}).map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span>{k.replace(/_/g, ' ')} · {v.count} bills</span>
                    <span>{formatInr(v.revenue)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Category sales</h2>
              <ul className="space-y-2 text-sm">
                {(analytics?.categorySales ?? []).slice(0, 8).map((c) => (
                  <li key={c.category} className="flex justify-between">
                    <span>{c.category}</span>
                    <span>{formatInr(c.revenue)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}

      {tab === 'pnl' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
              <p className="text-xs uppercase text-stone-500">Gross sales</p>
              <p className="text-xl font-bold text-emerald-900">{formatInr(pnl?.income?.grossSales ?? 0)}</p>
            </div>
            <div className="rounded-2xl border border-red-100 bg-red-50/50 p-4">
              <p className="text-xs uppercase text-stone-500">Total expenses</p>
              <p className="text-xl font-bold text-red-900">{formatInr(pnl?.expenses?.totalExpenses ?? 0)}</p>
            </div>
            <div className="rounded-2xl border border-amber-100 bg-white p-4">
              <p className="text-xs uppercase text-stone-500">Gross profit</p>
              <p className="text-xl font-bold">{formatInr(pnl?.profit?.grossProfit ?? 0)}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs uppercase text-stone-500">Net profit</p>
              <p className={`text-xl font-bold ${(pnl?.profit?.netProfit ?? 0) >= 0 ? 'text-emerald-800' : 'text-red-700'}`}>
                {formatInr(pnl?.profit?.netProfit ?? 0)} ({pnl?.profit?.marginPct ?? 0}%)
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Income</h2>
              <ul className="space-y-2 text-sm">
                <li className="flex justify-between"><span>Gross sales</span><span>{formatInr(pnl?.income?.grossSales ?? 0)}</span></li>
                <li className="flex justify-between"><span>GST collected</span><span>{formatInr(pnl?.income?.taxCollected ?? 0)}</span></li>
                <li className="flex justify-between"><span>Bills</span><span>{pnl?.income?.billCount ?? 0}</span></li>
              </ul>
            </div>
            <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Expenses</h2>
              <ul className="space-y-2 text-sm">
                <li className="flex justify-between"><span>Purchases (stock-in)</span><span>{formatInr(pnl?.expenses?.purchaseCost ?? 0)}</span></li>
                <li className="flex justify-between"><span>Consumption</span><span>{formatInr(pnl?.expenses?.consumptionCost ?? 0)}</span></li>
                <li className="flex justify-between"><span>COGS total</span><span>{formatInr(pnl?.expenses?.cogs ?? 0)}</span></li>
                <li className="flex justify-between font-medium"><span>Staff / wages</span><span>{formatInr(pnl?.expenses?.laborCost ?? 0)}</span></li>
              </ul>
            </div>
          </div>
          {(pnl?.notes ?? []).map((n) => (
            <p key={n} className="text-xs text-stone-400">{n}</p>
          ))}
        </>
      )}

      {tab === 'bills' && (
        <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-stone-500">
                  <th className="py-2">Bill</th>
                  <th className="py-2">Token</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Pay</th>
                  <th className="py-2">Total</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.billNo} className="border-b border-stone-100">
                    <td className="py-2 font-mono text-xs">{b.billNo}</td>
                    <td className="py-2">{b.order?.tokenNo ?? '—'}</td>
                    <td className="py-2">{b.order?.customerName ?? 'Walk-in'}</td>
                    <td className="py-2">{b.payMethod}</td>
                    <td className="py-2">{formatInr(Number(b.total))}</td>
                    <td className="py-2 text-xs text-stone-500">
                      {new Date(b.createdAt).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
