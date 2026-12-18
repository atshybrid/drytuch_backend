'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronDown, Package, Plus, Search } from 'lucide-react';
import {
  daysUntilExpiry,
  formatExpiryCountdown,
  formatExpiryDateLabel,
  isExpiryUrgent,
  minDaysUntilExpiry,
  STOCK_EXPIRY_WARN_DAYS,
} from '@/features/manufacturing/stock-expiry';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import { BranchStockInboundSection } from '@/features/manufacturing/branches/branch-stock-inbound-section';

type StockItem = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string | null;
  quantity: number;
  outletQuantity?: number;
  factoryQuantity?: number;
  unitCost: number;
  lowStock: boolean;
  imageUrl?: string | null;
  lotNo?: string | null;
  expiryDate?: string | null;
  outletLots?: Array<{
    productionBatchId: string;
    lotNo: string;
    batchNo?: string | null;
    expiryDate?: string | null;
    quantityRemaining: number;
  }>;
};

type StockFilter = 'all' | 'low' | 'out';

function stockStatus(item: StockItem, threshold: number) {
  const counter = item.outletQuantity ?? item.quantity;
  if (counter <= 0) return 'out' as const;
  if (item.lowStock) return 'low' as const;
  return 'ok' as const;
}

function BranchStockInventoryCard({
  item,
  threshold,
  expanded,
  onToggle,
}: {
  item: StockItem;
  threshold: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const counter = item.outletQuantity ?? item.quantity;
  const factory = item.factoryQuantity ?? 0;
  const status = stockStatus(item, threshold);
  const value = counter * item.unitCost;

  const statusLabel =
    status === 'out' ? 'Out at counter' : status === 'low' ? `Low · below ${threshold}` : 'In stock';
  const lots = (item.outletLots ?? []).filter((l) => l.quantityRemaining > 0);
  const nearestExpiryDays = minDaysUntilExpiry([
    ...lots.map((l) => l.expiryDate),
    item.expiryDate,
  ]);
  const expiryUrgent = status !== 'out' && isExpiryUrgent(nearestExpiryDays);

  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'w-full text-left rounded-2xl border bg-white shadow-sm transition-shadow active:shadow-md',
        status === 'out' && 'border-stone-200 bg-stone-50/80',
        expiryUrgent && 'border-rose-300 bg-rose-50/70',
        !expiryUrgent && status === 'low' && 'border-rose-200 bg-rose-50/40',
        status === 'ok' && !expiryUrgent && 'border-stone-200',
      )}
    >
      <div className="flex gap-3 p-3.5">
        <div
          className={cn(
            'flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1',
            status === 'ok' ? 'bg-emerald-50 ring-emerald-100' : 'bg-white ring-stone-200',
          )}
        >
          {item.imageUrl ? (
            <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <Package size={26} className="text-stone-400" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <p className="flex-1 text-sm font-semibold leading-snug text-stone-900 line-clamp-2">
              {item.productName}
              {item.variantName ? (
                <span className="font-normal text-stone-600"> · {item.variantName}</span>
              ) : null}
            </p>
            <ChevronDown
              size={18}
              className={cn('shrink-0 text-stone-400 transition-transform', expanded && 'rotate-180')}
              aria-hidden
            />
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xs font-medium uppercase tracking-wide text-stone-500">Counter</p>
              <p
                className={cn(
                  'text-2xl font-bold tabular-nums leading-none',
                  status === 'ok' ? 'text-emerald-900' : 'text-rose-800',
                )}
              >
                {counter}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums text-stone-800">{formatInr(value)}</p>
              <span
                className={cn(
                  'mt-1 inline-block rounded-full px-2 py-0.5 text-2xs font-bold uppercase',
                  status === 'out' && 'bg-stone-200 text-stone-700',
                  expiryUrgent && nearestExpiryDays !== null && 'bg-red-200 text-red-900',
                  !expiryUrgent && status === 'low' && 'bg-rose-100 text-rose-800',
                  status === 'ok' && !expiryUrgent && 'bg-emerald-100 text-emerald-800',
                )}
              >
                {expiryUrgent && nearestExpiryDays !== null
                  ? nearestExpiryDays < 0
                    ? 'Expired'
                    : `Exp ${nearestExpiryDays}d`
                  : statusLabel}
              </span>
            </div>
          </div>
          {expiryUrgent && nearestExpiryDays !== null && !expanded ? (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-100/80 px-2.5 py-2 text-left">
              <AlertTriangle size={14} className="shrink-0 text-rose-700 mt-0.5" />
              <p className="text-2xs font-semibold text-rose-900 leading-snug">
                {formatExpiryCountdown(nearestExpiryDays)} — below {STOCK_EXPIRY_WARN_DAYS} days
              </p>
            </div>
          ) : null}
        </div>
      </div>
      {expanded ? (
        <div className="border-t border-stone-100 px-3.5 py-2.5 text-xs text-stone-600 space-y-1">
          {item.sku ? (
            <p>
              <span className="font-medium text-stone-500">SKU </span>
              <span className="font-mono">{item.sku}</span>
            </p>
          ) : null}
          {factory > 0 ? (
            <p>
              <span className="font-medium text-stone-500">Factory (all plants) </span>
              {factory} units
            </p>
          ) : null}
          <p>
            <span className="font-medium text-stone-500">Branch total </span>
            {item.quantity} units · {formatInr(item.quantity * item.unitCost)} at cost
          </p>
          {lots.length ? (
            <div className="pt-1 space-y-1.5">
              <p className="text-2xs font-bold uppercase tracking-wide text-stone-500">Lot-wise qty</p>
              <ul className="space-y-1">
                {lots.map((lot) => {
                  const lotDays = daysUntilExpiry(lot.expiryDate);
                  const lotUrgent = isExpiryUrgent(lotDays);
                  return (
                    <li
                      key={lot.productionBatchId}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-lg px-2 py-1.5',
                        lotUrgent ? 'bg-rose-100/90 border border-rose-200' : 'bg-stone-50',
                      )}
                    >
                      <span className="min-w-0">
                        <span
                          className={cn(
                            'block truncate font-medium',
                            lotUrgent ? 'text-rose-900' : 'text-stone-800',
                          )}
                        >
                          Batch {lot.batchNo ?? lot.lotNo}
                          {lot.expiryDate ? ` · Exp ${formatExpiryDateLabel(lot.expiryDate)}` : ''}
                        </span>
                        {lotDays !== null ? (
                          <span
                            className={cn(
                              'block text-2xs font-semibold mt-0.5',
                              lotUrgent ? 'text-red-800' : 'text-emerald-800',
                            )}
                          >
                            {formatExpiryCountdown(lotDays)}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 tabular-nums font-bold',
                          lotUrgent ? 'text-red-900' : 'text-emerald-800',
                        )}
                      >
                        {lot.quantityRemaining}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : item.lotNo ? (
            <p>
              <span className="font-medium text-stone-500">Lot </span>
              {item.lotNo}
              {item.expiryDate ? ` · exp ${String(item.expiryDate).slice(0, 10)}` : ''}
              <span className="font-semibold text-emerald-800"> · {counter} pcs</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </button>
  );
}

export function BranchStockMobile({ branchId }: { branchId: string }) {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const stockQ = useQuery({
    queryKey: ['mfg-branch-stock', branchId],
    queryFn: () => manufacturingApi.branchStock(branchId),
  });

  const data = stockQ.data;
  const branchWhId = (data?.branch as { warehouseId?: string | null } | undefined)?.warehouseId;
  const items = (data?.items ?? []) as StockItem[];
  const threshold = Number(data?.lowStockThreshold ?? 10);
  const summary = data?.summary as Record<string, number> | undefined;

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const i of items) {
      const s = stockStatus(i, threshold);
      if (s === 'low') low += 1;
      if (s === 'out') out += 1;
    }
    return { all: items.length, low, out };
  }, [items, threshold]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      const s = stockStatus(i, threshold);
      if (filter === 'low' && s !== 'low') return false;
      if (filter === 'out' && s !== 'out') return false;
      if (!q) return true;
      return (
        i.productName.toLowerCase().includes(q) ||
        i.variantName.toLowerCase().includes(q) ||
        (i.sku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, filter, search, threshold]);

  const lowItems = items.filter((i) => i.lowStock);

  if (stockQ.isLoading) return <MfgLoadingPanel label="Loading stock…" />;

  const counterTotal = Math.round(summary?.outletTotalQuantity ?? summary?.totalQuantity ?? 0);

  return (
    <div className="flex flex-col gap-4 pb-24">
      <BranchStockInboundSection branchId={branchId} warehouseId={branchWhId} />

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white px-4 py-3">
          <p className="text-2xs font-semibold uppercase tracking-wide text-emerald-800/80">At counter</p>
          <p className="text-2xl font-bold tabular-nums text-emerald-950">{counterTotal}</p>
          <p className="text-2xs text-stone-500">units sellable now</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <p className="text-2xs font-semibold uppercase tracking-wide text-stone-500">Stock value</p>
          <p className="text-xl font-bold tabular-nums text-stone-900">{formatInr(summary?.totalValue ?? 0)}</p>
          <p className="text-2xs text-stone-500">{items.length} SKU{items.length === 1 ? '' : 's'}</p>
        </div>
      </div>

      {lowItems.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2">
          <AlertTriangle size={18} className="text-amber-700 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-900">
            {lowItems.length} SKU{lowItems.length > 1 ? 's' : ''} below {threshold} units — request from HQ
          </p>
        </div>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name, SKU, variant…"
          className="w-full rounded-2xl border-0 bg-white py-3.5 pl-11 pr-4 text-sm shadow-sm ring-1 ring-stone-200 focus:ring-2 focus:ring-emerald-600/30 outline-none"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
        {(
          [
            { id: 'all' as const, label: 'All', count: counts.all },
            { id: 'low' as const, label: 'Low', count: counts.low },
            { id: 'out' as const, label: 'Out', count: counts.out },
          ] as const
        ).map((pill) => {
          const active = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition-colors',
                active
                  ? 'bg-emerald-800 text-white ring-emerald-800'
                  : 'bg-white text-stone-700 ring-stone-200',
              )}
            >
              {pill.label}
              <span className={cn('ml-1 tabular-nums', active ? 'text-emerald-100' : 'text-stone-400')}>
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {!items.length ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <Package size={32} className="mx-auto text-stone-400 mb-2" />
          <p className="text-sm text-stone-600">No stock in branch warehouse</p>
          <p className="text-xs text-stone-500 mt-1">Tap + to request from HQ</p>
        </div>
      ) : !filtered.length ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
          No matches for this filter
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {filtered.map((item) => (
            <li key={item.variantId}>
              <BranchStockInventoryCard
                item={item}
                threshold={threshold}
                expanded={expandedId === item.variantId}
                onToggle={() =>
                  setExpandedId((id) => (id === item.variantId ? null : item.variantId))
                }
              />
            </li>
          ))}
        </ul>
      )}

      <Link
        href={`/manufacturing/branches/${branchId}/stock-request`}
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-white shadow-lg shadow-emerald-900/30 active:scale-95"
        aria-label="New stock request"
      >
        <Plus size={26} strokeWidth={2.5} />
      </Link>
    </div>
  );
}
