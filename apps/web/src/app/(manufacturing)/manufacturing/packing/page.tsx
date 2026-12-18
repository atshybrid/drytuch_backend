'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { usePrimaryFactoryWarehouses } from '@/features/manufacturing/warehouses/use-primary-factory-warehouses';
import { ApiError } from '@/lib/api/client';
import { MfgStatTile } from '@/components/manufacturing/mfg-mobile';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgField,
  MfgGuidedPanel,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgSectionHeader,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import {
  collectBrandGroups,
  formatProductWithBrand,
  type MfgBrandProduct,
} from '@/features/manufacturing/brand-label';
import { useMfgBrandFilterOptions } from '@/features/manufacturing/use-mfg-brand-filter-options';
import { MfgTraceLadder } from '@/features/manufacturing/mfg-trace-ladder';
import { formatFgBatchNoDisplay } from '@/features/manufacturing/fg-batch-label';
import {
  bomsAvailableForTankLot,
  siblingBomsForMultiBrand,
  tankLotMatchesBrandFilter,
} from '@/features/manufacturing/packing/packing-sibling-boms';
import { MultiBrandPackPanel } from '@/features/manufacturing/packing/multi-brand-pack-panel';

type Product = {
  id: string;
  name: string;
  code: string;
  tenantBrandId?: string | null;
  tenantBrandName?: string | null;
  tenantBrand?: { id: string; name: string } | null;
};

type HoneySpec = {
  honeyPerUnitKg: number;
  bottlesPerUnit: number;
  capsPerUnit: number;
  stickersPerUnit: number;
  bottleProduct?: Product | null;
  capProduct?: Product | null;
  stickerProduct?: Product | null;
};

type Bom = {
  id: string;
  name: string | null;
  finishedProduct?: Product;
  finishedVariant?: { id: string; variantName: string; sku?: string | null } | null;
  honeySpec?: HoneySpec | null;
  lines?: Array<{ qtyPerUnit: number; componentProduct?: Product }>;
};

function bomFgProduct(b: Bom): MfgBrandProduct {
  const fp = b.finishedProduct;
  const variant = b.finishedVariant?.variantName;
  const name = variant ? `${fp?.name ?? 'FG'} — ${variant}` : fp?.name ?? 'FG';
  return {
    name,
    code: fp?.code,
    tenantBrandId: fp?.tenantBrandId ?? fp?.tenantBrand?.id ?? null,
    tenantBrandName: fp?.tenantBrandName ?? fp?.tenantBrand?.name ?? null,
  };
}

function bomFgLabel(b: Bom) {
  return formatProductWithBrand(bomFgProduct(b), { includeCode: !b.finishedVariant?.variantName });
}

function linkedFgLabel(
  fg: { name: string; code?: string; tenantBrandId?: string | null; tenantBrandName?: string | null; tenantBrand?: { name: string } | null } | null | undefined,
) {
  if (!fg) return 'this lot';
  return formatProductWithBrand({
    name: fg.name,
    code: fg.code,
    tenantBrandId: fg.tenantBrandId ?? null,
    tenantBrandName: fg.tenantBrandName ?? fg.tenantBrand?.name ?? null,
  });
}

function lotLinkedFgSummary(lot: TankLot) {
  if (lot.linkedFinishedProducts?.length) {
    return lot.linkedFinishedProducts.map((p) => linkedFgLabel(p)).join(' + ');
  }
  if (lot.linkedFinishedProduct) return linkedFgLabel(lot.linkedFinishedProduct);
  return null;
}

function productBrandId(p: Product | null | undefined) {
  return p?.tenantBrandId ?? p?.tenantBrand?.id ?? '__plant__';
}

function packItems(b: Bom): Array<{ name: string; qty: number }> {
  if (b.lines && b.lines.length > 0) {
    return b.lines.map((l) => ({
      name: l.componentProduct?.name ?? 'Material',
      qty: l.qtyPerUnit,
    }));
  }
  const spec = b.honeySpec;
  const rows: Array<{ name: string; qty: number }> = [];
  if (spec?.bottleProduct) rows.push({ name: spec.bottleProduct.name, qty: spec.bottlesPerUnit });
  if (spec?.capProduct) rows.push({ name: spec.capProduct.name, qty: spec.capsPerUnit });
  if (spec?.stickerProduct) rows.push({ name: spec.stickerProduct.name, qty: spec.stickersPerUnit });
  return rows;
}

