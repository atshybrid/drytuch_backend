'use client';

import { useEffect, useState } from 'react';
import { CreditCard, Loader2, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getApiUrl } from '@/lib/api/config';
import { injectPrintPreviewToolbar } from '@/lib/mfg-print-preview';
import { EmployeeIdCardPreviewFrame } from './employee-id-card-preview-frame';

type Props = {
  employeeId: string;
  employeeName: string;
  retailBranchId?: string | null;
  open: boolean;
  onClose: () => void;
};

export function EmployeeIdCardPreviewDialog({
  employeeId,
  employeeName,
  retailBranchId,
  open,
  onClose,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [html, setHtml] = useState('');
  const [layout, setLayout] = useState<string | undefined>('ID_CR80_VERTICAL');
  const [idNumber, setIdNumber] = useState<string | undefined>();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setHtml('');
    void manufacturingApi
      .hrmEmployeeIdCard(employeeId, retailBranchId ?? undefined)
      .then((data) => {
        if (cancelled) return;
        if (!data.html) throw new Error('Could not build ID card');
        setHtml(data.html);
        setLayout(data.layout ?? 'ID_CR80_VERTICAL');
        setIdNumber(
          (data as { idCardDisplayNumber?: string; employee?: { employeeCode?: string } })
            .idCardDisplayNumber ?? (data as { employee?: { employeeCode?: string } }).employee?.employeeCode,
        );
      })
      .catch((e) => {
        if (!cancelled) toast.error(e instanceof Error ? e.message : 'ID card failed');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, employeeId, retailBranchId]);

  if (!open) return null;

  const pdfUrl = `${getApiUrl()}/api/v1/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/id-card.pdf${
    retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : ''
  }`;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-stone-900/50"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-labelledby="id-card-preview-title"
        className="relative z-[81] flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-stone-200 bg-white shadow-2xl"
      >
        <header className="flex items-start gap-3 border-b border-stone-200 px-4 py-3 sm:px-5">
          <CreditCard className="mt-0.5 h-5 w-5 text-emerald-800 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 id="id-card-preview-title" className="text-base font-bold text-stone-900 truncate">
              ID card · {employeeName}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {idNumber ? (
                <>
                  Card ID <span className="font-mono font-semibold text-stone-700">{idNumber}</span>
                  {' · '}
                </>
              ) : null}
              Latest profile photo & HR data
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-auto p-4 sm:p-5 bg-stone-50">
          {loading ? (
            <div className="flex min-h-[320px] items-center justify-center gap-2 text-stone-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              Rendering card…
            </div>
          ) : (
            <EmployeeIdCardPreviewFrame html={html} layout={layout} />
          )}
        </div>

        <footer className="flex flex-wrap gap-2 border-t border-stone-200 px-4 py-3 sm:px-5">
          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            <Printer className="h-4 w-4" />
            Download PDF
          </a>
          <button
            type="button"
            onClick={() => {
              const w = window.open('', '_blank');
              if (!w) {
                toast.error('Allow pop-ups to print');
                return;
              }
              w.document.write(html ? injectPrintPreviewToolbar(html, layout) : '');
              w.document.close();
              w.focus();
            }}
            disabled={!html}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
          >
            Print preview tab
          </button>
        </footer>
      </div>
    </div>
  );
}
