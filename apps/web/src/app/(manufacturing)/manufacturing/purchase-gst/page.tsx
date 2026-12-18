'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Filter } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgPageHeader, MfgResponsiveTable, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

type RegisterRow = {
  date: string;
  purchaseNo: string;
  invoiceNo?: string | null;
  supplier?: string | null;
  supplierGstin?: string | null;
  supplierType?: string | null;
  product: string;
  hsn?: string | null;
  taxability?: string | null;
  taxableValue: number;
  gstRate?: number | null;
  gstAmount: number;
  rcm: boolean;
  rcmGst: number;
  itcEligible: boolean;
  gstr2bStatus: string;
  returnClassification?: string | null;
  gstr3bMapping?: string | null;
};

const CLASSIFICATIONS = [
  { id: '', label: 'All classifications' },
  { id: 'RCM_INWARD', label: 'RCM inward' },
  { id: 'NORMAL_REGISTERED_INWARD', label: 'Registered supplier' },
  { id: 'NORMAL_UNREGISTERED_INWARD', label: 'Unregistered supplier' },
  { id: 'EXEMPT_INWARD', label: 'Exempt' },
  { id: 'NIL_RATED_INWARD', label: 'Nil-rated' },
  { id: 'NON_GST_INWARD', label: 'Non-GST' },
];

export default function PurchaseGstRegisterPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [classification, setClassification] = useState('');
  const [rcmOnly, setRcmOnly] = useState('');

  const params = useMemo(() => {
    const p: Record<string, string> = {};
    if (from) p.from = from;
    if (to) p.to = to;
    if (classification) p.returnClassification = classification;
    if (rcmOnly === 'yes') p.rcm = 'true';
    if (rcmOnly === 'no') p.rcm = 'false';
    return p;
  }, [from, to, classification, rcmOnly]);

  const registerQ = useQuery({
    queryKey: ['purchase-gst-register', params],
    queryFn: () => manufacturingApi.purchaseGstRegister(params),
  });

  const rows = (registerQ.data?.rows ?? []) as RegisterRow[];
  const summary = registerQ.data?.summary ?? {};

  const downloadCa = async () => {
    const data = await manufacturingApi.purchaseGstCaReport(from || undefined, to || undefined);
    const csv = String((data as { csv?: string }).csv ?? '');
    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ca-purchase-gst-${from || 'all'}-${to || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <MfgPageHeader
        eyebrow="GST"
        title="Purchase register"
        subtitle="Classification-driven inward GST · supplier type does not determine tax rate"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Purchase GST register' },
        ]}
        action={
          <MfgBtn variant="secondary" size="sm" onClick={downloadCa}>
            <Download size={14} /> CA export
          </MfgBtn>
        }
      />

      <MfgCard padding="sm" className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-800">
          <Filter size={16} /> Filters
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <MfgField label="From">
            <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </MfgField>
          <MfgField label="To">
            <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </MfgField>
          <MfgField label="Return classification">
            <MfgSelect value={classification} onChange={(e) => setClassification(e.target.value)}>
              {CLASSIFICATIONS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="RCM">
            <MfgSelect value={rcmOnly} onChange={(e) => setRcmOnly(e.target.value)}>
              <option value="">All</option>
              <option value="yes">RCM only</option>
              <option value="no">Non-RCM</option>
            </MfgSelect>
          </MfgField>
        </div>
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-xs text-stone-500">Purchases</p>
          <p className="text-xl font-bold tabular-nums">{Number(summary.count ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-xs text-stone-500">Taxable value</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(Number(summary.taxableValue ?? 0))}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-xs text-stone-500">GST / RCM GST</p>
          <p className="text-xl font-bold tabular-nums">
            {formatInr(Number(summary.gstAmount ?? 0) + Number(summary.rcmGst ?? 0))}
          </p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-xs text-stone-500">ITC eligible GST</p>
          <p className="text-xl font-bold tabular-nums text-emerald-800">
            {formatInr(Number(summary.itcEligibleGst ?? 0))}
          </p>
        </MfgCard>
      </div>

      <MfgCard padding="sm">
        <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-stone-800">
          <FileSpreadsheet size={16} /> Purchase lines
        </div>
        <MfgResponsiveTable className="border-0 shadow-none">
        <table className="w-full min-w-[1100px] text-xs">
          <thead>
            <tr className="border-b border-stone-200 text-left text-stone-500 uppercase tracking-wide">
              <th className="py-2 pr-2">Date</th>
              <th className="py-2 pr-2">Supplier</th>
              <th className="py-2 pr-2">Type</th>
              <th className="py-2 pr-2">Product / HSN</th>
              <th className="py-2 pr-2 text-right">Taxable</th>
              <th className="py-2 pr-2 text-right">GST%</th>
              <th className="py-2 pr-2 text-right">GST</th>
              <th className="py-2 pr-2">RCM</th>
              <th className="py-2 pr-2">ITC</th>
              <th className="py-2 pr-2">2B</th>
              <th className="py-2 pr-2">3B map</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r, i) => (
              <tr key={`${r.purchaseNo}-${i}`} className="hover:bg-stone-50/80">
                <td className="py-2 pr-2 whitespace-nowrap">{new Date(r.date).toLocaleDateString('en-IN')}</td>
                <td className="py-2 pr-2">
                  <div className="font-medium">{r.supplier ?? '—'}</div>
                  <div className="text-stone-500 font-mono">{r.supplierGstin ?? 'No GSTIN'}</div>
                </td>
                <td className="py-2 pr-2">{r.supplierType ?? '—'}</td>
                <td className="py-2 pr-2">
                  <div>{r.product}</div>
                  <div className="text-stone-500">{r.hsn ?? '—'} · {r.taxability ?? '—'}</div>
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatInr(r.taxableValue)}</td>
                <td className="py-2 pr-2 text-right tabular-nums">{r.gstRate ?? 0}%</td>
                <td className="py-2 pr-2 text-right tabular-nums">
                  {formatInr(r.gstAmount + r.rcmGst)}
                </td>
                <td className="py-2 pr-2">{r.rcm ? 'Yes' : 'No'}</td>
                <td className="py-2 pr-2">{r.itcEligible ? 'Yes' : 'No'}</td>
                <td className="py-2 pr-2">{r.gstr2bStatus}</td>
                <td className="py-2 pr-2">{r.gstr3bMapping ?? r.returnClassification ?? '—'}</td>
              </tr>
            ))}
            {!rows.length && !registerQ.isLoading ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-stone-500">
                  No purchase GST entries for selected filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        </MfgResponsiveTable>
      </MfgCard>
    </div>
  );
}
