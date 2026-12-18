'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Dna, Package, Search } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgStatTile } from '@/components/manufacturing/mfg-mobile';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgEmpty,
  MfgInlineError,
  MfgInput,
  MfgKpiGrid,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgProgressBar,
  MfgSectionHeader,
  MfgStatusChip,
  MfgTabs,
  MfgSelect,
  MfgField,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import {
  GenealogyTimeline,
  type GenealogyData,
} from '@/features/manufacturing/trace/genealogy-timeline';
import { formatProductWithBrand } from '@/features/manufacturing/brand-label';
import { formatFgBatchNoDisplay } from '@/features/manufacturing/fg-batch-label';
import { useMfgBrandFilterOptions } from '@/features/manufacturing/use-mfg-brand-filter-options';
import { FgUnitLabelPrintPanel } from '@/features/manufacturing/fg-unit-label-print-panel';

type FgBatch = {
  id: string;
  batchNo: string;
  status: string;
  producedAt: string;
  releasedAt: string | null;
  workOrderId: string;
  quantityProduced: number;
  quantityRemaining: number;
  quantityConsumed: number;
  utilizationPct: number;
  unitCost: number | null;
  totalValue: number | null;
  producedValue: number | null;
  finishType: string | null;
  hsnCode: string | null;
  mrp: number | null;
  genealogyLinks: number;
  source: 'PACKING' | 'WORK_ORDER';
  product?: {
    code: string;
    name: string;
    tenantBrandId?: string | null;
    tenantBrandName?: string | null;
    tenantBrand?: { id: string; name: string; code?: string } | null;
  } | null;
  variant?: { sku: string | null; variantName: string; netQuantity: number } | null;
  warehouse?: { name: string; code: string } | null;
  workOrder?: { woNo: string; status: string; completedAt: string | null } | null;
  packingRun?: {
    runNo: string;
    qtyBottles: number;
    honeyKgUsed: number;
    unitCost: number;
    costWithGst: number;
    suggestedSellPrice: number | null;
    packedAt: string;
    tankLotNo: string | null;
  } | null;
};

const STATUS_TABS = [
  { id: '', label: 'All' },
  { id: 'RELEASED', label: 'Released' },
  { id: 'CREATED', label: 'Created' },
  { id: 'QC_PENDING', label: 'QC pending' },
  { id: 'HOLD', label: 'On hold' },
];

function money(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—';
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}


function batchBrandId(b: FgBatch) {
  const p = b.product;
  return p?.tenantBrandId ?? p?.tenantBrand?.id ?? '__plant__';
}

