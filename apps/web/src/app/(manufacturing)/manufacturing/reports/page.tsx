'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Download, FileText, Wallet } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const reportQ = useQuery({
    queryKey: ['mfg-report', from, to],
    queryFn: () => manufacturingApi.businessReport(from || undefined, to || undefined),
  });
  const r = reportQ.data ?? {};
  const sales = (r.sales ?? {}) as Record<string, number>;
  const expenses = (r.expenses ?? {}) as Record<string, number>;

  const exportSales = async () => {
    const data = await manufacturingApi.exportSalesCsv(from || undefined, to || undefined);
    if (data.csv) downloadCsv(data.csv, data.filename ?? 'sales.csv');
  };

  const exportExpenses = async () => {
    const data = await manufacturingApi.exportExpensesCsv(from || undefined, to || undefined);
    if (data.csv) downloadCsv(data.csv, data.filename ?? 'expenses.csv');
  };

  const printPdf = () => {
    const html = `<!DOCTYPE html><html><head><title>Business Report</title>
      <style>body{font-family:system-ui;padding:24px}h1{color:#065f46}table{width:100%;border-collapse:collapse;margin:16px 0}
      td,th{border:1px solid #ddd;padding:8px;text-align:left}th{background:#ecfdf5}</style></head><body>
      <h1>Vedic Hivery — Business Summary</h1>
      <p>Period: ${from || 'all'} to ${to || 'today'}</p>
      <table><tr><th>Metric</th><th>Value</th></tr>
      <tr><td>Sales bills</td><td>${sales.bills ?? 0}</td></tr>
      <tr><td>Sales total</td><td>${formatInr(sales.total ?? 0)}</td></tr>
      <tr><td>Collected</td><td>${formatInr(sales.collected ?? 0)}</td></tr>
      <tr><td>Outstanding</td><td>${formatInr(sales.outstanding ?? 0)}</td></tr>
      <tr><td>Expenses</td><td>${formatInr(expenses.total ?? 0)}</td></tr>
      <tr><td>Active employees</td><td>${r.employees ?? 0}</td></tr>
      <tr><td>Gate passes</td><td>${r.gatePasses ?? 0}</td></tr>
      </table></body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); w.print(); }
  };

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Analytics"
        title="Business reports"
        subtitle="Sales · expenses · collections — PDF print & CSV export"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'Reports' }]}
      />

      <Link href="/manufacturing/gst" className="block group">
        <MfgCard
          padding="sm"
          className="border-blue-200 bg-gradient-to-br from-blue-50/60 to-white hover:border-blue-300 transition-colors"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex gap-3 min-w-0">
              <div className="rounded-xl bg-blue-100 p-2.5 text-blue-800 shrink-0">
                <FileText size={20} aria-hidden />
              </div>
              <div>
                <p className="text-sm font-semibold text-blue-950">GST returns (GSTR-1 / 2 / 3B)</p>
                <p className="text-xs text-stone-600 mt-0.5">
                  Outward · inward ITC · net liability · portal CSV export
                </p>
              </div>
            </div>
            <ArrowRight
              size={18}
              className="text-blue-700 shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform"
              aria-hidden
            />
          </div>
        </MfgCard>
      </Link>

      <Link href="/manufacturing/reports/receivables" className="block group">
        <MfgCard
          padding="sm"
          className="border-emerald-200 bg-gradient-to-br from-emerald-50/60 to-white hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex gap-3 min-w-0">
              <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-800 shrink-0">
                <Wallet size={20} aria-hidden />
              </div>
              <div>
                <p className="text-sm font-semibold text-emerald-950">Due receivables report</p>
                <p className="text-xs text-stone-600 mt-0.5">
                  Aging buckets · state / route filters · CSV export
                </p>
              </div>
            </div>
            <ArrowRight
              size={18}
              className="text-emerald-700 shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform"
              aria-hidden
            />
          </div>
        </MfgCard>
      </Link>

      <MfgCard className="flex flex-wrap gap-4 items-end">
        <MfgField label="From">
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </MfgField>
        <MfgBtn variant="secondary" onClick={exportSales}><Download size={14} /> Sales CSV</MfgBtn>
        <MfgBtn variant="secondary" onClick={exportExpenses}><Download size={14} /> Expenses CSV</MfgBtn>
        <MfgBtn onClick={printPdf}><FileText size={14} /> Print PDF summary</MfgBtn>
      </MfgCard>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Sales total</p>
          <p className="text-2xl font-bold text-emerald-900">{formatInr(sales.total ?? 0)}</p>
          <p className="text-xs text-stone-500">{sales.bills ?? 0} bills</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Collected</p>
          <p className="text-2xl font-bold text-emerald-900">{formatInr(sales.collected ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm" className="border-amber-200">
          <p className="text-2xs uppercase text-stone-500">Outstanding</p>
          <p className="text-2xl font-bold text-amber-900">{formatInr(sales.outstanding ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Expenses</p>
          <p className="text-2xl font-bold text-stone-800">{formatInr(expenses.total ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Employees</p>
          <p className="text-2xl font-bold text-stone-800">{Number(r.employees ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Gate passes</p>
          <p className="text-2xl font-bold text-stone-800">{Number(r.gatePasses ?? 0)}</p>
        </MfgCard>
      </div>
    </div>
  );
}
