'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';

export const CHILD_BSR_STATUS_TABS: Array<{ value: string; label: string; hint: string }> = [
  { value: 'PENDING', label: 'To review', hint: 'Approve — send from depot or raise factory order' },
  { value: 'APPROVED', label: 'In progress', hint: 'Factory inward or send to shop when depot has qty' },
  { value: 'DISPATCHED', label: 'On the way', hint: 'Outlet receives on mobile' },
  { value: 'RECEIVED', label: 'Done', hint: 'Shop stock updated' },
  { value: 'REJECTED', label: 'Rejected', hint: 'Declined' },
];

type QtySummary = {
  requestedTotal?: number;
  shippedToBranchTotal?: number;
  receivedGoodTotal?: number;
  pendingToBranch?: number;
  factoryPendingTotal?: number;
  isPartiallyReceived?: boolean;
};

type DispatchLine = {
  variantId?: string;
  productName?: string;
  variantName?: string;
  requestedQty?: number;
  quantity?: number;
  depotDispatchQty?: number;
  factoryDispatchQty?: number;
  dispatchQty?: number;
};

export function ChildOutletRequestGuide() {
  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-white p-4 shadow-sm space-y-2">
      <p className="text-sm font-semibold text-emerald-950">One request, one line of action</p>
      <p className="text-sm text-stone-700">
        <strong>Depot has stock</strong> → approve and it goes to the shop. <strong>Depot short</strong> → we raise an
        internal factory order; you <strong>confirm inward</strong> on Factory purchases, then send to the shop.
        Damage at receive is marked there — <strong>sales return</strong> is a separate screen.
      </p>
    </div>
  );
}

function QtyChip({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number | string;
  tone?: 'neutral' | 'good' | 'warn' | 'muted';
}) {
  const tones = {
    neutral: 'border-stone-200 bg-stone-50 text-stone-900',
    good: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    warn: 'border-amber-200 bg-amber-50 text-amber-950',
    muted: 'border-stone-100 bg-white text-stone-600',
  };
  return (
    <div className={cn('rounded-xl border px-3 py-2 min-w-[5.5rem]', tones[tone])}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500">{label}</p>
      <p className="text-lg font-bold tabular-nums leading-tight mt-0.5">{value}</p>
    </div>
  );
}

export function BranchStockRequestQtyStrip({
  qtySummary,
  partial,
}: {
  qtySummary?: QtySummary | null;
  partial?: boolean;
}) {
  if (!qtySummary?.requestedTotal) return null;
  const pending = Number(qtySummary.pendingToBranch ?? 0);
  const factory = Number(qtySummary.factoryPendingTotal ?? 0);
  return (
    <div className="flex flex-wrap gap-2 items-stretch">
      <QtyChip label="Requested" value={qtySummary.requestedTotal ?? 0} />
      <QtyChip label="Sent to shop" value={qtySummary.shippedToBranchTotal ?? 0} tone="good" />
      <QtyChip label="Received (good)" value={qtySummary.receivedGoodTotal ?? 0} tone="good" />
      {pending > 0 ? (
        <QtyChip label="Balance pending" value={pending} tone="warn" />
      ) : (
        <QtyChip label="Balance" value={0} tone="muted" />
      )}
      {factory > 0 ? <QtyChip label="Factory pending" value={factory} tone="warn" /> : null}
      {partial ? (
        <p className="w-full text-xs font-medium text-amber-800 rounded-lg bg-amber-50 border border-amber-100 px-2 py-1.5">
          Partial at shop — remaining qty follows after factory inward or the next depot send.
        </p>
      ) : null}
    </div>
  );
}

export function BranchStockFulfillmentTable({
  lines,
  dispatchLines,
}: {
  lines: Array<{ productName?: string; variantName?: string; quantity?: number }>;
  dispatchLines: DispatchLine[];
}) {
  const byVariant = new Map<string, DispatchLine>();
  for (const d of dispatchLines) {
    if (d.variantId) byVariant.set(d.variantId, d);
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
      <table className="w-full min-w-[540px] text-sm">
        <thead>
          <tr className="bg-stone-50 text-left text-[10px] uppercase tracking-wide text-stone-500">
            <th className="px-3 py-2 font-semibold">Product</th>
            <th className="px-3 py-2 font-semibold text-right">Asked</th>
            <th className="px-3 py-2 font-semibold text-right">Depot sent</th>
            <th className="px-3 py-2 font-semibold text-right">Factory pending</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => {
            const d = dispatchLines[i] ?? (l as DispatchLine);
            const asked = Number(d?.requestedQty ?? l.quantity ?? 0);
            const depot = Number(d?.depotDispatchQty ?? 0);
            const factory = Number(d?.factoryDispatchQty ?? 0);
            return (
              <tr key={i} className="border-t border-stone-100">
                <td className="px-3 py-2 text-stone-900">
                  <p className="font-medium">{l.productName ?? 'Product'}</p>
                  {l.variantName ? <p className="text-xs text-stone-500">{l.variantName}</p> : null}
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold">{asked}</td>
                <td className="px-3 py-2 text-right tabular-nums text-emerald-800">{depot || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums text-sky-800">{factory || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ChildFactoryOrderPanel({
  poNo,
  poStatus,
  depotLegQty,
}: {
  poNo: string;
  poStatus: string;
  /** Qty still to send from your depot (not waiting on factory) */
  depotLegQty?: number;
}) {
  const depotSend = Math.max(0, Number(depotLegQty ?? 0));
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3 space-y-3">
      <div>
        <p className="text-sm font-semibold text-stone-900">Factory filling this request</p>
        <p className="text-xs text-stone-500 mt-0.5">
          Internal order <span className="font-mono font-semibold text-stone-800">{poNo}</span> · {poStatus}
        </p>
      </div>
      <ol className="text-sm text-stone-700 space-y-1.5">
        <li className="flex gap-2">
          <span className="text-xs font-bold text-stone-400 w-4 shrink-0">1</span>
          <span>Factory posts <strong>internal sale</strong> and gate exit (their desk — not yours)</span>
        </li>
        <li className="flex gap-2">
          <span className="text-xs font-bold text-emerald-700 w-4 shrink-0">2</span>
          <span>
            You{' '}
            <Link href="/manufacturing/trade/child/purchases" className="font-semibold text-emerald-800 underline">
              confirm inward
            </Link>{' '}
            (good qty + damage if any)
          </span>
        </li>
        <li className="flex gap-2">
          <span className="text-xs font-bold text-stone-400 w-4 shrink-0">3</span>
          <span>Stock in depot → send to shop (often automatic after inward)</span>
        </li>
      </ol>
      <Link
        href="/manufacturing/trade/child/purchases"
        className="inline-flex items-center justify-center rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
      >
        Open Factory purchases
      </Link>
      {depotSend > 0 ? (
        <p className="text-xs text-stone-600 border-t border-stone-100 pt-2">
          Depot can send <strong>{depotSend}</strong> pcs now without waiting — use <strong>Send from depot</strong>{' '}
          below.
        </p>
      ) : (
        <p className="text-xs text-stone-500 border-t border-stone-100 pt-2">
          Nothing to send from depot yet — complete factory inward first.
        </p>
      )}
    </div>
  );
}