type TankLot = {
  id: string;
  lotNo: string;
  qtyRemainingKg: number;
  avgCostPerKg: number;
  moisturePct?: number | null;
  tank?: { name: string; tankCode?: string; warehouseId?: string };
  linkedFinishedProduct?: {
    id: string;
    name: string;
    code?: string;
    tenantBrandId?: string | null;
    tenantBrandName?: string | null;
    tenantBrand?: { id: string; name: string } | null;
  } | null;
  linkedFinishedProductId?: string | null;
  linkedFinishedProductIds?: string[];
  linkedFinishedProducts?: Array<{
    id: string;
    name: string;
    code?: string;
    tenantBrandName?: string | null;
  }>;
  compatibleBomIds?: string[];
};

type FgWarehouse = {
  id: string;
  name: string;
  code?: string;
  warehouseKind?: string;
};

const FG_WAREHOUSE_KINDS = new Set(['FACTORY', 'DEPOT', 'TRANSIT']);

function isFgInwardWarehouse(w: FgWarehouse) {
  if (!w.warehouseKind) return true;
  return FG_WAREHOUSE_KINDS.has(w.warehouseKind);
}

type PackagingLine = {
  label: string;
  productId?: string;
  productName?: string;
  qty: number;
  perUnit?: number;
  unitCost: number;
  lineCost: number;
};

