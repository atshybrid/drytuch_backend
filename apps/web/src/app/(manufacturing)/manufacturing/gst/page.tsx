'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle, Download, FileSpreadsheet, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';

type Tab = 'gstr1' | 'gstr2' | 'gstr3b';

const FILING_STEPS = [
  { id: 'gstr1', label: 'Review GSTR-1 — outward B2B/B2C & HSN' },
  { id: 'gstr2', label: 'Review GSTR-2 — inward purchases & ITC' },
  { id: 'gstr3b', label: 'Reconcile GSTR-3B net liability' },
  { id: 'export', label: 'Download CSVs for GST portal offline tool' },
  { id: 'file', label: 'File on GST portal (gst.gov.in)' },
];

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function ManufacturingGstPage() {
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [tab, setTab] = useState<Tab>('gstr1');
  const [doneSteps, setDoneSteps] = useState<string[]>([]);

  const gstr1Q = useQuery({
    queryKey: ['mfg-gstr1', from, to],
    queryFn: () => manufacturingApi.gstr1Summary(from, to),
  });
  const gstr2Q = useQuery({
    queryKey: ['mfg-gstr2', from, to],
    queryFn: () => manufacturingApi.gstr2Summary(from, to),
  });
  const gstr3bQ = useQuery({
    queryKey: ['mfg-gstr3b', from, to],
    queryFn: () => manufacturingApi.gstr3bSummary(from, to),
  });

  const gstr1 = gstr1Q.data ?? {};
  const gstr2 = gstr2Q.data ?? {};
  const gstr3b = gstr3bQ.data ?? {};
  const company = (gstr1.company ?? gstr3b.company ?? {}) as Record<string, string>;
  const summary1 = (gstr1.summary ?? {}) as Record<string, number>;
  const summary2 = (gstr2.summary ?? {}) as Record<string, number>;
  const table31 = (gstr3b.gstr3b as { table31?: Record<string, number> })?.table31 ?? {};
  const table4 = (gstr3b.gstr3b as { table4?: Record<string, number> })?.table4 ?? {};
  const netPay = (gstr3b.gstr3b as { netTaxPayable?: Record<string, number> })?.netTaxPayable ?? {};
  const hsn = (gstr1.hsnBreakdown ?? []) as Array<Record<string, unknown>>;
  const invoices1 = (gstr1.invoices ?? []) as Array<Record<string, unknown>>;
  const invoices2 = (gstr2.invoices ?? []) as Array<Record<string, unknown>>;

  const progress = Math.round((doneSteps.length / FILING_STEPS.length) * 100);

  const download = async (kind: 'gstr1' | 'gstr1-b2b' | 'gstr1-hsn' | 'gstr2' | 'gstr3b') => {
    try {
      await manufacturingApi.downloadGstCsv(kind, from, to);
      setDoneSteps((s) => (s.includes('export') ? s : [...s, 'export']));
      toast.success('CSV downloaded');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Download failed');
    }
  };

  const toggleStep = (id: string) => {
    setDoneSteps((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const kpiGstr1 = useMemo(
    () => [
      { label: 'Tax invoices', value: String(summary1.invoiceCount ?? 0) },
      { label: 'Taxable', value: formatInr(summary1.taxable ?? 0) },
      { label: 'Output tax', value: formatInr(summary1.outputTax ?? summary1.totalTax ?? 0) },
      { label: 'B2B / B2C', value: `${gstr1.b2bCount ?? 0} / ${gstr1.b2cCount ?? 0}` },
    ],
    [summary1, gstr1],
  );

  const isLoading =
    (tab === 'gstr1' && gstr1Q.isLoading) ||
    (tab === 'gstr2' && gstr2Q.isLoading) ||
    (tab === 'gstr3b' && gstr3bQ.isLoading);

  return (
    <div className="space-y-4 max-w-5xl">
      <MfgPageHeader
        eyebrow="Compliance"
        title="GST returns"
        subtitle="GSTR-1 · GSTR-2 · GSTR-3B — portal-ready CSV export"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'GST' }]}
      />

      <MfgCard
        padding="sm"
        className="border-blue-200 bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 text-white"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200/90">
              GST compliance · CA ready
            </p>
            <p className="text-lg font-bold mt-1">{company.legalName ?? 'Manufacturing'}</p>
            <p className="text-sm text-blue-100/90 mt-1">
              GSTIN: <strong>{company.gstin ?? '—'}</strong>
              {company.stateCode ? ` · State ${company.stateCode}` : ''}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2 text-right">
            <p className="text-xs text-blue-200">Filing checklist</p>
            <p className="text-2xl font-bold">{progress}%</p>
          </div>
        </div>
        {Number(gstr1.excludedSupplyBills ?? 0) > 0 ? (
          <p className="mt-3 text-xs text-amber-200 rounded-lg bg-amber-500/10 px-3 py-2">
            {Number(gstr1.excludedSupplyBills)} supply bill(s) in period without GST tax invoice yet —
            excluded from GSTR-1 until invoiced.
          </p>
        ) : null}
      </MfgCard>

      <div className="grid gap-4 lg:grid-cols-3">
        <MfgCard padding="sm" className="lg:col-span-1 space-y-2">
          <p className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-700" /> Filing steps
          </p>
          <ul className="space-y-1">
            {FILING_STEPS.map((step) => {
              const done = doneSteps.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-stone-50"
                >
                  {done ? (
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600 mt-0.5" />
                  ) : (
                    <Circle size={14} className="shrink-0 text-stone-300 mt-0.5" />
                  )}
                  <span className={done ? 'text-stone-500' : 'text-stone-800'}>{step.label}</span>
                </button>
              );
            })}
          </ul>
        </MfgCard>

        <MfgCard padding="sm" className="lg:col-span-2 space-y-3">
          <p className="text-sm font-semibold text-stone-900">Return period</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="From">
              <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </MfgField>
            <MfgField label="To">
              <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </MfgField>
          </div>
          <div className="flex flex-wrap gap-2">
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr1')}>
              <Download size={14} /> GSTR-1
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr1-b2b')}>
              <Download size={14} /> B2B only
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr1-hsn')}>
              <Download size={14} /> HSN
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => download('gstr2')}>
              <Download size={14} /> GSTR-2
            </MfgBtn>
            <MfgBtn size="sm" onClick={() => download('gstr3b')}>
              <Download size={14} /> GSTR-3B
            </MfgBtn>
          </div>
        </MfgCard>
      </div>

      <div className="flex gap-1 rounded-xl border border-stone-200 bg-stone-50/80 p-1">
        {(
          [
            { id: 'gstr1' as Tab, label: 'GSTR-1 Outward' },
            { id: 'gstr2' as Tab, label: 'GSTR-2 Inward' },
            { id: 'gstr3b' as Tab, label: 'GSTR-3B' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              tab === t.id ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-600 hover:text-stone-900',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-500">Loading GST data…</p>
      ) : (
        <>
          {tab === 'gstr1' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {kpiGstr1.map((k) => (
                  <MfgCard key={k.label} padding="sm">
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-emerald-900 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <MfgCard padding="sm">
                <p className="text-sm font-semibold mb-2">CGST / SGST / IGST (outward)</p>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-stone-500">CGST</dt>
                    <dd className="font-semibold tabular-nums">{formatInr(summary1.cgst ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">SGST</dt>
                    <dd className="font-semibold tabular-nums">{formatInr(summary1.sgst ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">IGST</dt>
                    <dd className="font-semibold tabular-nums">{formatInr(summary1.igst ?? 0)}</dd>
                  </div>
                </dl>
              </MfgCard>

              <MfgCard padding="sm" className="overflow-x-auto">
                <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <FileSpreadsheet size={16} /> HSN summary (Table 12)
                </p>
                {hsn.length ? (
                  <table className="w-full min-w-[640px] text-sm border-collapse">
                    <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                      <tr>
                        <th className="py-2 px-2 text-left">HSN</th>
                        <th className="py-2 px-2 text-right">Qty</th>
                        <th className="py-2 px-2 text-right">Taxable</th>
                        <th className="py-2 px-2 text-right">IGST</th>
                        <th className="py-2 px-2 text-right">CGST</th>
                        <th className="py-2 px-2 text-right">SGST</th>
                        <th className="py-2 px-2 text-right">Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hsn.map((h, i) => (
                        <tr key={i} className="border-t border-stone-100">
                          <td className="py-2 px-2 font-mono text-xs">{String(h.hsnCode)}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{Number(h.quantity)}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.taxable))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.igst))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.cgst))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(h.sgst))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{Number(h.gstPercent)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-stone-500">No HSN data for this period.</p>
                )}
              </MfgCard>

              <MfgCard padding="sm" className="overflow-x-auto">
                <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <Receipt size={16} /> Outward invoices
                </p>
                <table className="w-full min-w-[720px] text-sm border-collapse">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                    <tr>
                      <th className="py-2 px-2 text-left">Invoice</th>
                      <th className="py-2 px-2 text-left">Date</th>
                      <th className="py-2 px-2 text-left">Customer</th>
                      <th className="py-2 px-2 text-left">GSTIN</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices1.slice(0, 50).map((inv) => (
                      <tr key={String(inv.id)} className="border-t border-stone-100">
                        <td className="py-2 px-2 font-medium">{String(inv.invoiceNo)}</td>
                        <td className="py-2 px-2 text-xs">{String(inv.invoiceDate)}</td>
                        <td className="py-2 px-2">{String(inv.customerName)}</td>
                        <td className="py-2 px-2 font-mono text-xs">{String(inv.recipientGstin ?? 'B2C')}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.taxable))}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.totalTax))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgCard>
              {gstr1.note ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {String(gstr1.note)}
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === 'gstr2' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Purchase invoices', value: String(summary2.invoiceCount ?? 0) },
                  { label: 'Taxable', value: formatInr(summary2.taxable ?? 0) },
                  { label: 'Input tax (ITC)', value: formatInr(summary2.outputTax ?? summary2.totalTax ?? 0) },
                  {
                    label: 'Eligible ITC',
                    value: formatInr(Number((gstr2.itcSummary as { eligibleTax?: number })?.eligibleTax ?? 0)),
                  },
                ].map((k) => (
                  <MfgCard key={k.label} padding="sm">
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-stone-900 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <MfgCard padding="sm" className="overflow-x-auto">
                <p className="text-sm font-semibold mb-2">Inward supplies</p>
                <table className="w-full min-w-[720px] text-sm border-collapse">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50">
                    <tr>
                      <th className="py-2 px-2 text-left">Invoice</th>
                      <th className="py-2 px-2 text-left">Supplier</th>
                      <th className="py-2 px-2 text-left">GSTIN</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">ITC</th>
                      <th className="py-2 px-2 text-center">Eligible</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices2.slice(0, 50).map((inv) => (
                      <tr key={String(inv.id)} className="border-t border-stone-100">
                        <td className="py-2 px-2 font-medium">{String(inv.invoiceNo)}</td>
                        <td className="py-2 px-2">{String(inv.supplierName)}</td>
                        <td className="py-2 px-2 font-mono text-xs">{String(inv.supplierGstin ?? '—')}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.taxable))}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatInr(Number(inv.totalTax))}</td>
                        <td className="py-2 px-2 text-center text-xs">{inv.itcEligible ? 'Y' : 'N'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgCard>
              {gstr2.note ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {String(gstr2.note)}
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === 'gstr3b' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Outward tax', value: formatInr(summary1.outputTax ?? summary1.totalTax ?? 0) },
                  { label: 'Input tax (ITC)', value: formatInr(summary2.outputTax ?? summary2.totalTax ?? 0) },
                  { label: 'Net payable', value: formatInr(netPay.total ?? 0), highlight: true },
                ].map((k) => (
                  <MfgCard
                    key={k.label}
                    padding="sm"
                    className={k.highlight ? 'border-violet-200 bg-violet-50/50' : undefined}
                  >
                    <p className="text-2xs text-stone-500 uppercase">{k.label}</p>
                    <p className="text-lg font-bold text-violet-950 tabular-nums">{k.value}</p>
                  </MfgCard>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <MfgCard padding="sm">
                  <p className="text-sm font-semibold text-stone-900 mb-2">Table 3.1 — Outward supplies</p>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Taxable</dt>
                      <dd className="font-medium tabular-nums">{formatInr(table31.taxable ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">IGST</dt>
                      <dd className="tabular-nums">{formatInr(table31.integratedTax ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">CGST</dt>
                      <dd className="tabular-nums">{formatInr(table31.centralTax ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">SGST</dt>
                      <dd className="tabular-nums">{formatInr(table31.stateTax ?? 0)}</dd>
                    </div>
                  </dl>
                </MfgCard>

                <MfgCard padding="sm">
                  <p className="text-sm font-semibold text-stone-900 mb-2">Table 4 — ITC available</p>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Taxable purchases</dt>
                      <dd className="font-medium tabular-nums">{formatInr(table4.taxable ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-500">Eligible ITC</dt>
                      <dd className="font-semibold text-emerald-800 tabular-nums">
                        {formatInr(table4.eligibleItc ?? 0)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-stone-100 pt-2 mt-2">
                      <dt className="text-stone-700 font-medium">Net IGST payable</dt>
                      <dd className="tabular-nums">{formatInr(netPay.igst ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-700 font-medium">Net CGST payable</dt>
                      <dd className="tabular-nums">{formatInr(netPay.cgst ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-stone-700 font-medium">Net SGST payable</dt>
                      <dd className="tabular-nums">{formatInr(netPay.sgst ?? 0)}</dd>
                    </div>
                  </dl>
                </MfgCard>
              </div>

              {gstr3b.note ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {String(gstr3b.note)}
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
