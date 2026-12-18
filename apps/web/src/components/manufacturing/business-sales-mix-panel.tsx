'use client';

import { formatInr } from '@/lib/utils';

export type SalesMixPeriod = {
  from?: string;
  to?: string;
  cash?: number;
  upi?: number;
  card?: number;
  credit?: number;
  other?: number;
  grossSales?: number;
  billCount?: number;
};

export type BusinessSalesReport = {
  dtd?: SalesMixPeriod;
  mtd?: SalesMixPeriod;
  ytd?: SalesMixPeriod;
};

const MODE_ROWS = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'card', label: 'Card / bank' },
  { key: 'credit', label: 'Credit (due)' },
  { key: 'other', label: 'Other' },
] as const;

function cell(period: SalesMixPeriod | undefined, key: keyof SalesMixPeriod) {
  const n = Number(period?.[key] ?? 0);
  return formatInr(n);
}

export function BusinessSalesMixPanel({ report }: { report?: BusinessSalesReport | null }) {
  if (!report?.dtd && !report?.mtd && !report?.ytd) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-stone-800">Sales by payment mode</p>
      <p className="text-xs text-stone-500">
        Bill totals by mode (split bills counted per tender). Credit = balance still due on credit bills.
      </p>
      <div className="overflow-x-auto rounded-lg border border-stone-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-stone-50 text-left text-2xs uppercase text-stone-500">
              <th className="py-2 px-3">Mode</th>
              <th className="py-2 px-3 text-right">Today (DTD)</th>
              <th className="py-2 px-3 text-right">Month (MTD)</th>
              <th className="py-2 px-3 text-right">Year (YTD)</th>
            </tr>
          </thead>
          <tbody>
            {MODE_ROWS.map((row) => (
              <tr key={row.key} className="border-t border-stone-100">
                <td className="py-2 px-3 font-medium text-stone-800">{row.label}</td>
                <td className="py-2 px-3 text-right tabular-nums">{cell(report.dtd, row.key)}</td>
                <td className="py-2 px-3 text-right tabular-nums">{cell(report.mtd, row.key)}</td>
                <td className="py-2 px-3 text-right tabular-nums">{cell(report.ytd, row.key)}</td>
              </tr>
            ))}
            <tr className="border-t border-stone-200 bg-stone-50/80 font-semibold">
              <td className="py-2 px-3">Gross sales</td>
              <td className="py-2 px-3 text-right tabular-nums">{cell(report.dtd, 'grossSales')}</td>
              <td className="py-2 px-3 text-right tabular-nums">{cell(report.mtd, 'grossSales')}</td>
              <td className="py-2 px-3 text-right tabular-nums">{cell(report.ytd, 'grossSales')}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
