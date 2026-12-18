'use client';

import { cn } from '@/lib/utils';

export type TankLotStickerData = {
  lotNo: string;
  tankCode: string;
  tankName: string;
  totalKg: number;
  expiryDate?: string | Date | null;
  moisturePct: number | string;
  sugarBrickValue: number | string;
  roomTempC: number | string;
  sealedAt?: string | Date | null;
};

function fmtDate(d?: string | Date | null) {
  if (!d) return '—';
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return String(d);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function HoneyTankLotSticker({
  data,
  className,
  id = 'honey-tank-lot-sticker',
}: {
  data: TankLotStickerData;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={cn(
        'rounded-xl border-2 border-dashed border-amber-600 bg-white p-5 max-w-md font-mono text-sm space-y-2 shadow-sm honey-tank-lot-sticker',
        className,
      )}
    >
      <p className="font-bold text-amber-950 text-base tracking-wide">VEDIC HIVERY</p>
      <p className="text-xs text-amber-800 font-bold uppercase">Tank lot · sealed bulk honey</p>
      <hr className="border-amber-200 my-2" />
      <p className="text-xl font-bold text-stone-900">{data.lotNo}</p>
      <p className="text-sm text-stone-700">
        Tank <strong>{data.tankCode}</strong> · {data.tankName}
      </p>
      <p className="text-sm font-semibold text-amber-900">{data.totalKg.toLocaleString('en-IN')} kg honey</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 text-xs border-t border-stone-100 pt-2">
        <p className="text-stone-500">Expiry</p>
        <p className="font-semibold text-right">{fmtDate(data.expiryDate)}</p>
        <p className="text-stone-500">Moisture</p>
        <p className="font-semibold text-right">{data.moisturePct} %</p>
        <p className="text-stone-500">Sugar brick</p>
        <p className="font-semibold text-right">{data.sugarBrickValue}</p>
        <p className="text-stone-500">Room temp</p>
        <p className="font-semibold text-right">{data.roomTempC} °C</p>
      </div>
      {data.sealedAt ? (
        <p className="text-xs text-stone-500 pt-2 border-t border-stone-100">
          Sealed: {fmtDate(data.sealedAt)}
        </p>
      ) : null}
      <p className="text-2xs text-amber-900 font-semibold">
        Tank lot only — FG batch number is assigned at packing (per brand run)
      </p>
    </div>
  );
}

export const TANK_LOT_PRINT_STYLE = `
  @media print {
    body * { visibility: hidden !important; }
    .honey-tank-lot-print-target, .honey-tank-lot-print-target * { visibility: visible !important; }
    .honey-tank-lot-print-target {
      position: fixed !important;
      left: 0 !important;
      top: 0 !important;
      width: 100% !important;
      padding: 12mm !important;
    }
  }
`;

export function printTankLotSticker(elementId = 'honey-tank-lot-sticker') {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.classList.add('honey-tank-lot-print-target');
  window.print();
  requestAnimationFrame(() => el.classList.remove('honey-tank-lot-print-target'));
}
