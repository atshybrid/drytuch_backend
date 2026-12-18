'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

function priorMonth() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function MobileBranchFilingPage() {
  const [month, setMonth] = useState(priorMonth());

  const summaryQ = useQuery({
    queryKey: ['mfg-gst-filing-summary', month],
    queryFn: () => manufacturingApi.branchGstFilingSummary(month),
  });

  const remindM = useMutation({
    mutationFn: () => manufacturingApi.notifyBranchGstFilingReminder({ month }),
    onSuccess: (data) => {
      if (data.sent) toast.success('Reminder sent');
      else if (data.whatsappUrl) window.open(data.whatsappUrl, '_blank');
      else toast.message(data.hint ?? 'Set reminder phone in desktop automation');
    },
  });

  const branches = (summaryQ.data?.branches ?? []) as Array<Record<string, unknown>>;
  const topHsn = summaryQ.data?.topHsn ?? [];
  const summary = summaryQ.data?.summary;

  return (
    <MobileShell title="GST filing" subtitle="Branch B2C summary" backHref="/m/manufacturing/branches">
      <div className="space-y-4 p-4">
        <label className="block text-sm">
          <span className="text-stone-600 font-medium">Return month</span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        {summaryQ.isLoading ? (
          <MfgPageLoader label="Loading…" />
        ) : (
          <>
            <div className="rounded-xl border border-stone-200 bg-white p-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-2xs text-stone-500 uppercase">Taxable</p>
                <p className="font-semibold tabular-nums">{formatInr(summary?.taxable ?? 0)}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">Tax</p>
                <p className="font-semibold tabular-nums">{formatInr(summary?.totalTax ?? 0)}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">Invoices</p>
                <p className="font-semibold">{summary?.invoiceCount ?? 0}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">Branches</p>
                <p className="font-semibold">{summary?.branchCount ?? 0}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-stone-800">By branch</p>
              {branches.length === 0 ? (
                <p className="text-sm text-stone-500">No branch sales this month.</p>
              ) : (
                branches.map((b) => (
                  <div key={String(b.branchCode)} className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm">
                    <p className="font-medium">{String(b.branchName)}</p>
                    <p className="text-xs text-stone-500">
                      {Number(b.invoiceCount ?? 0)} bills · taxable {formatInr(Number(b.taxable ?? 0))}
                    </p>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">{formatInr(Number(b.grandTotal ?? 0))}</p>
                  </div>
                ))
              )}
            </div>

            {topHsn.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-stone-800">Top HSN</p>
                {topHsn.slice(0, 6).map((h) => (
                  <div key={h.hsnCode} className="flex justify-between text-sm border-b border-stone-100 pb-1">
                    <span className="font-mono text-stone-700">{h.hsnCode}</span>
                    <span className="tabular-nums">{formatInr(h.taxable)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => remindM.mutate()}
                disabled={remindM.isPending}
                className="flex-1 rounded-lg border border-emerald-300 bg-emerald-50 py-2 text-sm font-medium text-emerald-900"
              >
                WhatsApp reminder
              </button>
              <Link
                href="/manufacturing/branches/calendar"
                className="flex-1 rounded-lg border border-stone-300 py-2 text-center text-sm font-medium text-stone-800"
              >
                Filing calendar
              </Link>
            </div>
            <p className="text-xs text-stone-500">
              Full CSV pack available on desktop under Branches → GST filing.
            </p>
            <Link
              href="/manufacturing/branches/filing"
              className="block text-center text-sm text-emerald-800 underline"
            >
              Open desktop filing pack
            </Link>
          </>
        )}
      </div>
    </MobileShell>
  );
}
