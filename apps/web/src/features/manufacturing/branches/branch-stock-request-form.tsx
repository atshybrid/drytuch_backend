'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, Search, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import {
  type FgCatalogScope,
  useFgProductCatalog,
} from '@/features/manufacturing/branches/use-fg-product-catalog';
import { useMobileViewport } from '@/lib/use-mobile-viewport';
import { isMfgLegalEntityScopeLocked, mfgCan } from '@/lib/mfg-permissions';

type CartLine = { variantId: string; qty: number };

export function BranchStockRequestForm({ branchId }: { branchId: string }) {
  const router = useRouter();
  const mobileLayout = useMobileViewport();
  const qc = useQueryClient();
  const childCompanyLocked = isMfgLegalEntityScopeLocked();
  const canPickAllGroup = mfgCan('manufacture.manage') && !childCompanyLocked;
  const [catalogScope, setCatalogScope] = useState<FgCatalogScope>('branch-company');
  const effectiveScope: FgCatalogScope = childCompanyLocked ? 'branch-company' : catalogScope;
  const { catalog, isLoading } = useFgProductCatalog(branchId, { scope: effectiveScope });
  const [cart, setCart] = useState<CartLine[]>([]);
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState('');

  const catalogMap = useMemo(() => new Map(catalog.map((c) => [c.variantId, c])), [catalog]);

  useEffect(() => {
    setCart((lines) => lines.filter((l) => catalogMap.has(l.variantId)));
  }, [catalogMap, effectiveScope]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.sku?.toLowerCase().includes(q) ?? false),
    );
  }, [catalog, filter]);

  const cartQty = (variantId: string) => cart.find((l) => l.variantId === variantId)?.qty ?? 0;

  const setQty = (variantId: string, qty: number) => {
    if (qty <= 0) {
      setCart((rows) => rows.filter((r) => r.variantId !== variantId));
      return;
    }
    setCart((rows) => {
      const i = rows.findIndex((r) => r.variantId === variantId);
      if (i >= 0) {
        return rows.map((r, idx) => (idx === i ? { ...r, qty } : r));
      }
      return [...rows, { variantId, qty }];
    });
  };

  const addOne = (variantId: string) => setQty(variantId, cartQty(variantId) + 1);

  const totalUnits = cart.reduce((s, l) => s + l.qty, 0);

  const saveM = useMutation({
    mutationFn: () => {
      const payload = cart.map((l) => {
        const item = catalogMap.get(l.variantId);
        if (!item) throw new Error('Invalid product');
        return {
          variantId: l.variantId,
          productName: item.productName,
          variantName: item.variantName || undefined,
          quantity: l.qty,
        };
      });
      if (!payload.length) throw new Error('Add at least one product');
      return manufacturingApi.createBranchStockRequest(branchId, {
        lines: payload,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Request sent to HQ');
      setCart([]);
      setNotes('');
      qc.invalidateQueries({ queryKey: ['mfg-branch-stock-requests', branchId] });
      if (mobileLayout) {
        router.push(`/manufacturing/branches/${branchId}/stock`);
      }
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Failed'),
  });

  return (
    <div className={cn('flex flex-col gap-4', mobileLayout && 'pb-28')}>
      {!mobileLayout && (
        <div>
          <h2 className="text-lg font-bold text-stone-900">Request stock</h2>
          <p className="text-sm text-stone-500 mt-0.5">
            Outlet → company depot. Factory replenishment:{' '}
            <span className="font-semibold text-emerald-800">Trade → child → Request factory</span>.
          </p>
        </div>
      )}

      {canPickAllGroup ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCatalogScope('branch-company')}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-semibold',
              effectiveScope === 'branch-company'
                ? 'bg-emerald-800 text-white'
                : 'bg-stone-100 text-stone-700',
            )}
          >
            This company brands only
          </button>
          <button
            type="button"
            onClick={() => setCatalogScope('all-group')}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-semibold',
              effectiveScope === 'all-group'
                ? 'bg-emerald-800 text-white'
                : 'bg-stone-100 text-stone-700',
            )}
          >
            All group FG
          </button>
        </div>
      ) : (
        <p className="text-xs text-stone-500">Showing products for this branch company&apos;s brands only.</p>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search honey products…"
          className="w-full rounded-2xl border border-stone-200 bg-white py-3 pl-10 pr-4 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-stone-500 py-8 text-center">Loading catalog…</p>
      ) : !catalog.length ? (
        <p className="text-sm text-amber-800 bg-amber-50 rounded-2xl p-4">
          No products for this company&apos;s brands — check Setup → Org (branch GST company &amp; brand mapping) or ask
          HQ.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {filtered.map((item) => {
            const qty = cartQty(item.variantId);
            const inCart = qty > 0;
            return (
              <button
                key={item.variantId}
                type="button"
                onClick={() => addOne(item.variantId)}
                className={cn(
                  'relative flex flex-col items-start rounded-2xl border p-3 text-left transition active:scale-[0.98]',
                  inCart
                    ? 'border-emerald-600 bg-emerald-50 shadow-sm ring-1 ring-emerald-600/30'
                    : 'border-stone-200 bg-white hover:border-emerald-300',
                )}
              >
                {inCart ? (
                  <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-emerald-700 px-1.5 text-xs font-bold text-white">
                    {qty}
                  </span>
                ) : null}
                <span className="text-sm font-semibold text-stone-900 leading-snug pr-6 line-clamp-2">
                  {item.productName}
                </span>
                {item.variantName ? (
                  <span className="text-xs text-stone-500 mt-0.5 line-clamp-1">{item.variantName}</span>
                ) : null}
                {item.sku ? <span className="text-2xs font-mono text-stone-400 mt-1">{item.sku}</span> : null}
              </button>
            );
          })}
        </div>
      )}

      {cart.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-stone-100 bg-stone-50 px-4 py-2.5">
            <p className="text-sm font-semibold text-stone-800">
              Your request · {cart.length} item{cart.length > 1 ? 's' : ''} · {totalUnits} units
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-white text-left text-xs uppercase text-stone-500">
                  <th className="px-4 py-2 font-semibold">Product</th>
                  <th className="px-3 py-2 font-semibold text-right w-32">Qty (pcs)</th>
                  <th className="px-3 py-2 w-12" />
                </tr>
              </thead>
              <tbody>
                {cart.map((line) => {
                  const item = catalogMap.get(line.variantId);
                  if (!item) return null;
                  return (
                    <tr key={line.variantId} className="border-b border-stone-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-stone-900">{item.productName}</p>
                        {item.variantName ? (
                          <p className="text-xs text-stone-500">{item.variantName}</p>
                        ) : null}
                        {item.sku ? <p className="text-2xs font-mono text-stone-400">{item.sku}</p> : null}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setQty(line.variantId, line.qty - 1)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-700 active:bg-stone-200"
                            aria-label="Decrease"
                          >
                            <Minus size={16} />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={line.qty}
                            onChange={(e) =>
                              setQty(line.variantId, Math.max(1, parseInt(e.target.value, 10) || 1))
                            }
                            className="h-10 w-14 rounded-lg border border-stone-200 text-center text-sm font-bold tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setQty(line.variantId, line.qty + 1)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 active:bg-emerald-200"
                            aria-label="Increase"
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setQty(line.variantId, 0)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-600 active:bg-rose-50"
                          aria-label="Remove"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="p-4 space-y-3 border-t border-stone-100">
            <label className="block text-xs font-medium text-stone-500">Note for HQ (optional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Urgent — weekend exhibition"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm resize-none focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
        </section>
      )}

      <div className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] left-0 right-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur-md px-4 py-3 max-w-3xl mx-auto shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <button
          type="button"
          disabled={saveM.isPending || cart.length === 0}
          onClick={() => saveM.mutate()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-sm font-bold text-white shadow-lg disabled:opacity-50 active:bg-emerald-800"
        >
          <Send size={18} />
          {saveM.isPending ? 'Sending…' : `Submit request (${totalUnits} units)`}
        </button>
      </div>
    </div>
  );
}
