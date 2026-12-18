'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Fragment, Suspense, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { MfgDeskKpiRow } from '@/components/manufacturing/mfg-desk-ui';
import { ChevronDown, ChevronRight } from 'lucide-react';

type DepotStockRow = {
  variantId: string;
  productName: string;
  variantName?: string | null;
  sku?: string;
  quantity: number;
  batches?: Array<{
    productionBatchId: string;
    batchNo: string;
    lotNo?: string | null;
    expiryDate?: string | null;
    quantityRemaining: number;
  }>;
};

function ChildCompanyStockPageInner() {
  const searchParams = useSearchParams();
  const branchParam = searchParams.get('branch');
  const [view, setView] = useState<'depot' | 'outlets'>(branchParam ? 'outlets' : 'depot');
  const [selectedBranch, setSelectedBranch] = useState<string | null>(branchParam);

  useEffect(() => {
    if (branchParam) {
      setSelectedBranch(branchParam);
      setView('outlets');
    }
  }, [branchParam]);

  const overviewQ = useQuery({
    queryKey: ['mfg-child-stock-overview'],
    queryFn: () => manufacturingApi.tradeDepotDeskBranchStockOverview(),
  });

  const depotStockQ = useQuery({
    queryKey: ['mfg-trade-depot-stock'],
    queryFn: () => manufacturingApi.tradeDepotDeskStock(),
    enabled: view === 'depot',
  });

  const damagesQ = useQuery({
    queryKey: ['mfg-child-stock-damages'],
    queryFn: () => manufacturingApi.tradeDepotDeskStockDamages(),
  });

  const outletStockQ = useQuery({
    queryKey: ['mfg-child-outlet-stock', selectedBranch],
    queryFn: () => manufacturingApi.tradeDepotDeskOutletStock(selectedBranch!),
    enabled: Boolean(selectedBranch),
  });

  const overview = overviewQ.data;
  const depotItems = (depotStockQ.data?.items ?? []) as DepotStockRow[];
  const [openVariant, setOpenVariant] = useState<string | null>(null);
  const outletItems = (outletStockQ.data?.items ?? []) as Array<{
    productName?: string;
    sku?: string;
    quantity?: number;
  }>;
  const damages = damagesQ.data as {
    depot?: { lines?: Array<{ entryDate: string; productName: string; damageQty: number }> };
    outletLedgerDamages?: Array<{ branchName: string; productName: string; damageQty: number }>;
    outletClaims?: unknown[];
  };

  if (overviewQ.isLoading && !overview) return <MfgLoadingPanel label="Loading stock…" />;

  const branches = overview?.branches ?? [];

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Stock ledger"
        subtitle="Company depot + every outlet godown under this GST company only"
      />

      <MfgDeskKpiRow
        items={[
          {
            label: 'Depot SKUs',
            value: overview?.depot?.skuCount ?? 0,
            hint: overview?.depot?.code,
          },
          {
            label: 'Depot units',
            value: Math.round(overview?.depot?.totalQty ?? 0),
          },
          {
            label: 'Outlets',
            value: overview?.totals?.outlets ?? 0,
          },
          {
            label: 'Outlets with stock',
            value: overview?.totals?.outletsWithStock ?? 0,
            tone: 'ok',
          },
        ]}
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setView('depot');
            setSelectedBranch(null);
          }}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
            view === 'depot' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Depot detail
        </button>
        <button
          type="button"
          onClick={() => setView('outlets')}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
            view === 'outlets' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          All outlets (branch-wise)
        </button>
      </div>

      {view === 'depot' ? (
        depotStockQ.isLoading ? (
          <p className="text-sm text-stone-600">Loading depot lines…</p>
        ) : depotItems.length === 0 ? (
          <MfgCard className="p-6 text-sm text-stone-600">
            No FG in depot.{' '}
            <Link href="/manufacturing/trade/child/purchases" className="text-emerald-800 underline font-semibold">
              Confirm factory purchases inward
            </Link>
          </MfgCard>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs font-semibold uppercase text-stone-500">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                </tr>
              </thead>
              <tbody>
                {depotItems.map((row) => {
                  const batches = row.batches ?? [];
                  const open = openVariant === row.variantId;
                  const label = [row.productName, row.variantName].filter(Boolean).join(' · ');
                  return (
                    <Fragment key={row.variantId}>
                      <tr className="border-t border-stone-100">
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            className="flex items-start gap-1.5 text-left w-full"
                            onClick={() =>
                              setOpenVariant(open ? null : row.variantId)
                            }
                            disabled={!batches.length}
                          >
                            {batches.length ? (
                              open ? (
                                <ChevronDown size={16} className="mt-0.5 shrink-0 text-stone-400" />
                              ) : (
                                <ChevronRight size={16} className="mt-0.5 shrink-0 text-stone-400" />
                              )
                            ) : (
                              <span className="w-4" />
                            )}
                            <span>
                              <span className="font-medium text-stone-900">{label}</span>
                              {batches.length ? (
                                <span className="block text-xs text-stone-500 mt-0.5">
                                  {batches.length} batch{batches.length === 1 ? '' : 'es'}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-stone-500">{row.sku}</td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">{row.quantity}</td>
                      </tr>
                      {open && batches.length ? (
                        <tr key={`${row.variantId}-lots`} className="bg-stone-50/80">
                          <td colSpan={3} className="px-3 py-2 pb-3">
                            <ul className="space-y-1 text-xs border-l-2 border-emerald-200 pl-3 ml-5">
                              {batches.map((b) => (
                                <li key={b.productionBatchId} className="flex flex-wrap justify-between gap-2">
                                  <span className="font-mono font-semibold text-stone-800">
                                    Batch {b.batchNo}
                                    {b.expiryDate ? (
                                      <span className="font-sans font-normal text-stone-500">
                                        {' '}
                                        · exp{' '}
                                        {new Date(b.expiryDate).toLocaleDateString('en-IN', {
                                          day: '2-digit',
                                          month: 'short',
                                          year: 'numeric',
                                        })}
                                      </span>
                                    ) : null}
                                  </span>
                                  <span className="tabular-nums font-bold text-emerald-800">
                                    {b.quantityRemaining} pcs
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ul className="space-y-2">
            {branches.map((b) => (
              <li key={b.branchId}>
                <button
                  type="button"
                  onClick={() => setSelectedBranch(b.branchId)}
                  className={`w-full text-left rounded-xl border px-4 py-3 transition ${
                    selectedBranch === b.branchId
                      ? 'border-emerald-600 bg-emerald-50'
                      : 'border-stone-200 bg-white hover:border-emerald-400'
                  }`}
                >
                  <p className="font-semibold text-stone-900">{b.name}</p>
                  <p className="text-xs font-mono text-stone-400">{b.code}</p>
                  {!b.hasGodown ? (
                    <p className="mt-2 text-xs text-amber-800">No godown linked</p>
                  ) : (
                    <p className="mt-2 text-sm text-stone-700 tabular-nums">
                      <span className="font-semibold">{b.skuCount}</span> SKUs ·{' '}
                      <span className="font-semibold">{Math.round(b.totalQty)}</span> units
                    </p>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <MfgCard className="p-4 min-h-[200px]">
            {!selectedBranch ? (
              <p className="text-sm text-stone-600">Select an outlet to see SKU lines.</p>
            ) : outletStockQ.isLoading ? (
              <p className="text-sm text-stone-600">Loading…</p>
            ) : outletItems.length === 0 ? (
              <p className="text-sm text-stone-600">No stock on hand at this outlet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase text-stone-500">
                    <th className="text-left py-1">Product</th>
                    <th className="text-right py-1">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {outletItems.map((row, i) => (
                    <tr key={i} className="border-t border-stone-100">
                      <td className="py-2">{row.productName}</td>
                      <td className="py-2 text-right tabular-nums font-semibold">{row.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </MfgCard>
        </div>
      )}

      <MfgCard className="p-4 space-y-2">
        <h2 className="text-sm font-bold text-stone-900">Damaged stock (company + outlets)</h2>
        {(damages?.depot?.lines?.length ?? 0) === 0 && (damages?.outletLedgerDamages?.length ?? 0) === 0 ? (
          <p className="text-sm text-stone-600">No damage ledger entries.</p>
        ) : (
          <ul className="text-sm space-y-1 max-h-48 overflow-y-auto">
            {(damages?.depot?.lines ?? []).map((l, i) => (
              <li key={`d-${i}`}>
                <span className="text-stone-500">Depot</span> · {l.productName} · {l.damageQty} units
              </li>
            ))}
            {(damages?.outletLedgerDamages ?? []).map((l, i) => (
              <li key={`o-${i}`}>
                {l.branchName} · {l.productName} · {l.damageQty}
              </li>
            ))}
          </ul>
        )}
      </MfgCard>
    </div>
  );
}

export default function ChildCompanyStockPage() {
  return (
    <Suspense fallback={<MfgLoadingPanel label="Loading stock…" />}>
      <ChildCompanyStockPageInner />
    </Suspense>
  );
}