export default function ManufacturingBatchesPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [brandFilterId, setBrandFilterId] = useState('');
  const [selected, setSelected] = useState<FgBatch | null>(null);

  const batchesQ = useQuery({
    queryKey: ['mfg-batches', status],
    queryFn: () => manufacturingApi.productionBatches(status || undefined),
  });

  const batches = (batchesQ.data?.batches ?? []) as FgBatch[];
  const summary = batchesQ.data?.summary;

  const brandFilterRefs = useMemo(
    () =>
      batches.map((b) => ({
        tenantBrandId: b.product?.tenantBrandId ?? b.product?.tenantBrand?.id,
        tenantBrandName: b.product?.tenantBrandName ?? b.product?.tenantBrand?.name,
      })),
    [batches],
  );
  const { options: brandOptions } = useMfgBrandFilterOptions(brandFilterRefs);

  const filtered = useMemo(() => {
    let rows = batches;
    if (brandFilterId) {
      rows = rows.filter((b) => {
        const id = batchBrandId(b);
        return brandFilterId === '__plant__' ? id === '__plant__' : id === brandFilterId;
      });
    }
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (b) =>
        b.batchNo.toLowerCase().includes(q) ||
        formatFgBatchNoDisplay(b.batchNo).toLowerCase().includes(q) ||
        (b.product?.name?.toLowerCase().includes(q) ?? false) ||
        (b.product?.tenantBrandName?.toLowerCase().includes(q) ?? false) ||
        (b.product?.code?.toLowerCase().includes(q) ?? false) ||
        (b.workOrder?.woNo?.toLowerCase().includes(q) ?? false) ||
        (b.packingRun?.runNo?.toLowerCase().includes(q) ?? false) ||
        (b.packingRun?.tankLotNo?.toLowerCase().includes(q) ?? false),
    );
  }, [batches, search, brandFilterId]);

  const genealogyQ = useQuery({
    queryKey: ['mfg-genealogy', selected?.id],
    queryFn: () => manufacturingApi.batchGenealogy({ batchId: selected!.id }),
    enabled: !!selected?.id,
  });

  const genealogy = genealogyQ.data as GenealogyData | undefined;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Make & trace"
        title="Finished goods batches"
        subtitle="FG batch register — packing runs, unit cost, stock remaining & genealogy"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'FG batches' },
        ]}
        action={
          <Link href="/manufacturing/packing">
            <MfgBtn size="sm">
              <Package size={15} className="mr-1 inline" aria-hidden />
              New pack run
            </MfgBtn>
          </Link>
        }
      />

      <MfgDocumentChain
        links={[
          { label: 'Can → tank', href: '/manufacturing/processing' },
          { label: 'Packing', href: '/manufacturing/packing' },
          { label: 'FG batches', href: '/manufacturing/batches', active: true },
          { label: 'Stock ledger', href: '/manufacturing/inventory?kind=FINISHED_GOOD' },
          { label: 'Genealogy', href: '/manufacturing/trace' },
        ]}
      />

      {batchesQ.isLoading ? (
        <MfgLoadingPanel label="Loading FG batches…" lines={4} />
      ) : batchesQ.isError ? (
        <MfgInlineError message="Could not load batches" onRetry={() => batchesQ.refetch()} />
      ) : (
        <>
          <MfgKpiGrid
            items={[
              {
                label: 'Active batches',
                value: summary?.totalBatches ?? batches.length,
                hint: 'Production batch records',
                tone: 'default',
              },
              {
                label: 'FG in stock',
                value: (summary?.totalRemaining ?? 0).toLocaleString('en-IN'),
                hint: 'Units remaining across batches',
                tone: 'ok',
              },
              {
                label: 'Total produced',
                value: (summary?.totalProduced ?? 0).toLocaleString('en-IN'),
                hint: 'Lifetime pack output',
                tone: 'default',
              },
              {
                label: 'Stock value',
                value: money(summary?.totalValue ?? 0),
                hint: 'Remaining × unit cost',
                tone: 'ok',
              },
            ]}
          />

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap">
              <MfgTabs
                tabs={STATUS_TABS}
                active={status}
                onChange={setStatus}
                label="Batch status filter"
              />
              <div className="min-w-[200px]">
                <MfgField label="Brand" hint="Filter by child company / brand">
                  <MfgSelect
                    value={brandFilterId}
                    onChange={(e) => setBrandFilterId(e.target.value)}
                  >
                    <option value="">All brands</option>
                    {brandOptions.map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </MfgSelect>
                </MfgField>
              </div>
            </div>
            <div className="relative w-full lg:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400"
                aria-hidden
              />
              <MfgInput
                className="pl-9"
                placeholder="Batch, product, WO, tank lot…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <MfgCard padding="sm">
            {filtered.length === 0 ? (
              <MfgEmpty
                title="No FG batches"
                description={
                  status
                    ? 'No batches match this status filter.'
                    : 'Complete a packing run to create finished goods batches.'
                }
                action={
                  <Link href="/manufacturing/packing">
                    <MfgBtn variant="secondary" size="sm">Go to packing desk</MfgBtn>
                  </Link>
                }
              />
            ) : (
              <MfgResponsiveTable<FgBatch>
                rows={filtered}
                rowKey={(b) => b.id}
                mobileTitle={(b) => b.batchNo}
                mobileSubtitle={(b) =>
                  `${formatProductWithBrand({
                    name: b.product?.name ?? 'FG',
                    tenantBrandName: b.product?.tenantBrandName ?? b.product?.tenantBrand?.name,
                  })} · ${b.quantityRemaining.toLocaleString('en-IN')} left`
                }
                mobileActions={(b) => (
                  <button
                    type="button"
                    onClick={() => setSelected(b)}
                    className="text-xs font-semibold text-emerald-800"
                  >
                    Details
                  </button>
                )}
                columns={[
                  {
                    key: 'batchNo',
                    label: 'Batch #',
                    mobilePrimary: true,
                    render: (b) => (
                      <button
                        type="button"
                        onClick={() => setSelected(b)}
                        className="text-left font-mono text-xs font-bold text-emerald-900 hover:underline"
                      >
                        {formatFgBatchNoDisplay(b.batchNo)}
                      </button>
                    ),
                  },
                  {
                    key: 'brand',
                    label: 'Brand',
                    render: (b) => (
                      <span className="text-xs font-medium text-stone-700">
                        {b.product?.tenantBrandName ?? b.product?.tenantBrand?.name ?? 'Plant / shared'}
                      </span>
                    ),
                  },
                  {
                    key: 'producedAt',
                    label: 'Produced',
                    mobileSecondary: true,
                    render: (b) => (
                      <span className="text-xs text-stone-600">{formatDate(b.producedAt)}</span>
                    ),
                  },
                  {
                    key: 'product',
                    label: 'Product',
                    render: (b) => (
                      <div>
                        <p className="font-medium text-stone-900">{b.product?.name ?? '—'}</p>
                        <p className="text-2xs text-stone-500 font-mono">
                          {b.product?.code ?? ''}
                          {b.finishType ? ` · ${b.finishType.replace(/_/g, ' ')}` : ''}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'source',
                    label: 'Source',
                    render: (b) => (
                      <div className="text-xs">
                        {b.packingRun ? (
                          <>
                            <span className="font-mono font-semibold text-stone-800">
                              {b.packingRun.runNo}
                            </span>
                            <span className="block text-stone-500">
                              Tank {b.packingRun.tankLotNo ?? '—'}
                            </span>
                          </>
                        ) : (
                          <span className="text-stone-500">{b.workOrder?.woNo ?? 'WO'}</span>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'warehouse',
                    label: 'Warehouse',
                    render: (b) => b.warehouse?.name ?? '—',
                  },
                  {
                    key: 'stock',
                    label: 'Stock',
                    align: 'right',
                    render: (b) => (
                      <div className="text-right tabular-nums">
                        <p className="font-semibold">
                          {b.quantityRemaining.toLocaleString('en-IN')}
                          <span className="text-stone-400 font-normal">
                            {' '}/ {b.quantityProduced.toLocaleString('en-IN')}
                          </span>
                        </p>
                        <p className="text-2xs text-stone-500">
                          {b.utilizationPct}% issued
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'unitCost',
                    label: 'Cost/unit',
                    align: 'right',
                    render: (b) => (
                      <div className="text-right tabular-nums text-xs">
                        <p className="font-medium">{money(b.unitCost)}</p>
                        {b.mrp != null ? (
                          <p className="text-stone-400">MRP {money(b.mrp)}</p>
                        ) : null}
                      </div>
                    ),
                  },
                  {
                    key: 'value',
                    label: 'Stock value',
                    align: 'right',
                    render: (b) => (
                      <span className="font-medium tabular-nums">{money(b.totalValue)}</span>
                    ),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (b) => <MfgStatusChip status={b.status} />,
                  },
                  {
                    key: 'trace',
                    label: '',
                    align: 'right',
                    render: (b) => (
                      <Link
                        href={`/manufacturing/trace?batch=${b.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
                      >
                        <Dna size={13} aria-hidden />
                        Trace
                      </Link>
                    ),
                  },
                ]}
              />
            )}
          </MfgCard>
        </>
      )}

      <MfgSheet
        open={!!selected}
        onClose={() => setSelected(null)}
        side="left"
        className="sm:max-w-lg"
        title={selected ? formatFgBatchNoDisplay(selected.batchNo) : undefined}
        description={
          selected
            ? formatProductWithBrand({
                name: selected.product?.name ?? 'Finished goods batch',
                tenantBrandName:
                  selected.product?.tenantBrandName ?? selected.product?.tenantBrand?.name,
              })
            : undefined
        }
        footer={
          selected ? (
            <div className="flex flex-wrap gap-2">
              <Link href={`/manufacturing/trace?batch=${selected.id}`}>
                <MfgBtn variant="secondary" size="sm">
                  <Dna size={14} className="mr-1 inline" />
                  Full genealogy
                </MfgBtn>
              </Link>
              <Link href="/manufacturing/inventory?kind=FINISHED_GOOD">
                <MfgBtn variant="secondary" size="sm">Stock ledger</MfgBtn>
              </Link>
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <MfgStatusChip status={selected.status} />
              {selected.hsnCode ? (
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-2xs font-medium text-stone-600">
                  HSN {selected.hsnCode}
                </span>
              ) : null}
              <span className="text-2xs text-stone-500">
                {selected.source === 'PACKING' ? 'From packing run' : 'From work order'}
              </span>
            </div>

            <FgUnitLabelPrintPanel
              productName={formatProductWithBrand({
                name: selected.product?.name ?? 'Finished goods',
                code: selected.product?.code,
                tenantBrandName:
                  selected.product?.tenantBrandName ?? selected.product?.tenantBrand?.name,
              })}
              batchNo={formatFgBatchNoDisplay(selected.batchNo)}
              mrp={selected.mrp}
              mfgDate={selected.producedAt}
            />

            <div className="grid grid-cols-2 gap-3">
              <MfgStatTile
                label="Remaining"
                value={selected.quantityRemaining.toLocaleString('en-IN')}
                hint="units in stock"
              />
              <MfgStatTile
                label="Produced"
                value={selected.quantityProduced.toLocaleString('en-IN')}
                hint="original batch qty"
              />
              <MfgStatTile label="Unit cost" value={money(selected.unitCost)} />
              <MfgStatTile label="Stock value" value={money(selected.totalValue)} />
            </div>

            <div>
              <p className="text-xs font-semibold text-stone-600 mb-1">Utilization</p>
              <MfgProgressBar
                pct={selected.utilizationPct}
                label={`${selected.quantityConsumed.toLocaleString('en-IN')} issued of ${selected.quantityProduced.toLocaleString('en-IN')}`}
              />
            </div>

            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between gap-4 border-b border-stone-100 pb-2">
                <dt className="text-stone-500">Produced at</dt>
                <dd className="text-right font-medium">{formatDate(selected.producedAt)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-stone-100 pb-2">
                <dt className="text-stone-500">Released</dt>
                <dd className="text-right font-medium">{formatDate(selected.releasedAt)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-stone-100 pb-2">
                <dt className="text-stone-500">Warehouse</dt>
                <dd className="text-right font-medium">{selected.warehouse?.name ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-stone-100 pb-2">
                <dt className="text-stone-500">Work order</dt>
                <dd className="text-right font-mono text-xs">{selected.workOrder?.woNo ?? '—'}</dd>
              </div>
              {selected.variant ? (
                <div className="flex justify-between gap-4 border-b border-stone-100 pb-2">
                  <dt className="text-stone-500">SKU / variant</dt>
                  <dd className="text-right text-xs">
                    {selected.variant.sku ?? '—'} · {selected.variant.variantName}
                  </dd>
                </div>
              ) : null}
            </dl>

            {selected.packingRun ? (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 space-y-2">
                <MfgSectionHeader title="Packing run" hint={selected.packingRun.runNo} />
                <dl className="grid gap-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Tank lot</dt>
                    <dd className="font-mono text-xs">{selected.packingRun.tankLotNo ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Honey used</dt>
                    <dd>{selected.packingRun.honeyKgUsed} kg</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-stone-600">Cost with GST</dt>
                    <dd className="font-semibold">{money(selected.packingRun.costWithGst)}</dd>
                  </div>
                  {selected.packingRun.suggestedSellPrice != null ? (
                    <div className="flex justify-between">
                      <dt className="text-stone-600">Suggested sell</dt>
                      <dd>{money(selected.packingRun.suggestedSellPrice)}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ) : null}

            <div>
              <MfgSectionHeader
                title="Batch genealogy"
                hint={
                  genealogy?.summary ??
                  `${genealogy?.stats?.hopCount ?? 0} step(s) · ${selected.genealogyLinks} DB link(s)`
                }
              />
              <GenealogyTimeline
                data={genealogy}
                loading={genealogyQ.isLoading}
                emptyMessage="No genealogy chain yet — complete can → tank → packing for honey batches."
              />
            </div>
          </div>
        ) : null}
      </MfgSheet>
    </div>
  );
}
