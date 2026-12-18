'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, FileArchive, Mail, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { downloadCsv } from '@/lib/csv-export';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function BranchGstFilingPage() {
  const [month, setMonth] = useState(currentMonth());
  const [pack, setPack] = useState<{
    summary?: Record<string, number>;
    files?: Array<{ key: string; label: string; filename: string; csv: string }>;
    checklist?: Array<{ id: string; label: string }>;
    note?: string;
  } | null>(null);

  const loadM = useMutation({
    mutationFn: () => manufacturingApi.branchGstFilingPack(month),
    onSuccess: (data) => {
      setPack(data);
      toast.success('Filing pack generated');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed to generate pack'),
  });

  const emailM = useMutation({
    mutationFn: () => manufacturingApi.emailBranchGstFilingPack({ month }),
    onSuccess: (data) => toast.success(`Filing pack emailed to ${data.to ?? 'CA'}`),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Email failed'),
  });

  const remindM = useMutation({
    mutationFn: () => manufacturingApi.notifyBranchGstFilingReminder({ month }),
    onSuccess: (data) => {
      if (data.sent) toast.success('GST filing reminder sent via WhatsApp');
      else if (data.whatsappUrl) {
        window.open(data.whatsappUrl, '_blank');
        toast.message('Opened WhatsApp — send the pre-filled message');
      } else toast.message(data.hint ?? 'Reminder prepared');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reminder failed'),
  });

  const reconQ = useQuery({
    queryKey: ['mfg-gstr3b-recon', month],
    queryFn: () => manufacturingApi.branchGstr3bReconciliation(month),
    enabled: Boolean(pack),
  });

  const downloadAll = () => {
    if (!pack?.files?.length) return;
    for (const f of pack.files) {
      if (f.csv) downloadCsv(f.csv, f.filename);
    }
    toast.success(`Downloaded ${pack.files.length} CSV file(s)`);
  };

  return (
    <div className="space-y-6 pb-8 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="GST filing pack"
          subtitle="Branch B2C GSTR-1 slice · HSN · TDS · P&L · sales register"
        />
      </div>

      <MfgCard className="p-4 space-y-4">
        <div className="flex flex-wrap gap-3 items-end">
          <MfgField label="Return month">
            <MfgInput type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </MfgField>
          <MfgBtn disabled={loadM.isPending} onClick={() => loadM.mutate()}>
            <FileArchive size={14} className="mr-1" /> Generate pack
          </MfgBtn>
          <MfgBtn
            variant="secondary"
            disabled={emailM.isPending}
            onClick={() => emailM.mutate()}
          >
            <Mail size={14} className="mr-1" /> Email to CA
          </MfgBtn>
          <MfgBtn
            variant="secondary"
            disabled={remindM.isPending}
            onClick={() => remindM.mutate()}
          >
            <MessageCircle size={14} className="mr-1" /> WhatsApp reminder
          </MfgBtn>
          <MfgBtn
            variant="secondary"
            onClick={async () => {
              try {
                const data = await manufacturingApi.branchConsolidatedGstr1Json(month);
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `branch-gstr1-consolidated-${month}.json`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success('Consolidated GSTR-1 JSON downloaded');
              } catch (e) {
                toast.error(e instanceof ApiError ? e.message : 'Export failed');
              }
            }}
          >
            <Download size={14} className="mr-1" /> All branches JSON
          </MfgBtn>
        </div>
        <p className="text-xs text-stone-500">
          Exports consolidated branch counter sales for CA review. Merge with head office GSTR-1 before portal filing.
        </p>
      </MfgCard>

      {pack && (
        <>
          <MfgCard padding="sm" className="grid gap-2 sm:grid-cols-3 text-sm">
            <p>Branches: <strong>{pack.summary?.branchCount ?? 0}</strong></p>
            <p>Invoices: <strong>{pack.summary?.invoiceCount ?? 0}</strong></p>
            <p>Taxable: <strong>{formatInr(pack.summary?.taxable ?? 0)}</strong></p>
            <p>Tax: <strong>{formatInr(pack.summary?.totalTax ?? 0)}</strong></p>
            <p className="sm:col-span-2">Grand total: <strong>{formatInr(pack.summary?.grandTotal ?? 0)}</strong></p>
          </MfgCard>

          <MfgCard className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">CSV exports</p>
              <MfgBtn size="sm" variant="secondary" onClick={downloadAll}>
                <Download size={14} className="mr-1" /> Download all
              </MfgBtn>
            </div>
            <ul className="space-y-2">
              {(pack.files ?? []).map((f) => (
                <li key={f.key} className="flex items-center justify-between gap-2 text-sm border-b border-stone-100 pb-2">
                  <span>{f.label}</span>
                  <MfgBtn
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (f.csv) downloadCsv(f.csv, f.filename);
                    }}
                  >
                    <Download size={14} className="mr-1" /> {f.filename}
                  </MfgBtn>
                </li>
              ))}
            </ul>
          </MfgCard>

          {reconQ.data && (
            <MfgCard className="p-4 space-y-3 border-amber-100 bg-amber-50/30">
              <p className="font-semibold text-sm">GSTR-3B reconciliation hints</p>
              <div className="grid gap-2 sm:grid-cols-2 text-sm">
                <p>Branch B2C tax: <strong>{formatInr(reconQ.data.branchSales?.tax ?? 0)}</strong></p>
                <p>Table 3.1 output tax: <strong>{formatInr(reconQ.data.gstr3bTable31?.totalOutputTax ?? 0)}</strong></p>
                <p>Branch share of 3.1: <strong>{reconQ.data.branchShareOfTable31Pct ?? 0}%</strong></p>
                <p>Net payable (approx): <strong>{formatInr(reconQ.data.netTaxPayable?.total ?? 0)}</strong></p>
              </div>
              <ul className="text-sm space-y-2">
                {(reconQ.data.hints ?? []).map((h) => (
                  <li
                    key={h.id}
                    className={
                      h.severity === 'warn'
                        ? 'text-amber-900'
                        : h.severity === 'ok'
                          ? 'text-emerald-800'
                          : 'text-stone-700'
                    }
                  >
                    {h.message}
                  </li>
                ))}
              </ul>
            </MfgCard>
          )}

          <MfgCard className="p-4 space-y-2">
            <p className="font-semibold text-sm">CA filing checklist</p>
            <ul className="text-sm text-stone-700 space-y-1 list-disc pl-5">
              {(pack.checklist ?? []).map((c) => (
                <li key={c.id}>{c.label}</li>
              ))}
            </ul>
            <p className="text-2xs text-stone-500 pt-2">{pack.note}</p>
          </MfgCard>
        </>
      )}
    </div>
  );
}
