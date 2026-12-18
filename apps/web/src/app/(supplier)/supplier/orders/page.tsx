'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { clearSupplierToken, getSupplierToken, supplierApi } from '@/lib/api/supplier';
import { formatInr } from '@/lib/utils';

export default function SupplierOrdersPage() {
  const router = useRouter();

  useEffect(() => {
    if (!getSupplierToken()) router.replace('/supplier/login');
  }, [router]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['supplier-orders'],
    queryFn: supplierApi.orders,
    enabled: Boolean(getSupplierToken()),
  });

  function logout() {
    clearSupplierToken();
    router.replace('/supplier/login');
  }

  const orders = data?.orders ?? [];

  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-sand p-4 pb-12">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Dropship</p>
          <h1 className="font-display text-2xl text-forest">Your orders</h1>
          <p className="mt-1 text-sm text-muted">
            Paid orders with your products — pack and handover to Delhivery pickup.
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="rounded-full border border-forest/20 px-4 py-2 text-xs font-semibold"
        >
          Logout
        </button>
      </div>

      {isLoading ? (
        <p className="text-muted">Loading…</p>
      ) : error ? (
        <p className="text-danger">Could not load orders — try login again.</p>
      ) : orders.length === 0 ? (
        <p className="rounded-2xl border border-forest/10 bg-white/70 p-6 text-muted">
          No paid orders yet for your products.
        </p>
      ) : (
        <ul className="space-y-4">
          {orders.map((o) => (
            <li
              key={o.id}
              className="rounded-2xl border border-forest/10 bg-white/80 p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-forest">{o.orderNumber}</p>
                  <p className="text-xs text-muted">
                    {new Date(o.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <span className="rounded-full bg-meadow px-2 py-0.5 text-xs font-medium capitalize">
                  {o.status.toLowerCase()}
                </span>
              </div>
              <ul className="mt-3 space-y-1 text-sm">
                {o.supplierLines.map((line, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span>
                      {line.name} ×{line.quantity}
                    </span>
                    <span className="tabular-nums text-muted">
                      {line.supplierPrice != null
                        ? `Buy ${formatInr(line.supplierPrice)}`
                        : formatInr(line.sellPrice)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-forest/10 pt-3 text-sm">
                <p>
                  <span className="text-muted">Ship to:</span> {o.customerName}
                </p>
                <p className="text-muted">{o.shipTo}</p>
                <p className="mt-1">
                  <span className="text-muted">Phone:</span> {o.customerPhone}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
