'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Factory } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { ChildFactoryPurchasesDesk } from '@/features/manufacturing/trade-depot/child-factory-purchases-desk';
import {
  MfgIntercompanyFlowStrip,
} from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgChildIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';
import {
  factoryStockTone,
  useFactoryStockByVariant,
} from '@/features/manufacturing/intercompany/use-factory-stock-by-variant';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { formatOutletLotLabel } from '@/features/manufacturing/outlet-lot-options';
import { cn } from '@/lib/utils';

type CartLine = {
  variantId: string;
  label: string;
  qty: number;
  productionBatchId?: string;
  batchLabel?: string;
};

function CreateFactoryPoPanel() {
  const qc = useQueryClient();
  const { desk } = useTradeDepotDesk();
  const entityId = desk?.legalEntity?.id ?? desk?.employee.legalEntityId;
  const [cart, setCart] = useState<CartLine[]>([]);

  const catalogQ = useQuery({
    queryKey: ['mfg-fg-catalog-child', entityId],
    enabled: Boolean(entityId),
    queryFn: async () => {
      const data = await manufacturingApi.products({
        kind: 'FINISHED_GOOD',
        legalEntityId: entityId ?? undefined,
      });
      const rows: Array<{ variantId: string; label: string }> = [];
      for (const p of (data.products ?? []) as Array<{
        name?: string;
        variants?: Array<Record<string, unknown>>;
      }>) {
        const name = String(p.name ?? 'Product');
        for (const v of (p.variants as Array<Record<string, unknown>> | undefined) ?? []) {
          const vn = String(v.variantName ?? '');
          rows.push({
            variantId: String(v.id),
            label: vn ? `${name} — ${vn}` : name,
          });
        }
      }
      return rows;
    },
  });

  const catalogVariantIds = useMemo(
    () => (catalogQ.data ?? []).map((r) => r.variantId),
    [catalogQ.data],
  );
  const {
    byVariantId: factoryStock,
    batchesByVariantId,
    isLoading: factoryStockLoading,
  } = useFactoryStockByVariant(catalogVariantIds, { enabled: catalogVariantIds.length > 0 });

  const createM = useMutation({
    mutationFn: () =>
      manufacturingApi.tradeDepotDeskCreateInterCompanyPo({
        lines: cart.map((c) => ({
          variantId: c.variantId,
          productName: c.label,
          quantity: c.qty,
        })),
        notes: [
          'Child company desk — factory replenishment',
          ...cart
            .filter((c) => c.batchLabel)
            .map((c) => `${c.label}: ${c.qty} pcs · preferred batch ${c.batchLabel}`),
        ].join('\n'),
      }),
    onSuccess: async (data) => {
      setCart([]);
      const dup = (data as { duplicate?: boolean; message?: string })?.duplicate;
      toast.success(
        dup
          ? ((data as { message?: string }).message ?? 'Same PO already exists — not duplicated')
          : 'PO sent to factory',
      );
      await qc.invalidateQueries({ queryKey: ['mfg-child-purchase-payables'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cartMap = useMemo(() => new Map(cart.map((c) => [c.variantId, c])), [cart]);

  const maxQtyForLine = (line: CartLine) => {
    const fac = factoryStock.get(line.variantId) ?? 0;
    if (!line.productionBatchId) return fac;
    const batch = (batchesByVariantId.get(line.variantId) ?? []).find(
      (b) => b.productionBatchId === line.productionBatchId,
    );
    const batchMax = batch?.quantityRemaining ?? fac;
    return Math.min(fac, batchMax);
  };

  const setQty = (variantId: string, qty: number) => {
    setCart((prev) => {
      const line = prev.find((l) => l.variantId === variantId);
      if (!line) return prev;
      const max = maxQtyForLine(line);
      let next = Math.max(0, Math.floor(qty));
      if (max > 0 && next > max) next = max;
      if (next <= 0) return prev.filter((l) => l.variantId !== variantId);
      return prev.map((l) => (l.variantId === variantId ? { ...l, qty: next } : l));
    });
  };

  const setBatch = (variantId: string, productionBatchId: string) => {
    const lots = batchesByVariantId.get(variantId) ?? [];
    const picked = lots.find((b) => b.productionBatchId === productionBatchId);
    setCart((prev) =>
      prev.map((l) => {
        if (l.variantId !== variantId) return l;
        if (!productionBatchId) {
          return { ...l, productionBatchId: undefined, batchLabel: undefined };
        }
        const batchLabel = picked ? formatOutletLotLabel(picked) : productionBatchId;
        const cap = picked ? Math.min(l.qty, picked.quantityRemaining) : l.qty;
        return {
          ...l,
          productionBatchId,
          batchLabel,
          qty: cap > 0 ? cap : 1,
        };
      }),
    );
  };

  const addLine = useCallback(
    (variantId: string, label: string) => {
      const max = factoryStock.get(variantId) ?? 0;
      if (max <= 0) {
        toast.error('No factory stock for this SKU right now');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((l) => l.variantId === variantId);
        if (existing) {
          const capped = Math.min(existing.qty + 1, max);
          return prev.map((l) => (l.variantId === variantId ? { ...l, qty: capped } : l));
        }
        const lots = batchesByVariantId.get(variantId) ?? [];
        const first = lots[0];
        return [
          ...prev,
          {
            variantId,
            label,
            qty: Math.min(1, max),
            ...(first
              ? {
                  productionBatchId: first.productionBatchId,
                  batchLabel: formatOutletLotLabel(first),
                }
              : {}),
          },
        ];
      });
    },
    [factoryStock, batchesByVariantId],
  );

  const overStockLines = cart.filter((l) => {
    const max = maxQtyForLine(l);
    return max > 0 && l.qty > max;
  });

  const missingBatch = cart.filter(
    (l) => (batchesByVariantId.get(l.variantId)?.length ?? 0) > 0 && !l.productionBatchId,
  );

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Request stock from factory"
        subtitle="Step 1 — pick SKU, qty ≤ plant factory stock. After factory bills + gate, confirm inward on Purchases (step 5)."
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing/trade/child' },
          { label: 'Purchases', href: '/manufacturing/trade/child/purchases' },
          { label: 'New PO' },
        ]}
      />
      <MfgChildIntercompanyQuickNav />
      <MfgIntercompanyFlowStrip variant="child-purchase" activeStep={1} />

      <div className="grid gap-6 lg:grid-cols-2">
        <MfgCard className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
            <Factory size={16} /> Brand catalog · factory on-hand (pcs)
          </h2>
          {factoryStockLoading ? (
            <p className="text-2xs text-stone-500">Loading plant factory stock…</p>
          ) : null}
          {catalogQ.isLoading ? (
            <p className="text-sm text-stone-600">Loading SKUs…</p>
          ) : (
            <ul className="max-h-[380px] space-y-1 overflow-y-auto">
              {(catalogQ.data ?? []).map((row) => {
                const fac = factoryStock.get(row.variantId) ?? 0;
                const tone = factoryStockTone(fac);
                return (
                <li key={row.variantId}>
                  <button
                    type="button"
                    disabled={fac <= 0}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm',
                      fac > 0 ? 'hover:bg-stone-50' : 'opacity-50 cursor-not-allowed',
                    )}
                    onClick={() => addLine(row.variantId, row.label)}
                  >
                    <span className="min-w-0">{row.label}</span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span
                        className={cn(
                          'text-xs font-bold tabular-nums',
                          tone === 'ok' && 'text-emerald-800',
                          tone === 'low' && 'text-amber-800',
                          tone === 'out' && 'text-red-700',
                        )}
                      >
                        {fac > 0 ? `${fac} at factory` : 'No factory stock'}
                      </span>
                      {tone === 'low' && fac > 0 ? (
                        <span className="text-[10px] font-semibold text-amber-900">Low stock</span>
                      ) : null}
                      <span className="text-xs font-semibold text-emerald-800">
                        {cartMap.get(row.variantId)?.qty ? `Qty ${cartMap.get(row.variantId)?.qty}` : 'Add'}
                      </span>
                    </span>
                  </button>
                </li>
              );
              })}
            </ul>
          )}
        </MfgCard>
        <MfgCard className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-stone-900">PO lines</h2>
          {cart.length === 0 ? (
            <p className="text-sm text-stone-600">Add products from the catalog.</p>
          ) : (
            <ul className="space-y-2">
              {cart.map((line) => {
                const lineMax = maxQtyForLine(line);
                const over = lineMax > 0 && line.qty > lineMax;
                return (
                <li
                  key={line.variantId}
                  className={cn(
                    'flex flex-col gap-2 rounded-lg border p-2',
                    over ? 'border-red-200 bg-red-50/80' : 'border-stone-100 bg-stone-50/80',
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-sm font-medium">{line.label}</span>
                    <span className="text-2xs text-stone-500 tabular-nums">max {maxQtyForLine(line) || '—'}</span>
                    <input
                      type="number"
                      min={1}
                      max={maxQtyForLine(line) > 0 ? maxQtyForLine(line) : undefined}
                      className="w-16 rounded-lg border border-stone-200 px-2 py-1 text-sm tabular-nums"
                      value={line.qty}
                      onChange={(e) => setQty(line.variantId, Number(e.target.value) || 0)}
                    />
                  </div>
                  {(batchesByVariantId.get(line.variantId)?.length ?? 0) > 0 ? (
                    <MfgSelect
                      value={line.productionBatchId ?? ''}
                      onChange={(e) => setBatch(line.variantId, e.target.value)}
                      className={cn(
                        'text-xs w-full',
                        !line.productionBatchId && 'border-amber-400',
                      )}
                    >
                      <option value="">Select factory FG batch…</option>
                      {(batchesByVariantId.get(line.variantId) ?? []).map((lot) => (
                        <option key={lot.productionBatchId} value={lot.productionBatchId}>
                          {formatOutletLotLabel(lot)}
                        </option>
                      ))}
                    </MfgSelect>
                  ) : (
                    <p className="text-2xs text-stone-500">No released batch at plant — qty only.</p>
                  )}
                </li>
              );
              })}
            </ul>
          )}
          {overStockLines.length > 0 ? (
            <p className="text-xs text-red-800">Reduce qty to factory on-hand before sending.</p>
          ) : null}
          {missingBatch.length > 0 ? (
            <p className="text-xs text-amber-900">Pick a factory batch for each line with released lots.</p>
          ) : null}
          <MfgBtn
            disabled={
              !cart.length ||
              createM.isPending ||
              overStockLines.length > 0 ||
              missingBatch.length > 0
            }
            onClick={() => createM.mutate()}
          >
            {createM.isPending ? 'Sending…' : 'Send PO to factory'}
          </MfgBtn>
          <Link href="/manufacturing/trade/child/purchases" className="text-sm font-semibold text-emerald-800 underline">
            ← Back to purchases
          </Link>
        </MfgCard>
      </div>
    </div>
  );
}

function PurchasesPageInner() {
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') === 'create' ? 'create' : 'list';
  const { loading, error, desk, refresh } = useTradeDepotDesk();

  if (loading && !desk) return <MfgLoadingPanel label="Loading…" />;
  if (error && !desk) {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-8">
        <MfgPageHeader title="Purchases from factory" subtitle="Could not load child company desk." />
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-stone-800">{error}</p>
        <MfgBtn variant="secondary" onClick={() => void refresh()}>Retry</MfgBtn>
      </div>
    );
  }
  if (tab === 'create') return <CreateFactoryPoPanel />;
  return <ChildFactoryPurchasesDesk />;
}

export default function ChildCompanyPurchasesPage() {
  return (
    <Suspense fallback={<MfgLoadingPanel label="Loading purchases…" />}>
      <PurchasesPageInner />
    </Suspense>
  );
}