type PackingRun = {
  id: string;
  runNo: string;
  qtyBottles: number;
  unitCost: number;
  totalCost: number;
  costWithGst: number;
  gstAmount: number;
  gstPercent: number;
  honeyKgUsed: number;
  honeyCost: number;
  packagingCost: number;
  packedAt: string;
  tankLotNo: string | null;
  warehouseName: string | null;
  batchNo: string | null;
  productName: string | null;
  productCode?: string | null;
  tenantBrandName?: string | null;
  lotWastageClosed?: boolean;
  wastageAllocated?: number;
  trueUnitCost?: number;
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

type Preview = {
  honeyKg: number;
  honeyPerBottle?: number;
  honeyCost: number;
  packagingCost: number;
  packagingLines?: PackagingLine[];
  totalCost: number;
  gstPercent: number;
  gstAmount: number;
  costWithGst: number;
  unitCost: number;
  suggestedSellPrice: number;
  mrp: number | null;
  sellPrice: number | null;
  sufficientHoney: boolean;
};

function money(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export default function ManufacturingPackingPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const [bomId, setBomId] = useState('');
  const [tankLotId, setTankLotId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [qty, setQty] = useState('10');
  const [brandFilterId, setBrandFilterId] = useState('');
  const [packQueue, setPackQueue] = useState<Array<{ bomId: string; qtyBottles: number }>>([]);

  const bomsQ = useQuery({ queryKey: ['mfg-boms'], queryFn: manufacturingApi.boms });
  const lotsQ = useQuery({
    queryKey: ['mfg-tank-lots'],
    queryFn: () => manufacturingApi.tankLots('READY'),
  });
  const { warehouses: primaryFactories } = usePrimaryFactoryWarehouses();
  const runsQ = useQuery({ queryKey: ['mfg-packing-runs'], queryFn: manufacturingApi.packingRuns });

  const allBoms = ((bomsQ.data?.boms ?? []) as Bom[]).filter(
    (b) => b.honeySpec && packItems(b).length > 0,
  );
  const lots = (lotsQ.data?.lots ?? []) as TankLot[];
  const fgWarehouses = useMemo(
    () => (primaryFactories as FgWarehouse[]).filter(isFgInwardWarehouse),
    [primaryFactories],
  );
  const runs = (runsQ.data?.runs ?? []) as PackingRun[];

  useEffect(() => {
    const lotId = searchParams.get('lot');
    if (lotId && lots.some((l) => l.id === lotId)) {
      setTankLotId(lotId);
    }
  }, [searchParams, lots]);

  const resetForm = () => {
    setBomId('');
    setTankLotId('');
    setQty('10');
    setPackQueue([]);
  };

  const brandFilterRefs = useMemo(() => {
    const refs: MfgBrandProduct[] = [];
    for (const b of allBoms) refs.push(bomFgProduct(b));
    for (const l of lots) {
      if (l.linkedFinishedProduct) refs.push(l.linkedFinishedProduct);
    }
    return refs;
  }, [allBoms, lots]);

  const { options: brandOptions } = useMfgBrandFilterOptions(brandFilterRefs);

  const selectedLot = lots.find((l) => l.id === tankLotId);

  useEffect(() => {
    const fg = selectedLot?.linkedFinishedProduct;
    if (!fg) return;
    setBrandFilterId(fg.tenantBrandId ?? fg.tenantBrand?.id ?? '__plant__');
  }, [selectedLot?.id, selectedLot?.linkedFinishedProduct?.id]);

  const visibleLots = useMemo(() => {
    if (!brandFilterId) return lots;
    return lots.filter((l) => tankLotMatchesBrandFilter(l, brandFilterId, allBoms));
  }, [lots, brandFilterId, allBoms]);

  useEffect(() => {
    if (!tankLotId) return;
    if (!visibleLots.some((l) => l.id === tankLotId)) setTankLotId('');
  }, [visibleLots, tankLotId]);

  const boms = useMemo(
    () => bomsAvailableForTankLot(allBoms, selectedLot) as Bom[],
    [allBoms, selectedLot],
  );

  const brandScopedBoms = useMemo(() => {
    if (!brandFilterId) return boms;
    return boms.filter((b) => {
      const bid = productBrandId(b.finishedProduct ?? undefined);
      return brandFilterId === '__plant__' ? bid === '__plant__' : bid === brandFilterId;
    });
  }, [boms, brandFilterId]);

  const bomGroups = useMemo(
    () => collectBrandGroups(brandScopedBoms, (b) => bomFgProduct(b)),
    [brandScopedBoms],
  );

  const selectedBom = brandScopedBoms.find((b) => b.id === bomId) ?? boms.find((b) => b.id === bomId);

  const multiBrandAnchor = useMemo(() => {
    if (selectedBom) return selectedBom;
    for (const b of boms) {
      if (siblingBomsForMultiBrand(b, allBoms).length >= 2) return b;
    }
    return undefined;
  }, [selectedBom, boms, allBoms]);

  useEffect(() => {
    if (!tankLotId) return;
    if (bomId && brandScopedBoms.some((b) => b.id === bomId)) return;
    if (brandScopedBoms.length === 1) setBomId(brandScopedBoms[0].id);
    else if (bomId) setBomId('');
  }, [tankLotId, brandScopedBoms, bomId]);

  useEffect(() => {
    const tankWh = selectedLot?.tank?.warehouseId;
    if (tankWh && fgWarehouses.some((w) => w.id === tankWh)) {
      setWarehouseId(tankWh);
      return;
    }
    if (!warehouseId && fgWarehouses.length === 1) {
      setWarehouseId(fgWarehouses[0].id);
    }
  }, [selectedLot?.tank?.warehouseId, fgWarehouses, warehouseId]);
  const spec = selectedBom?.honeySpec;

  const maxBottles = useMemo(() => {
    if (!spec || !selectedLot) return 0;
    return Math.floor(selectedLot.qtyRemainingKg / spec.honeyPerUnitKg);
  }, [spec, selectedLot]);

  const previewQ = useQuery({
    queryKey: ['mfg-packing-preview', bomId, tankLotId, qty],
    queryFn: () =>
      manufacturingApi.previewPacking(bomId, tankLotId, Math.max(1, Number(qty) || 1)),
    enabled: bomId.length > 10 && tankLotId.length > 10 && Number(qty) > 0,
  });

  const preview = previewQ.data as Preview | undefined;
  const qtyNum = Number(qty);

  const invalidatePacking = () => {
    qc.invalidateQueries({ queryKey: ['mfg-packing-runs'] });
    qc.invalidateQueries({ queryKey: ['mfg-tank-lots'] });
    qc.invalidateQueries({ queryKey: ['mfg-tanks'] });
    qc.invalidateQueries({ queryKey: ['mfg-batches'] });
    qc.invalidateQueries({ queryKey: ['mfg-inventory'] });
  };

  const pack = useMutation({
    mutationFn: () =>
      manufacturingApi.createPackingRun({
        bomId,
        tankLotId,
        warehouseId,
        qtyBottles: Number(qty),
      }),
    onSuccess: (data) => {
      const batchNo = data.batchNo;
      const tankLotNo = data.tankLotNo;
      toast.success(
        batchNo
          ? `FG batch ${formatFgBatchNoDisplay(batchNo)} posted`
          : 'Packing complete — FG posted to stock',
        {
          description: tankLotNo
            ? `Tank lot ${tankLotNo} (honey) → new FG batch per pack run. Empty tank when done.`
            : 'When done packing this lot, use Empty tank on Tanks page for leftover honey.',
        },
      );
      resetForm();
      invalidatePacking();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Packing failed'),
  });

  const queueHoneyKg = useMemo(() => {
    let kg = 0;
    for (const line of packQueue) {
      const b = allBoms.find((x) => x.id === line.bomId);
      const per = b?.honeySpec?.honeyPerUnitKg ?? 0;
      kg += per * line.qtyBottles;
    }
    if (bomId && qtyNum > 0 && !packQueue.some((l) => l.bomId === bomId)) {
      const per = selectedBom?.honeySpec?.honeyPerUnitKg ?? 0;
      kg += per * qtyNum;
    }
    return Math.round(kg * 1000) / 1000;
  }, [packQueue, allBoms, bomId, qtyNum, selectedBom]);

  const addLinesToQueue = (lines: Array<{ bomId: string; qtyBottles: number }>) => {
    if (!tankLotId) {
      toast.error('Select tank lot first');
      return;
    }
    setPackQueue((prev) => [...prev, ...lines]);
    toast.success(`Added ${lines.length} brand line(s) to queue`);
  };

  const addLineToQueue = () => {
    if (!bomId || !tankLotId || qtyNum <= 0) {
      toast.error('Select tank lot, recipe and bottle qty first');
      return;
    }
    if (!preview?.sufficientHoney) {
      toast.error('Not enough honey in lot for this line');
      return;
    }
    setPackQueue((prev) => [...prev, { bomId, qtyBottles: qtyNum }]);
    setBomId('');
    setQty('10');
    toast.message('Added to multi-brand queue — pick next recipe or pack all');
  };

  const packBulk = useMutation({
    mutationFn: async () => {
      const lines = [...packQueue];
      if (bomId && qtyNum > 0) {
        lines.push({ bomId, qtyBottles: qtyNum });
      }
      if (!lines.length) throw new Error('Queue is empty');
      if (!tankLotId || !warehouseId) throw new Error('Select tank lot and warehouse');
      if (selectedLot && queueHoneyKg > selectedLot.qtyRemainingKg + 0.01) {
        throw new Error(`Need ${queueHoneyKg} kg honey — lot has ${selectedLot.qtyRemainingKg} kg`);
      }
      return manufacturingApi.createBulkPackingRuns({
        tankLotId,
        warehouseId,
        lines,
      });
    },
    onSuccess: (data) => {
      const summary = data.runs
        .map((r) => `${formatFgBatchNoDisplay(r.batchNo)} (${r.runNo})`)
        .join(', ');
      toast.success(`Packed ${data.lineCount} line(s)`, { description: summary });
      resetForm();
      invalidatePacking();
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Bulk pack failed'),
  });

  const qtyWithinMax = maxBottles <= 0 || qtyNum <= maxBottles;
  const canPack =
    bomId &&
    tankLotId &&
    warehouseId &&
    preview?.sufficientHoney &&
    qtyNum > 0 &&
    qtyWithinMax;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Packing"
        title="Packing & FG inward"
        subtitle="One tank lot (TL) · each pack creates a new FG batch number (per brand/SKU)"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Packing' },
        ]}
      />

      <MfgDocumentChain
        links={[
          { label: 'Can → tank', href: '/manufacturing/processing' },
          { label: 'Packing FG', active: true },
          { label: 'FG batches', href: '/manufacturing/batches' },
          { label: 'Stock ledger (FG)', href: '/manufacturing/inventory?kind=FINISHED_GOOD' },
        ]}
      />

      {allBoms.length === 0 ? (
        <MfgCard className="border-amber-200 bg-amber-50/50 text-center py-8">
          <p className="font-semibold text-amber-950">No packing recipes configured</p>
          <p className="text-sm text-amber-800 mt-2">Set bottle, cap, sticker & honey kg per bottle first.</p>
          <Link href="/manufacturing/boms" className="inline-block mt-4">
            <MfgBtn>Go to BOM / packing recipe</MfgBtn>
          </Link>
        </MfgCard>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-4">
          <MfgTraceLadder />
          <MfgGuidedPanel
            step={4}
            title="Pack sealed tank lot into FG"
            description="One tank lot · pack multiple brands at once (same fill kg) — each brand = new FG batch"
          >
            <p className="text-2xs rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-violet-950">
              <strong>Multi-brand:</strong> Leave FG unlinked when pouring (Processing) OR pick a shared tank lot here.
              Use <strong>Same product · multi-brand pack</strong> below to tick all brands and queue in one go.
            </p>
            <MfgField label="Brand (filter recipes & lots)" hint="Child brand or plant shared SKUs">
              <MfgSelect
                value={brandFilterId}
                onChange={(e) => {
                  const nextBrand = e.target.value;
                  setBrandFilterId(nextBrand);
                  setBomId('');
                  if (
                    selectedLot &&
                    selectedLot.linkedFinishedProduct &&
                    !tankLotMatchesBrandFilter(selectedLot, nextBrand, allBoms)
                  ) {
                    setTankLotId('');
                  }
                }}
                disabled={!!selectedLot?.linkedFinishedProduct}
              >
                <option value="">All brands</option>
                {brandOptions.map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </MfgSelect>
            </MfgField>

            <MfgField label="Product & packing recipe">
              <MfgSelect value={bomId} onChange={(e) => setBomId(e.target.value)}>
                <option value="">Select FG recipe…</option>
                {brandFilterId
                  ? brandScopedBoms.map((b) => (
                      <option key={b.id} value={b.id}>
                        {bomFgLabel(b)} · {b.honeySpec?.honeyPerUnitKg} kg honey/bottle
                      </option>
                    ))
                  : bomGroups.map((g) => (
                      <optgroup key={g.brandId} label={g.brandName}>
                        {g.items.map((b) => (
                          <option key={b.id} value={b.id}>
                            {bomFgLabel(b)} · {b.honeySpec?.honeyPerUnitKg} kg honey/bottle
                          </option>
                        ))}
                      </optgroup>
                    ))}
              </MfgSelect>
            </MfgField>

            {spec ? (
              <MfgCard padding="sm" className="bg-stone-50 border-stone-200 text-sm space-y-1">
                <p className="text-xs font-bold uppercase text-stone-500">Recipe per bottle</p>
                <p>Honey fill: <strong>{spec.honeyPerUnitKg} kg</strong> (from tank)</p>
                {packItems(selectedBom!).map((row) => (
                  <p key={row.name}>{row.name}: <strong>× {row.qty}</strong></p>
                ))}
                <Link href="/manufacturing/boms" className="text-xs text-emerald-700 underline">Edit recipe</Link>
              </MfgCard>
            ) : null}

            <MfgField
              label="Sealed tank lot (TL number)"
              hint="Bulk honey trace — not the FG batch; batch is created when you pack below"
            >
              <MfgSelect value={tankLotId} onChange={(e) => setTankLotId(e.target.value)}>
                <option value="">Select sealed lot…</option>
                {lots.length === 0 ? (
                  <option disabled value="">No sealed lots — seal tank first</option>
                ) : null}
                {visibleLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotNo}
                    {lotLinkedFgSummary(l)
                      ? ` · ${lotLinkedFgSummary(l)}`
                      : ' · Shared (multi-brand)'}
                    {' · '}
                    {l.tank?.tankCode ?? l.tank?.name} · {l.qtyRemainingKg} kg @ ₹{l.avgCostPerKg}/kg
                  </option>
                ))}
              </MfgSelect>
            </MfgField>

            {lots.length > 0 && visibleLots.length === 0 ? (
              <p className="text-2xs text-amber-800 rounded-lg bg-amber-50 border border-amber-100 px-3 py-2">
                No sealed lots for this brand filter — try <strong>All brands</strong>, or seal a tank lot on{' '}
                <Link href="/manufacturing/processing" className="underline font-medium">Processing</Link>.
              </p>
            ) : null}

            {selectedLot && lotLinkedFgSummary(selectedLot) ? (
              <p className="text-2xs text-emerald-800 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2">
                Linked FG: <strong>{lotLinkedFgSummary(selectedLot)}</strong>.
                {boms.length > 1
                  ? ' Pack each selected brand recipe from this lot.'
                  : ' Only matching recipes are shown (link was set at pour).'}
              </p>
            ) : selectedLot ? (
              <p className="text-2xs text-stone-600 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
                Shared tank lot — pack each brand recipe or use <strong>Same product · multi-brand pack</strong> below.
              </p>
            ) : (
              <p className="text-2xs text-stone-600 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
                Pick a sealed TL number first (shared lots work for every brand). Leave FG unlinked when sealing on Processing for multi-brand.
              </p>
            )}

            <MultiBrandPackPanel
              anchor={multiBrandAnchor}
              allBoms={allBoms}
              defaultQty={qtyNum > 0 ? qtyNum : 10}
              disabled={!tankLotId || pack.isPending || packBulk.isPending}
              onAddToQueue={addLinesToQueue}
              labelBom={(b) => bomFgLabel(b as Bom)}
            />
            {selectedLot && brandScopedBoms.length === 0 ? (
              <p className="text-2xs text-amber-800 rounded-lg bg-amber-50 border border-amber-100 px-3 py-2">
                No packing recipe for <strong>{linkedFgLabel(selectedLot.linkedFinishedProduct)}</strong>.{' '}
                <Link href="/manufacturing/boms" className="underline font-medium">Create BOM</Link> for that FG first.
              </p>
            ) : null}

            {selectedLot && spec ? (
              <div className="flex flex-wrap gap-2">
                <MfgStatTile label="Honey in lot" value={`${selectedLot.qtyRemainingKg} kg`} />
                <MfgStatTile label="Max bottles" value={maxBottles} />
                <MfgStatTile label="Per bottle" value={`${spec.honeyPerUnitKg} kg`} />
              </div>
            ) : null}

            <MfgField label="FG warehouse (factory / depot only)">
              <MfgSelect value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                <option value="">
                  {fgWarehouses.length ? 'Select factory godown…' : 'No factory warehouse — add in Warehouses'}
                </option>
                {fgWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}{w.code ? ` (${w.code})` : ''}
                    {w.warehouseKind ? ` · ${w.warehouseKind}` : ''}
                  </option>
                ))}
              </MfgSelect>
              <p className="mt-1.5 text-2xs text-stone-500">
                Retail branch stores are hidden — FG stock posts to factory/depot only.
                {selectedLot?.tank?.warehouseId && warehouseId === selectedLot.tank.warehouseId
                  ? ' Auto-selected from tank location.'
                  : ''}
              </p>
            </MfgField>

            <MfgField label="Bottles to pack">
              <MfgInput type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
              {maxBottles > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[10, 50, 100].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-emerald-50"
                      onClick={() => setQty(String(Math.min(n, maxBottles)))}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900"
                    onClick={() => setQty(String(maxBottles))}
                  >
                    Max ({maxBottles})
                  </button>
                </div>
              ) : null}
            </MfgField>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <MfgBtn
                size="lg"
                className="w-full sm:w-auto"
                disabled={!canPack || pack.isPending || packBulk.isPending}
                onClick={() => pack.mutate()}
              >
                Pack one FG batch
              </MfgBtn>
              <MfgBtn
                size="lg"
                variant="secondary"
                className="w-full sm:w-auto"
                disabled={!canPack || pack.isPending || packBulk.isPending}
                onClick={addLineToQueue}
              >
                + Add to multi-brand queue
              </MfgBtn>
            </div>

            {packQueue.length > 0 ? (
              <MfgCard padding="sm" className="border-emerald-200 bg-emerald-50/30 space-y-2">
                <p className="text-xs font-bold uppercase text-emerald-900">
                  Multi-brand queue ({packQueue.length} line{packQueue.length === 1 ? '' : 's'}) ·{' '}
                  ~{queueHoneyKg} kg honey
                </p>
                <ul className="text-sm space-y-1.5">
                  {packQueue.map((line, idx) => {
                    const b = allBoms.find((x) => x.id === line.bomId);
                    return (
                      <li
                        key={`${line.bomId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white border border-emerald-100 px-2 py-1.5"
                      >
                        <span className="min-w-0 truncate">
                          {b ? bomFgLabel(b) : 'Recipe'} · {line.qtyBottles} bottles
                        </span>
                        <button
                          type="button"
                          className="text-2xs font-semibold text-red-700 shrink-0"
                          onClick={() => setPackQueue((q) => q.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-2xs text-stone-600">
                  Same tank lot — each line gets its own <strong>FG batch</strong> (brand/SKU). Honey is deducted in order.
                </p>
                <MfgBtn
                  size="lg"
                  className="w-full"
                  disabled={
                    !tankLotId ||
                    !warehouseId ||
                    packBulk.isPending ||
                    (selectedLot && queueHoneyKg > selectedLot.qtyRemainingKg + 0.01)
                  }
                  onClick={() => packBulk.mutate()}
                >
                  Pack all queued lines ({packQueue.length}
                  {bomId && qtyNum > 0 ? ' + current' : ''})
                </MfgBtn>
              </MfgCard>
            ) : null}
          </MfgGuidedPanel>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <MfgCard className="space-y-3 bg-emerald-50/40 border-emerald-200 sticky top-4">
            <MfgSectionHeader title="Cost & materials preview" hint="Live from recipe + tank cost" />
            {previewQ.isFetching ? (
              <p className="text-sm text-stone-500">Calculating…</p>
            ) : previewQ.isError ? (
              <p className="text-sm text-red-700 font-medium rounded-lg bg-red-50 border border-red-100 px-3 py-2">
                {previewQ.error instanceof ApiError
                  ? previewQ.error.message
                  : 'Could not preview — check recipe matches tank lot'}
              </p>
            ) : !preview ? (
              <p className="text-sm text-stone-500">Select recipe, sealed lot and bottle qty</p>
            ) : (
              <>
                <dl className="text-sm space-y-2">
                  <div className="flex justify-between">
                    <dt>Honey ({preview.honeyPerBottle ?? spec?.honeyPerUnitKg} kg × {qty})</dt>
                    <dd>{preview.honeyKg} kg · {money(preview.honeyCost)}</dd>
                  </div>
                </dl>
                {preview.packagingLines && preview.packagingLines.length > 0 ? (
                  <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
                    <p className="text-2xs font-bold uppercase text-stone-500 px-3 py-2 border-b bg-stone-50">
                      Packaging consumption
                    </p>
                    <ul className="divide-y divide-stone-100 text-sm">
                      {preview.packagingLines.map((line) => (
                        <li key={line.productId + line.label} className="flex justify-between gap-2 px-3 py-2">
                          <span className="min-w-0 truncate">
                            {line.productName ?? line.label}
                            {line.perUnit != null ? (
                              <span className="text-2xs text-stone-400"> ({line.perUnit}/bottle)</span>
                            ) : null}
                          </span>
                          <span className="shrink-0 font-mono text-xs">
                            {line.qty} · {money(line.lineCost)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <dl className="text-sm space-y-2 border-t border-emerald-200 pt-2">
                  <div className="flex justify-between"><dt>Packaging total</dt><dd>{money(preview.packagingCost)}</dd></div>
                  <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(preview.totalCost)}</dd></div>
                  <div className="flex justify-between"><dt>GST {preview.gstPercent}%</dt><dd>{money(preview.gstAmount)}</dd></div>
                  <div className="flex justify-between font-bold text-emerald-900 text-base">
                    <dt>Cost / bottle</dt><dd>{money(preview.unitCost)}</dd>
                  </div>
                  <div className="flex justify-between text-emerald-800">
                    <dt>Suggested sell</dt><dd>{money(preview.suggestedSellPrice)}</dd>
                  </div>
                </dl>
                {!preview.sufficientHoney || !qtyWithinMax ? (
                  <p className="text-amber-800 text-xs font-semibold rounded-lg bg-amber-50 px-3 py-2">
                    {!qtyWithinMax
                      ? `Bottle qty exceeds lot — max ${maxBottles} bottles`
                      : `Not enough honey — max ${maxBottles} bottles from this lot`}
                  </p>
                ) : null}
              </>
            )}
          </MfgCard>
        </div>
      </div>

      <MfgCard padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <MfgSectionHeader title="Recent packing runs" hint="Last 50 runs with costing" />
          <Link href="/manufacturing/inventory?kind=FINISHED_GOOD">
            <MfgBtn variant="secondary" size="sm">View FG in stock ledger →</MfgBtn>
          </Link>
        </div>
        <MfgResponsiveTable<PackingRun>
          rows={runs}
          rowKey={(r) => r.id}
          emptyLabel="No packing runs yet — complete your first pack above"
          mobileTitle={(r) => r.runNo}
          mobileSubtitle={(r) =>
            `${formatProductWithBrand({ name: r.productName ?? 'FG', tenantBrandName: r.tenantBrandName })} · ${r.qtyBottles} bottles · ${formatDate(r.packedAt)}`
          }
          columns={[
            {
              key: 'runNo',
              label: 'Run #',
              mobilePrimary: true,
              render: (r) => <span className="font-mono text-xs font-semibold">{r.runNo}</span>,
            },
            {
              key: 'packedAt',
              label: 'Packed at',
              mobileSecondary: true,
              render: (r) => <span className="text-xs text-stone-600">{formatDate(r.packedAt)}</span>,
            },
            {
              key: 'product',
              label: 'Product',
              render: (r) => (
                <span className="font-medium">
                  {formatProductWithBrand({
                    name: r.productName ?? '—',
                    code: r.productCode,
                    tenantBrandName: r.tenantBrandName,
                  })}
                  {r.productCode ? (
                    <span className="block text-2xs text-stone-400 font-mono">{r.productCode}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'tankLot',
              label: 'Tank lot',
              render: (r) => <span className="font-mono text-xs">{r.tankLotNo ?? '—'}</span>,
            },
            {
              key: 'warehouse',
              label: 'Warehouse',
              render: (r) => r.warehouseName ?? '—',
            },
            {
              key: 'batch',
              label: 'FG batch',
              render: (r) =>
                r.batchNo ? (
                  <Link
                    href="/manufacturing/batches"
                    className="font-mono text-xs text-emerald-700 hover:underline"
                  >
                    {formatFgBatchNoDisplay(r.batchNo)}
                  </Link>
                ) : (
                  '—'
                ),
            },
            {
              key: 'qty',
              label: 'Bottles',
              align: 'right',
              render: (r) => r.qtyBottles.toLocaleString('en-IN'),
            },
            {
              key: 'honey',
              label: 'Honey',
              align: 'right',
              render: (r) => (
                <span className="text-xs">
                  {r.honeyKgUsed} kg
                  <span className="block text-stone-400">{money(r.honeyCost)}</span>
                </span>
              ),
            },
            {
              key: 'unitCost',
              label: 'Cost/bottle',
              align: 'right',
              render: (r) => (
                <span>
                  {money(r.lotWastageClosed && r.trueUnitCost ? r.trueUnitCost : r.unitCost)}
                  {r.lotWastageClosed && r.wastageAllocated ? (
                    <span className="block text-2xs text-amber-700">
                      incl. ₹{r.wastageAllocated.toLocaleString('en-IN')} wastage
                    </span>
                  ) : (
                    <span className="block text-2xs text-stone-400">+GST {money(r.costWithGst)}</span>
                  )}
                </span>
              ),
            },
            {
              key: 'total',
              label: 'Total',
              align: 'right',
              render: (r) => money(r.totalCost),
            },
          ]}
        />
      </MfgCard>
    </div>
  );
}
