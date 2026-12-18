'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Package, Printer, Search } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgEmpty,
  MfgField,
  MfgInlineError,
  MfgInput,
  MfgKpiGrid,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
  MfgTabs,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { FgCaseLabel, printFgCaseLabel } from '@/components/manufacturing/fg-case-label';

type VariantRow = {
  variantId: string;
  variantName: string;
  sku: string | null;
  barcode: string | null;
  stockOnHand: number;
  factoryStockOnHand?: number;
  outletStockOnHand?: number;
  salesQty?: number;
  unitsPerCase: number;
  fullCases: number;
  looseUnits: number;
  byWarehouse: Array<{
    warehouseName: string;
    warehouseKind?: string | null;
    qty: number;
    fullCases: number;
    looseUnits: number;
  }>;
};

type BatchRow = {
  id: string;
  batchNo: string;
  variantId?: string | null;
  quantityRemaining: number;
  fullCases: number;
  looseUnits: number;
  unitCost: number | null;
};

type InventoryItem = {
  productId: string;
  code: string;
  name: string;
  tenantBrandId?: string | null;
  tenantBrandName?: string | null;
  tenantBrandCode?: string | null;
  productKind: string;
  categoryName: string | null;
  unitsPerCase: number;
  caseLabelPrefix: string | null;
  finishType: string | null;
  hsnCode: string | null;
  mrp: number | null;
  stockOnHand: number;
  fullCases: number;
  looseUnits: number;
  variants: VariantRow[];
  batches: BatchRow[];
};

type VariantLedgerRow = {
  rowKey: string;
  productId: string;
  productCode: string;
  productName: string;
  tenantBrandName: string | null;
  tenantBrandCode: string | null;
  categoryName: string | null;
  productKind: string;
  caseLabelPrefix: string | null;
  hsnCode: string | null;
  mrp: number | null;
  variant: VariantRow;
  batches: BatchRow[];
};

const KIND_TABS = [
  { id: '', label: 'All' },
  { id: 'RAW_MATERIAL', label: 'Raw' },
  { id: 'FINISHED_GOOD', label: 'FG' },
  { id: 'TRADING', label: 'Trading' },
];

const LOCATION_TABS = [
  { id: 'all', label: 'All godowns' },
  { id: 'factory', label: 'Plant / depot' },
  { id: 'outlet', label: 'Branch stores' },
];

function flattenVariantRows(items: InventoryItem[]): VariantLedgerRow[] {
  const rows: VariantLedgerRow[] = [];
  for (const item of items) {
    const variants = item.variants.length
      ? item.variants
      : [
          {
            variantId: `${item.productId}-default`,
            variantName: 'Default',
            sku: null,
            barcode: null,
            stockOnHand: item.stockOnHand,
            unitsPerCase: item.unitsPerCase,
            fullCases: item.fullCases,
            looseUnits: item.looseUnits,
            byWarehouse: [],
          } satisfies VariantRow,
        ];

    for (const v of variants) {
      const batches = item.batches.filter(
        (b) => !b.variantId || b.variantId === v.variantId,
      );
      rows.push({
        rowKey: v.variantId,
        productId: item.productId,
        productCode: item.code,
        productName: item.name,
        tenantBrandName: item.tenantBrandName ?? null,
        tenantBrandCode: item.tenantBrandCode ?? null,
        categoryName: item.categoryName,
        productKind: item.productKind,
        caseLabelPrefix: item.caseLabelPrefix,
        hsnCode: item.hsnCode,
        mrp: item.mrp,
        variant: v,
        batches,
      });
    }
  }

  return rows.sort((a, b) => {
    const byProduct = a.productName.localeCompare(b.productName);
    if (byProduct !== 0) return byProduct;
    return (a.variant.variantName || a.variant.sku || '').localeCompare(
      b.variant.variantName || b.variant.sku || '',
    );
  });
}

function variantDisplayName(row: VariantLedgerRow): string {
  const v = row.variant.variantName?.trim();
  if (v && v.toLowerCase() !== 'default' && v !== row.productName) return v;
  if (row.variant.sku) return row.variant.sku;
  return 'Standard';
}

