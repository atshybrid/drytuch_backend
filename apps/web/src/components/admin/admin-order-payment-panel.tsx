'use client';

import { ExternalLink, RefreshCw } from 'lucide-react';
import { formatInr } from '@/lib/utils';
import type { StoreOrder } from '@/lib/api/types';

type RzpOrder = {
  status: string;
  amountPaid: number;
  amount: number;
};

type RzpPayment = {
  id: string;
  status: string;
  method: string;
  amount: number;
};

type Props = {
  order: StoreOrder;
  loading: boolean;
  onRefresh: () => void;
  dashboardUrl?: string;
  rzpOrder?: RzpOrder;
  payments: RzpPayment[];
};

export function AdminOrderPaymentPanel({
  order,
  loading,
  onRefresh,
  dashboardUrl,
  rzpOrder,
  payments,
}: Props) {
  return (
    <div className="rounded-2xl border border-forest/10 bg-white p-5 shadow-sm">
      <dl className="grid gap-2 text-xs">
        <div className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <dt className="text-muted">Razorpay order</dt>
          <dd className="font-mono font-medium">{order.razorpayOrderId ?? '—'}</dd>
        </div>
        <div className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <dt className="text-muted">Payment ID</dt>
          <dd className="font-mono font-medium">
            {order.razorpayPaymentId ?? order.razorpayPaymentIdMasked ?? '—'}
          </dd>
        </div>
        <div className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <dt className="text-muted">Verified</dt>
          <dd className="font-medium">{order.razorpayVerified ? 'Yes' : 'No'}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1 rounded-full border border-forest/20 bg-white px-3 py-1.5 text-xs font-semibold text-forest"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          Sync Razorpay
        </button>
        {dashboardUrl ? (
          <a
            href={dashboardUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#0C2451] px-3 py-1.5 text-xs font-semibold text-white"
          >
            Dashboard <ExternalLink size={12} />
          </a>
        ) : null}
      </div>
      {rzpOrder ? (
        <div className="mt-4 rounded-xl border border-[#0C2451]/15 bg-slate-50 p-3 text-xs">
          <p className="font-semibold text-[#0C2451]">Live Razorpay</p>
          <p className="mt-1">
            Status <strong>{rzpOrder.status}</strong> · Paid {formatInr(rzpOrder.amountPaid)} /{' '}
            {formatInr(rzpOrder.amount)}
          </p>
          {payments.length ? (
            <ul className="mt-2 space-y-1">
              {payments.map((p) => (
                <li key={p.id} className="rounded-lg bg-white px-2 py-1.5 font-mono">
                  {p.method.toUpperCase()} · {p.status} · {formatInr(p.amount)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-amber-800">No payment attempts yet</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
