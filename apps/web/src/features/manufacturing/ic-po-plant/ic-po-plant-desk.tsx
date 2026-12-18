'use client';

import Link from 'next/link';
import { ArrowRight, ExternalLink, QrCode, Receipt } from 'lucide-react';
import {
  icPoInternalSaleHref,
  type IcPoWorkflowRef,
} from '@/features/manufacturing/ic-po-plant-workflow';
import { MfgBtn, MfgCard, MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';
import {
  buildIcPoPlantWorkflow,
  formatIcPoMoney,
  type IcPoPlantOrder,
} from './ic-po-plant-model';
import { IcPoPlantProgressBar, IcPoPlantStepper } from './ic-po-plant-stepper';

export function IcPoPlantLineTable({ po }: { po: IcPoPlantOrder }) {
  const wf = buildIcPoPlantWorkflow(po);
  const lines = po.lines ?? [];

  if (!lines.length) {
    return (
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
        No line items on this PO.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full min-w-[560px] text-sm border-collapse">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-stone-500 border-b border-stone-200">
            <th className="py-2 px-2 font-semibold">Product</th>
            <th className="py-2 px-2 font-semibold text-right w-16">Order</th>
            <th className="py-2 px-2 font-semibold text-right w-16">Billed</th>
            <th className="py-2 px-2 font-semibold text-right w-16">Sent</th>
            <th className="py-2 px-2 font-semibold text-right w-16">Inward</th>
            <th className="py-2 px-2 font-semibold text-right w-20">Rate</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.variantId ?? `${l.productName}-${i}`} className="border-b border-stone-50">
              <td className="py-2.5 px-2 font-medium text-stone-800">{l.productName}</td>
              <td className="py-2.5 px-2 text-right tabular-nums">{l.quantityOrdered}</td>
              <td className="py-2.5 px-2 text-right tabular-nums text-amber-900">
                {l.quantityPlantBilled ?? 0}
              </td>
              <td className="py-2.5 px-2 text-right tabular-nums text-sky-900">
                {l.quantityPlantDispatched ?? 0}
              </td>
              <td className="py-2.5 px-2 text-right tabular-nums text-emerald-800">
                {l.quantityReceived}
              </td>
              <td className="py-2.5 px-2 text-right tabular-nums text-stone-600">
                {l.rate > 0 ? formatIcPoMoney(l.rate) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="text-xs font-semibold text-stone-700 bg-stone-50/90">
            <td className="py-2 px-2">Total units</td>
            <td className="py-2 px-2 text-right tabular-nums">{wf.orderedUnits}</td>
            <td className="py-2 px-2 text-right tabular-nums">{wf.billedUnits}</td>
            <td className="py-2 px-2 text-right tabular-nums">{wf.dispatchedUnits}</td>
            <td className="py-2 px-2 text-right tabular-nums">{wf.inwardUnits}</td>
            <td className="py-2 px-2 text-right tabular-nums">
              {wf.hasZeroRates ? 'On bill' : formatIcPoMoney(wf.value)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function IcPoPlantActionPanel({
  po,
  workflowRef,
  buyerName,
  deliverTo,
}: {
  po: IcPoPlantOrder;
  workflowRef: IcPoWorkflowRef;
  buyerName: string;
  deliverTo?: string;
}) {
  const wf = buildIcPoPlantWorkflow(po);
  const transfer = po.linkedTransfer;

  return (
    <div className="space-y-4">
      <IcPoPlantStepper stage={wf.stage} />

      <MfgCard className="border-emerald-200/60 bg-linear-to-br from-white to-emerald-50/20">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">Next action</p>
            <p className="text-lg font-bold text-stone-900 mt-0.5">{wf.queueLabel}</p>
            <p className="text-sm text-stone-600 mt-1">
              <span className="font-medium">{buyerName}</span>
              {deliverTo ? ` → ${deliverTo}` : ''}
            </p>
          </div>
          <div className="text-right text-sm tabular-nums text-stone-600">
            <p>{wf.inwardUnits} / {wf.orderedUnits} units inward</p>
            <IcPoPlantProgressBar pct={wf.progressPct} className="mt-2 w-36 ml-auto" />
          </div>
        </div>

        {wf.plantAction === 'bill' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-3">
            <p className="text-sm text-amber-950">
              Post an <strong>internal sale</strong> to the child company. This is the GST invoice and
              reduces factory stock. Rates can be entered here if the PO had ₹0.
            </p>
            <Link href={icPoInternalSaleHref(workflowRef)}>
              <MfgBtn className="w-full sm:w-auto">
                <Receipt size={16} className="mr-2" />
                Convert to internal sale
              </MfgBtn>
            </Link>
          </div>
        ) : null}

        {wf.stage === 'dispatch' && wf.plantAction !== 'bill' ? (
          <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 space-y-3">
            <p className="text-sm text-sky-950">
              Bill is posted — approve <strong>gate exit</strong> for this load. Delivery to the child depot
              is created automatically (no Stock transfers screen).
            </p>
            {po.plantBillNo ? (
              <p className="text-xs text-sky-900/80">
                Linked bill: <span className="font-mono font-semibold">{po.plantBillNo}</span>
              </p>
            ) : null}
            {transfer ? (
              <p className="text-xs text-sky-900/80">
                Delivery: <span className="font-mono font-semibold">{transfer.transferNo}</span> ·{' '}
                <MfgStatusChip status={transfer.status} />
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Link href="/manufacturing/gate">
                <MfgBtn className="w-full sm:w-auto">
                  <QrCode size={16} className="mr-2" />
                  Open gate pass
                </MfgBtn>
              </Link>
              <Link href="/manufacturing/sales/internal">
                <MfgBtn variant="secondary" className="w-full sm:w-auto">
                  Child bills desk
                </MfgBtn>
              </Link>
            </div>
          </div>
        ) : null}

        {wf.stage === 'inward' ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2">
            <p className="text-sm text-stone-800">
              Plant work is done for this shipment. The child depot must <strong>record inward</strong> on
              mobile (Purchase → factory PO) with qty and damage.
            </p>
            {transfer ? (
              <p className="text-xs text-stone-600">
                Transfer <span className="font-mono font-semibold">{transfer.transferNo}</span> ·{' '}
                <MfgStatusChip status={transfer.status} />
              </p>
            ) : null}
          </div>
        ) : null}

        {wf.stage === 'done' ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950">
            All ordered quantity is inward at the child depot. This PO is complete.
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-stone-100">
          {po.plantBillNo ? (
            <Link href="/manufacturing/sales">
              <MfgBtn size="sm" variant="ghost">
                <ExternalLink size={14} className="mr-1" />
                Sales · {po.plantBillNo}
              </MfgBtn>
            </Link>
          ) : null}
          {wf.plantAction !== 'bill' ? (
            <Link href={icPoInternalSaleHref(workflowRef)}>
              <MfgBtn size="sm" variant="ghost">Internal sale</MfgBtn>
            </Link>
          ) : null}
        </div>
      </MfgCard>
    </div>
  );
}

export function IcPoPlantQueueCard({
  po,
  buyerName,
  deliverTo,
  workflowRef,
}: {
  po: IcPoPlantOrder;
  buyerName: string;
  deliverTo?: string;
  workflowRef: IcPoWorkflowRef;
}) {
  const wf = buildIcPoPlantWorkflow(po);
  const href = `/manufacturing/trade/internal-orders/${po.id}`;

  return (
    <Link href={href} className="block group">
      <MfgCard
        padding="sm"
        className={cn(
          'transition-shadow hover:shadow-md border-l-4',
          wf.plantAction ? 'border-l-amber-500' : wf.stage === 'done' ? 'border-l-stone-300' : 'border-l-emerald-600',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-bold text-stone-900 group-hover:text-emerald-900">
                {po.poNo}
              </p>
              <MfgStatusChip status={po.status} />
            </div>
            <p className="text-sm text-stone-600 mt-0.5">{buyerName}</p>
            <p className="text-xs text-stone-500 truncate">
              {po.orderDate ? String(po.orderDate).slice(0, 10) : '—'}
              {deliverTo ? ` · ${deliverTo}` : ''}
            </p>
          </div>
          <div className="text-right shrink-0">
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
                wf.plantAction === 'bill' && 'bg-amber-100 text-amber-950',
                wf.stage === 'dispatch' && 'bg-sky-100 text-sky-950',
                wf.stage === 'inward' && 'bg-stone-200 text-stone-800',
                wf.stage === 'done' && 'bg-emerald-100 text-emerald-900',
                !wf.plantAction && wf.stage === 'po' && 'bg-stone-100 text-stone-700',
              )}
            >
              {wf.queueLabel}
            </span>
            <p className="text-sm font-semibold text-stone-900 mt-2 tabular-nums">
              {wf.hasZeroRates ? 'Rate on bill' : formatIcPoMoney(wf.value)}
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex justify-between text-[11px] text-stone-500 tabular-nums">
            <span>Bill {wf.billedUnits}</span>
            <span>Sent {wf.dispatchedUnits}</span>
            <span>Inward {wf.inwardUnits}</span>
            <span>Order {wf.orderedUnits}</span>
          </div>
          <IcPoPlantProgressBar pct={wf.progressPct} />
        </div>

        <p className="mt-3 text-xs font-medium text-emerald-800 flex items-center gap-1 group-hover:underline">
          Open fulfilment desk
          <ArrowRight size={14} />
        </p>
      </MfgCard>
    </Link>
  );
}