export default function ManufacturingInventoryPage() {
  const [kind, setKind] = useState('');
  const [locationScope, setLocationScope] = useState<'all' | 'factory' | 'outlet'>('all');
  const [legalEntityId, setLegalEntityId] = useState('');
  const [tenantBrandId, setTenantBrandId] = useState('');
  const [retailBranchId, setRetailBranchId] = useState('');
  const [salesDays, setSalesDays] = useState(7);
  const [search, setSearch] = useState('');
  const [hideZero, setHideZero] = useState(false);
  const [printTarget, setPrintTarget] = useState<{
    row: VariantLedgerRow;
    caseQty: number;
    batchNo?: string;
  } | null>(null);

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });
  const brandsQ = useQuery({
    queryKey: ['mfg-org-brands'],
    queryFn: () => manufacturingApi.orgBrands(),
  });
  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });

  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
  }>;
  const allBrands = (brandsQ.data?.brands ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    legalEntityId: string | null;
  }>;
  const brandOptions = useMemo(() => {
    if (!legalEntityId) return allBrands;
    return allBrands.filter((b) => b.legalEntityId === legalEntityId);
  }, [allBrands, legalEntityId]);
  const retailBranchesAll = (branchesQ.data?.branches ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    legalEntityId?: string | null;
    stockSummary?: { skuCount?: number; totalQty?: number };
  }>;

  const retailBranches = useMemo(() => {
    if (!legalEntityId) return retailBranchesAll;
    return retailBranchesAll.filter((b) => b.legalEntityId === legalEntityId);
  }, [retailBranchesAll, legalEntityId]);

  const outletOverviewQ = useQuery({
    queryKey: ['mfg-inventory-outlet-overview'],
    queryFn: () => manufacturingApi.inventoryOutletOverview(),
    staleTime: 60_000,
  });

  const inventoryQ = useQuery({
    queryKey: [
      'mfg-inventory',
      kind,
      locationScope,
      legalEntityId,
      tenantBrandId,
      retailBranchId,
      salesDays,
    ],
    queryFn: () =>
      manufacturingApi.inventory({
        kind: kind || undefined,
        locationScope,
        legalEntityId: legalEntityId || undefined,
        tenantBrandId: tenantBrandId || undefined,
        retailBranchId: retailBranchId || undefined,
        salesDays,
      }),
  });

  const items = (inventoryQ.data?.items ?? []) as InventoryItem[];
  const summary = inventoryQ.data?.summary as Record<string, number> | undefined;
  const isFg = kind === 'FINISHED_GOOD' || kind === '';
  const showBrandCol = kind === 'FINISHED_GOOD' || kind === '';
  const showSplitStock = locationScope === 'all' && !retailBranchId;
  const showSalesCol = Boolean(retailBranchId || legalEntityId);
  const salesColLabel = salesDays === 1 ? 'Sold today' : `Sold (${salesDays}d)`;

  const variantRows = useMemo(() => flattenVariantRows(items), [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return variantRows.filter((r) => {
      if (hideZero && r.variant.stockOnHand <= 0) return false;
      if (!q) return true;
      const hay = [
        r.productName,
        r.productCode,
        r.tenantBrandName,
        r.tenantBrandCode,
        r.categoryName,
        r.variant.variantName,
        r.variant.sku,
        r.variant.barcode,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [variantRows, search, hideZero]);

  const variantKpi = useMemo(() => {
    const withStock = variantRows.filter((r) => r.variant.stockOnHand > 0);
    return {
      skuLines: withStock.length,
      units: withStock.reduce((s, r) => s + r.variant.stockOnHand, 0),
      cases: withStock.reduce((s, r) => s + r.variant.fullCases, 0),
      loose: withStock.reduce((s, r) => s + r.variant.looseUnits, 0),
    };
  }, [variantRows]);

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Inventory"
        title="Stock register"
        subtitle="Filter by GST company, brand, or branch · plant vs outlet stock · retail sales"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Stock ledger' },
        ]}
        action={
          <Link href="/manufacturing/packing">
            <MfgBtn size="sm" variant="secondary">
              <Package size={14} className="mr-1 inline" />
              Packing desk
            </MfgBtn>
          </Link>
        }
      />

      <MfgDocumentChain
        links={[
          { label: 'Packing', href: '/manufacturing/packing' },
          { label: 'FG batches', href: '/manufacturing/batches' },
          { label: 'Stock ledger', href: '/manufacturing/inventory', active: true },
        ]}
      />

      {inventoryQ.isLoading ? (
        <MfgLoadingPanel label="Loading stock…" lines={4} />
      ) : inventoryQ.isError ? (
        <MfgInlineError message="Could not load inventory" onRetry={() => inventoryQ.refetch()} />
      ) : (
        <>
          {outletOverviewQ.data?.byLegalEntity?.length ? (
            <MfgCard className="space-y-3">
              <p className="text-sm font-bold text-stone-900">Branch & child company stock (all outlets)</p>
              <p className="text-xs text-stone-600">
                Depot + retail godown units on hand — use filters below for SKU detail.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-stone-500 border-b">
                      <th className="py-2 pr-3">GST company</th>
                      <th className="py-2 pr-3">Depot qty</th>
                      <th className="py-2 pr-3">Outlet qty</th>
                      <th className="py-2 pr-3">Outlets w/ stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outletOverviewQ.data.byLegalEntity.map((row) => (
                      <tr key={row.legalEntityId} className="border-b border-stone-100">
                        <td className="py-2 pr-3 font-medium">
                          {row.legalName}
                          {row.isPrimary ? ' (primary)' : ''}
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums">{Math.round(row.depotQty)}</td>
                        <td className="py-2 pr-3 font-mono tabular-nums">{Math.round(row.outletQty)}</td>
                        <td className="py-2 pr-3">
                          {row.outletsWithStock} / {row.outletCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Link href="/manufacturing/branches" className="text-xs font-semibold text-emerald-800 underline">
                Open all retail outlets
              </Link>
            </MfgCard>
          ) : null}

          <MfgKpiGrid
            items={[
              {
                label: 'Variant SKUs',
                value: variantKpi.skuLines,
                hint: 'Lines with on-hand balance',
                tone: 'default',
              },
              {
                label: 'Total units',
                value: variantKpi.units.toLocaleString('en-IN'),
                hint: summary ? `Ledger ${(summary.totalUnits ?? 0).toLocaleString('en-IN')} all kinds` : 'All warehouses',
                tone: 'ok',
              },
              {
                label: 'Full cases',
                value: variantKpi.cases.toLocaleString('en-IN'),
                hint: isFg || !kind ? 'Per-variant pack size' : '—',
                tone: 'ok',
              },
              {
                label: 'Loose units',
                value: variantKpi.loose.toLocaleString('en-IN'),
                hint: 'Not in full case',
                tone: 'default',
              },
            ]}
          />

          <MfgCard padding="sm" className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Filters</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MfgField label="GST company (child)">
                <MfgSelect
                  value={legalEntityId}
                  onChange={(e) => {
                    setLegalEntityId(e.target.value);
                    setTenantBrandId('');
                  }}
                >
                  <option value="">All companies</option>
                  {legalEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>{ent.legalName}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Brand">
                <MfgSelect
                  value={tenantBrandId}
                  onChange={(e) => setTenantBrandId(e.target.value)}
                  disabled={!brandOptions.length}
                >
                  <option value="">All brands</option>
                  {brandOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}{b.code ? ` (${b.code})` : ''}
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Retail branch">
                <MfgSelect
                  value={retailBranchId}
                  onChange={(e) => {
                    setRetailBranchId(e.target.value);
                    if (e.target.value) setLocationScope('outlet');
                  }}
                >
                  <option value="">All branches</option>
                  {retailBranches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.name} ({br.code})
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Sales period">
                <MfgSelect
                  value={String(salesDays)}
                  onChange={(e) => setSalesDays(Number(e.target.value))}
                >
                  <option value="1">Today only</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                </MfgSelect>
              </MfgField>
            </div>
            <div className="flex flex-col gap-3 border-t border-stone-100 pt-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <MfgTabs tabs={KIND_TABS} active={kind} onChange={setKind} label="Kind" />
                <MfgTabs
                  tabs={LOCATION_TABS}
                  active={locationScope}
                  onChange={(id) => setLocationScope(id as 'all' | 'factory' | 'outlet')}
                  label="Stock in"
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-600 whitespace-nowrap">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-stone-300 text-emerald-700"
                    checked={hideZero}
                    onChange={(e) => setHideZero(e.target.checked)}
                  />
                  Hide zero stock
                </label>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                  <MfgInput
                    className="pl-9"
                    placeholder="Search name, SKU, brand…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>
            {(legalEntityId || tenantBrandId || retailBranchId) ? (
              <p className="text-2xs text-stone-500">
                Showing stock{retailBranchId ? ' at selected branch counter godown' : ''}
                {legalEntityId && !retailBranchId ? ' for warehouses & FG catalog of that GST company' : ''}
                {tenantBrandId ? ' · brand filter on FG lines' : ''}
                {showSalesCol ? ` · ${salesColLabel.toLowerCase()} from branch retail bills` : ''}
              </p>
            ) : null}
          </MfgCard>

          <MfgCard padding="sm" className="overflow-hidden">
            {filtered.length === 0 ? (
              <MfgEmpty
                title="No stock records"
                description="Receive materials or complete a packing run to see FG stock here."
                action={
                  <Link href="/manufacturing/packing">
                    <MfgBtn variant="secondary" size="sm">Pack finished goods</MfgBtn>
                  </Link>
                }
              />
            ) : (
              <MfgResponsiveTable<VariantLedgerRow>
                rows={filtered}
                rowKey={(r) => r.rowKey}
                mobileTitle={(r) => `${r.productName} · ${variantDisplayName(r)}`}
                mobileSubtitle={(r) => {
                  const parts = [
                    r.tenantBrandName,
                    r.variant.sku ?? r.productCode,
                    `${r.variant.stockOnHand} u`,
                  ].filter(Boolean);
                  return parts.join(' · ');
                }}
                columns={[
                  {
                    key: 'product',
                    label: 'Product',
                    mobilePrimary: true,
                    render: (r) => (
                      <div className="min-w-[9rem]">
                        <p className="font-semibold text-stone-900 leading-tight">{r.productName}</p>
                        <p className="text-2xs font-mono text-stone-500">{r.productCode}</p>
                      </div>
                    ),
                  },
                  ...(showBrandCol
                    ? [
                        {
                          key: 'brand',
                          label: 'Brand',
                          mobileSecondary: true,
                          render: (r: VariantLedgerRow) =>
                            r.productKind === 'FINISHED_GOOD' && r.tenantBrandName ? (
                              <div>
                                <p className="text-sm font-medium text-stone-800">{r.tenantBrandName}</p>
                                {r.tenantBrandCode ? (
                                  <p className="text-2xs font-mono text-stone-500">{r.tenantBrandCode}</p>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-stone-400">—</span>
                            ),
                        },
                      ]
                    : []),
                  {
                    key: 'pack',
                    label: 'Pack / SKU',
                    render: (r) => (
                      <div className="text-sm min-w-[7rem]">
                        <p className="font-medium text-emerald-900">{variantDisplayName(r)}</p>
                        <p className="text-2xs font-mono text-stone-600">{r.variant.sku ?? '—'}</p>
                      </div>
                    ),
                  },
                  ...(showSplitStock
                    ? [
                        {
                          key: 'plant',
                          label: 'Plant',
                          align: 'right' as const,
                          render: (r: VariantLedgerRow) => (
                            <span className="tabular-nums text-sm font-medium text-stone-800">
                              {(r.variant.factoryStockOnHand ?? 0).toLocaleString('en-IN')}
                            </span>
                          ),
                        },
                        {
                          key: 'outlet',
                          label: 'Branches',
                          align: 'right' as const,
                          render: (r: VariantLedgerRow) => (
                            <span className="tabular-nums text-sm font-medium text-stone-800">
                              {(r.variant.outletStockOnHand ?? 0).toLocaleString('en-IN')}
                            </span>
                          ),
                        },
                      ]
                    : []),
                  {
                    key: 'onhand',
                    label: retailBranchId ? 'Branch stock' : locationScope === 'factory' ? 'Plant stock' : 'On hand',
                    align: 'right',
                    render: (r) => (
                      <div className="text-right tabular-nums">
                        <p
                          className={
                            r.variant.stockOnHand > 0
                              ? 'font-bold text-stone-900'
                              : 'text-stone-400'
                          }
                        >
                          {r.variant.stockOnHand.toLocaleString('en-IN')}
                        </p>
                        {r.productKind === 'FINISHED_GOOD' && r.variant.stockOnHand > 0 ? (
                          <p className="text-2xs text-stone-500">
                            {r.variant.fullCases} cs + {r.variant.looseUnits} loose
                          </p>
                        ) : null}
                      </div>
                    ),
                  },
                  ...(showSalesCol
                    ? [
                        {
                          key: 'sales',
                          label: salesColLabel,
                          align: 'right' as const,
                          render: (r: VariantLedgerRow) => (
                            <span className="tabular-nums text-sm font-semibold text-amber-900">
                              {(r.variant.salesQty ?? 0).toLocaleString('en-IN')}
                            </span>
                          ),
                        },
                      ]
                    : []),
                  {
                    key: 'godown',
                    label: 'Godown detail',
                    render: (r) =>
                      r.variant.byWarehouse.length ? (
                        <ul className="max-w-[11rem] space-y-0.5 text-2xs text-stone-600">
                          {r.variant.byWarehouse.slice(0, 4).map((w) => (
                            <li key={`${w.warehouseName}-${w.qty}`} className="truncate">
                              <span className="font-medium text-stone-800">{w.qty}</span>
                              {' '}
                              {w.warehouseName}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-xs text-stone-400">—</span>
                      ),
                  },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (r) =>
                      r.productKind === 'FINISHED_GOOD' && r.variant.fullCases > 0 ? (
                        <MfgBtn
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setPrintTarget({
                              row: r,
                              caseQty: r.variant.fullCases,
                              batchNo: r.batches[0]?.batchNo,
                            })
                          }
                        >
                          <Printer size={13} className="mr-1 inline" />
                          Label
                        </MfgBtn>
                      ) : null,
                  },
                ]}
              />
            )}
          </MfgCard>
        </>
      )}

      <MfgSheet
        open={!!printTarget}
        onClose={() => setPrintTarget(null)}
        title="Print case label"
        description="Scan barcode · case count · units per case"
        className="sm:max-w-md"
        footer={
          printTarget ? (
            <div className="flex gap-2">
              <MfgBtn onClick={() => printFgCaseLabel()}>Print label</MfgBtn>
              <MfgBtn variant="secondary" onClick={() => setPrintTarget(null)}>Close</MfgBtn>
            </div>
          ) : null
        }
      >
        {printTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-stone-600">
              {printTarget.row.productName} — {variantDisplayName(printTarget.row)}
            </p>
            <div className="flex items-center gap-2">
              <label className="text-sm text-stone-600">Cases to label</label>
              <MfgInput
                type="number"
                min={1}
                className="w-24"
                value={printTarget.caseQty}
                onChange={(e) =>
                  setPrintTarget((t) =>
                    t ? { ...t, caseQty: Math.max(1, Number(e.target.value) || 1) } : t,
                  )
                }
              />
            </div>
            <FgCaseLabel
              productName={printTarget.row.productName}
              productCode={printTarget.row.productCode}
              sku={printTarget.row.variant.sku}
              barcode={printTarget.row.variant.barcode}
              caseQty={printTarget.caseQty}
              unitsPerCase={Math.max(1, printTarget.row.variant.unitsPerCase)}
              batchNo={printTarget.batchNo}
              mrp={printTarget.row.mrp}
              hsnCode={printTarget.row.hsnCode}
              labelPrefix={printTarget.row.caseLabelPrefix}
            />
          </div>
        ) : null}
      </MfgSheet>
    </div>
  );
}
