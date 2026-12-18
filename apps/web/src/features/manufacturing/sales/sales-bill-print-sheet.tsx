'use client';

import { useState } from 'react';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { fetchAndShowPrintPreview, openPrintPreviewWindow } from '@/lib/mfg-print-preview';
import { cn } from '@/lib/utils';

const LAYOUT_OPTS = [
  { id: 'A4_PORTRAIT', label: 'A4 portrait' },
  { id: 'A4_LANDSCAPE', label: 'A4 landscape' },
  { id: 'A5_PORTRAIT', label: 'A5 portrait' },
  { id: 'A5_LANDSCAPE', label: 'A5 landscape' },
];

type Props = {
  billId: string;
  hasGst: boolean;
  layouts: { supply: string; gst: string; gate: string };
  onIssueGst?: () => void;
  issueGstPending?: boolean;
};

export function SalesBillPrintSheet({
  billId,
  hasGst,
  layouts,
  onIssueGst,
  issueGstPending,
}: Props) {
  const [open, setOpen] = useState(false);
  const [printType, setPrintType] = useState<'supply' | 'gst' | 'gate' | null>(null);

  const openPrint = (type: 'supply' | 'gst' | 'gate', layout: string) => {
    setOpen(false);
    setPrintType(null);
    const titles = { supply: 'Supply bill', gst: 'GST tax invoice', gate: 'Gate pass' };
    const previewWin = openPrintPreviewWindow(titles[type]);
    if (!previewWin) {
      toast.error('Allow popups in browser to open print preview');
      return;
    }
    const fetchHtml = () =>
      type === 'supply'
        ? manufacturingApi.printSupplyBill(billId, layout)
        : type === 'gst'
          ? manufacturingApi.printGstBill(billId, layout)
          : manufacturingApi.printGatePassForBill(billId, layout);
    fetchAndShowPrintPreview(previewWin, fetchHtml, titles[type]).then((ok) => {
      if (!ok) toast.error('Could not load print preview');
    });
  };

  const layoutLabel = (key: string) => key.replace('_', ' ').toLowerCase();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-800 active:scale-[0.98]"
      >
        <FileText size={13} />
        Print
      </button>

      <MobileBottomSheet open={open} onClose={() => { setOpen(false); setPrintType(null); }} title="Print documents">
        <div className="space-y-3 pb-2">
          {printType ? (
            <>
              <p className="text-sm font-semibold text-stone-700 capitalize">{printType} bill</p>
              <button
                type="button"
                onClick={() => openPrint(printType, layouts[printType])}
                className="flex w-full min-h-11 items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-semibold text-emerald-900"
              >
                Default layout
                <span className="text-xs font-normal text-emerald-700">{layoutLabel(layouts[printType])}</span>
              </button>
              <p className="text-2xs font-bold uppercase tracking-wider text-stone-400">Other layouts</p>
              {LAYOUT_OPTS.filter((l) => l.id !== layouts[printType]).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => openPrint(printType, l.id)}
                  className="flex w-full min-h-11 items-center rounded-xl border border-stone-200 px-4 text-sm font-medium text-stone-800"
                >
                  {l.label}
                </button>
              ))}
              <button type="button" onClick={() => setPrintType(null)} className="text-sm font-semibold text-stone-500">
                ← Back
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setPrintType('supply')}
                className="flex w-full min-h-12 items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 text-left shadow-sm active:scale-[0.99]"
              >
                <FileText size={18} className="text-emerald-700" />
                <div>
                  <p className="text-sm font-semibold text-stone-900">Supply bill</p>
                  <p className="text-2xs text-stone-500">{layoutLabel(layouts.supply)}</p>
                </div>
              </button>
              {hasGst ? (
                <button
                  type="button"
                  onClick={() => setPrintType('gst')}
                  className="flex w-full min-h-12 items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 text-left shadow-sm active:scale-[0.99]"
                >
                  <FileText size={18} className="text-violet-700" />
                  <div>
                    <p className="text-sm font-semibold text-stone-900">GST tax invoice</p>
                    <p className="text-2xs text-stone-500">{layoutLabel(layouts.gst)}</p>
                  </div>
                </button>
              ) : onIssueGst ? (
                <button
                  type="button"
                  onClick={() => { setOpen(false); onIssueGst(); }}
                  disabled={issueGstPending}
                  className={cn(
                    'flex w-full min-h-12 items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 text-left',
                    issueGstPending && 'opacity-60',
                  )}
                >
                  <FileText size={18} className="text-violet-700" />
                  <div>
                    <p className="text-sm font-semibold text-violet-900">Issue GST invoice</p>
                    <p className="text-2xs text-violet-700">On credit account</p>
                  </div>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPrintType('gate')}
                className="flex w-full min-h-12 items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 text-left shadow-sm active:scale-[0.99]"
              >
                <FileText size={18} className="text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-stone-900">Gate pass</p>
                  <p className="text-2xs text-stone-500">{layoutLabel(layouts.gate)}</p>
                </div>
              </button>
            </>
          )}
        </div>
      </MobileBottomSheet>
    </>
  );
}
