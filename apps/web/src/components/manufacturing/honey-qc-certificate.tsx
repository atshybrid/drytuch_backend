'use client';

import { cn } from '@/lib/utils';

export type QcCertificateData = {
  canNo: string;
  barcode: string;
  honeyType?: string | null;
  moisturePct: number | string;
  sugarBrickValue: number | string;
  roomTempC: number | string;
  qcDate?: string;
  updatedAt?: string;
  status?: string;
  netWeightKg?: number | string;
};

export function HoneyQcCertificate({
  data,
  className,
  id = 'honey-qc-certificate',
}: {
  data: QcCertificateData;
  className?: string;
  id?: string;
}) {
  const status = data.status ?? 'QC PASSED';
  const qcWhen = data.qcDate ? String(data.qcDate).slice(0, 16).replace('T', ' ') : '—';

  return (
    <div
      id={id}
      className={cn(
        'rounded-xl border-2 border-dashed border-emerald-500 bg-white p-5 max-w-md font-mono text-sm space-y-1.5 shadow-sm honey-qc-certificate',
        className,
      )}
    >
      <p className="font-bold text-emerald-900 text-base tracking-wide">VEDIC HIVERY</p>
      <p className="text-xs text-emerald-700 font-bold uppercase">Quality release certificate · {status}</p>
      <hr className="border-emerald-200 my-2" />
      <p className="text-lg font-bold text-stone-900">{data.canNo}</p>
      <p className="text-base font-bold tracking-wider text-emerald-900">{data.barcode}</p>
      <p className="text-2xs text-stone-400 uppercase">EAN-13</p>
      {data.honeyType ? <p className="text-stone-700">{data.honeyType}</p> : null}
      {data.netWeightKg != null ? (
        <p className="text-xs text-stone-600">Net honey: <strong>{data.netWeightKg} kg</strong></p>
      ) : null}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 text-xs border-t border-stone-100 pt-2">
        <p className="text-stone-500">Moisture</p>
        <p className="font-semibold text-right">{data.moisturePct} %</p>
        <p className="text-stone-500">Sugar brick</p>
        <p className="font-semibold text-right">{data.sugarBrickValue}</p>
        <p className="text-stone-500">Room temp</p>
        <p className="font-semibold text-right">{data.roomTempC} °C</p>
      </div>
      <p className="text-xs text-stone-500 mt-3 pt-2 border-t border-stone-100">
        QC: {qcWhen}
        {data.updatedAt ? ` · Updated ${String(data.updatedAt).slice(0, 16).replace('T', ' ')}` : ''}
      </p>
      <p className="text-2xs text-emerald-800 font-semibold mt-1">Approved for processing / stock</p>
    </div>
  );
}

export const QC_CERTIFICATE_PRINT_STYLE = `
  @media print {
    body * { visibility: hidden !important; }
    .honey-qc-print-target, .honey-qc-print-target * { visibility: visible !important; }
    .honey-qc-print-target {
      position: fixed !important;
      left: 0 !important;
      top: 0 !important;
      width: 100% !important;
      padding: 12mm !important;
    }
    .honey-can-sticker-print, .honey-can-sticker-print * { visibility: visible !important; }
    .honey-can-sticker-print {
      position: fixed !important;
      left: 0 !important;
      top: 0 !important;
      padding: 12mm !important;
    }
  }
`;

export function printQcCertificate(elementId = 'honey-qc-certificate') {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.classList.add('honey-qc-print-target');
  window.print();
  requestAnimationFrame(() => el.classList.remove('honey-qc-print-target'));
}
