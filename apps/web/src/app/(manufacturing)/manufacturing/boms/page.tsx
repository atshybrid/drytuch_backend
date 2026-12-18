'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Droplets, Package, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import {
  BomProductThumb,
  type BomProductRef,
} from '@/features/manufacturing/bom/bom-product-thumb';
import { useFgProductCatalog } from '@/features/manufacturing/branches/use-fg-product-catalog';
import {
  isHoneyRawMaterial,
  isPackagingRawMaterial,
} from '@/features/manufacturing/products/raw-material-filters';
import { formatProductWithBrand } from '@/features/manufacturing/brand-label';
import type { FgCatalogItem } from '@/features/manufacturing/branches/use-fg-product-catalog';
import { useMfgBrandFilterOptions } from '@/features/manufacturing/use-mfg-brand-filter-options';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgKpiGrid,
  MfgPageHeader,
  MfgSelect,
  MfgSectionHeader,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type Product = BomProductRef & {
  id: string;
  name: string;
  code: string;
  productKind?: string;
  rawMaterialClass?: string | null;
  honeyVariety?: string | null;
  primaryUom?: string | null;
  tenantBrandId?: string | null;
  tenantBrandName?: string | null;
  tenantBrand?: { id: string; name: string } | null;
};

type HoneySpec = {
  honeyPerUnitKg: number;
  rawHoneyName?: string | null;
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
  version: number;
  finishedProduct?: Product;
  finishedVariant?: { id: string; variantName: string; sku?: string | null } | null;
  honeySpec?: HoneySpec | null;
  lines: Array<{
    qtyPerUnit: number;
    componentProduct?: Product;
  }>;
};

type PackLineRow = {
  product?: Product | null;
  name: string;
  code?: string;
  qty: number;
};

function packLinesFromBom(b: Bom): Array<{ componentProductId: string; qtyPerUnit: string }> {
  if (b.lines.length > 0) {
    return b.lines.map((l) => ({
      componentProductId: l.componentProduct?.id ?? '',
      qtyPerUnit: String(l.qtyPerUnit),
    }));
  }
  const spec = b.honeySpec;
  const legacy: Array<{ componentProductId: string; qtyPerUnit: string }> = [];
  if (spec?.bottleProduct?.id) {
    legacy.push({ componentProductId: spec.bottleProduct.id, qtyPerUnit: String(spec.bottlesPerUnit) });
  }
  if (spec?.capProduct?.id) {
    legacy.push({ componentProductId: spec.capProduct.id, qtyPerUnit: String(spec.capsPerUnit) });
  }
  if (spec?.stickerProduct?.id) {
    legacy.push({ componentProductId: spec.stickerProduct.id, qtyPerUnit: String(spec.stickersPerUnit) });
  }
  return legacy.length > 0 ? legacy : [{ componentProductId: '', qtyPerUnit: '1' }];
}

function displayPackLines(b: Bom): PackLineRow[] {
  if (b.lines.length > 0) {
    return b.lines.map((l) => ({
      product: l.componentProduct ?? null,
      name: l.componentProduct?.name ?? 'Material',
      code: l.componentProduct?.code,
      qty: l.qtyPerUnit,
    }));
  }
  const spec = b.honeySpec;
  const rows: PackLineRow[] = [];
  if (spec?.bottleProduct) {
    rows.push({
      product: spec.bottleProduct,
      name: spec.bottleProduct.name,
      code: spec.bottleProduct.code,
      qty: spec.bottlesPerUnit,
    });
  }
  if (spec?.capProduct) {
    rows.push({
      product: spec.capProduct,
      name: spec.capProduct.name,
      code: spec.capProduct.code,
      qty: spec.capsPerUnit,
    });
  }
  if (spec?.stickerProduct) {
    rows.push({
      product: spec.stickerProduct,
      name: spec.stickerProduct.name,
      code: spec.stickerProduct.code,
      qty: spec.stickersPerUnit,
    });
  }
  return rows;
}

function isRecipeReady(b: Bom) {
  return Boolean(b.honeySpec) && (b.lines.length > 0 || displayPackLines(b).length > 0);
}

function bomBrandId(b: Bom) {
  const fp = b.finishedProduct;
  return fp?.tenantBrandId ?? fp?.tenantBrand?.id ?? '__plant__';
}

function fgDisplayLabel(b: Bom) {
  const fp = b.finishedProduct;
  const variant = b.finishedVariant?.variantName;
  const sku = b.finishedVariant?.sku;
  const name = variant
    ? sku
      ? `${fp?.name ?? 'Product'} — ${variant} (${sku})`
      : `${fp?.name ?? 'Product'} — ${variant}`
    : fp?.name ?? 'Product';
  return formatProductWithBrand(
    {
      name,
      code: !variant ? fp?.code : undefined,
      tenantBrandId: fp?.tenantBrandId ?? fp?.tenantBrand?.id ?? null,
      tenantBrandName: fp?.tenantBrandName ?? fp?.tenantBrand?.name ?? null,
    },
    { includeCode: !variant },
  );
}

type PackLine = { componentProductId: string; qtyPerUnit: string };

function applyPackProductSelect(lines: PackLine[], rowIndex: number, productId: string): PackLine[] {
  if (!productId) {
    return lines.map((l, j) => (j === rowIndex ? { ...l, componentProductId: '' } : l));
  }
  const existingIndex = lines.findIndex((l, j) => j !== rowIndex && l.componentProductId === productId);
  if (existingIndex < 0) {
    return lines.map((l, j) => (j === rowIndex ? { ...l, componentProductId: productId } : l));
  }
  const addQty = Number(lines[rowIndex].qtyPerUnit) || 1;
  const mergedQty = (Number(lines[existingIndex].qtyPerUnit) || 0) + addQty;
  const next = lines.map((l, j) =>
    j === existingIndex ? { ...l, qtyPerUnit: String(mergedQty) } : l,
  );
  const withoutDup = next.filter((_, j) => j !== rowIndex);
  return withoutDup.length > 0 ? withoutDup : [{ componentProductId: productId, qtyPerUnit: String(mergedQty) }];
}

function consolidatePackLines(lines: PackLine[]): PackLine[] {
  const map = new Map<string, number>();
  for (const l of lines) {
    if (!l.componentProductId || Number(l.qtyPerUnit) <= 0) continue;
    map.set(l.componentProductId, (map.get(l.componentProductId) ?? 0) + Number(l.qtyPerUnit));
  }
  return Array.from(map.entries()).map(([id, qty]) => ({
    componentProductId: id,
    qtyPerUnit: String(qty),
  }));
}

function BomIngredientRow({
  product,
  name,
  code,
  qty,
  qtyLabel = '/ bottle',
  accent = 'stone',
}: PackLineRow & { qtyLabel?: string; accent?: 'amber' | 'stone' }) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border px-2.5 py-2',
        accent === 'amber' ? 'border-amber-200 bg-amber-50/50' : 'border-stone-200 bg-white',
      )}
    >
      <BomProductThumb product={product ?? { name, code }} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-stone-900 truncate">{name}</p>
        {code ? <p className="text-2xs font-mono text-stone-500">{code}</p> : null}
      </div>
      <p className="text-sm font-mono font-semibold text-stone-800 shrink-0">
        {qty}
        <span className="text-2xs font-normal text-stone-500 ml-0.5">{qtyLabel}</span>
      </p>
    </div>
  );
}

function BomRecipeCard({
  bom,
  honeyProduct,
  onEdit,
}: {
  bom: Bom;
  honeyProduct?: Product | null;
  onEdit: () => void;
}) {
  const packLines = displayPackLines(bom);

  return (
    <MfgCard className="overflow-hidden border-stone-200 p-0">
      <div className="flex gap-3 p-4 border-b border-stone-100 bg-gradient-to-br from-emerald-50/80 to-white">
        <BomProductThumb product={bom.finishedProduct} size="lg" label={bom.finishedProduct?.name} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold text-stone-900 truncate">{fgDisplayLabel(bom)}</p>
              <p className="text-xs text-stone-500 mt-0.5">
                v{bom.version} · {bom.name || bom.finishedVariant?.sku || bom.finishedProduct?.code}
              </p>
            </div>
            <MfgStatusChip status="READY" />
          </div>
          <p className="text-2xs text-emerald-800 mt-2 font-medium">
            {packLines.length} packaging item(s) · {bom.honeySpec?.honeyPerUnitKg ?? '—'} kg honey/bottle
          </p>
        </div>
      </div>

      {bom.honeySpec ? (
        <div className="px-4 py-3 space-y-2 border-b border-stone-100">
          <p className="text-2xs font-bold uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
            <Droplets size={12} aria-hidden />
            Raw honey fill
          </p>
          <BomIngredientRow
            product={honeyProduct ?? undefined}
            name={honeyProduct?.name ?? bom.honeySpec.rawHoneyName ?? 'Bulk raw honey'}
            code={honeyProduct?.code ?? 'RAW HONEY'}
            qty={Number(bom.honeySpec.honeyPerUnitKg)}
            qtyLabel="kg / bottle"
            accent="amber"
          />
        </div>
      ) : null}

      <div className="px-4 py-3 space-y-2">
        <p className="text-2xs font-bold uppercase tracking-wide text-stone-500 flex items-center gap-1.5">
          <Package size={12} aria-hidden />
          Packaging per bottle
        </p>
        {packLines.map((row) => (
          <BomIngredientRow key={`${row.code ?? row.name}-${row.qty}`} {...row} />
        ))}
      </div>

      <div className="px-4 pb-4">
        <MfgBtn size="sm" variant="secondary" className="w-full" onClick={onEdit}>
          Edit recipe
        </MfgBtn>
      </div>
    </MfgCard>
  );
}

function fgCatalogBrandGroups(items: FgCatalogItem[]) {
  const groups = new Map<string, { brandName: string; items: FgCatalogItem[] }>();
  for (const v of items) {
    const brandId = v.tenantBrandId ?? '__plant__';
    const brandName =
      brandId === '__plant__' ? 'Plant / shared' : v.tenantBrandName?.trim() || 'Brand';
    const bucket = groups.get(brandId) ?? { brandName, items: [] };
    bucket.items.push(v);
    groups.set(brandId, bucket);
  }
  return [...groups.entries()]
    .map(([brandId, v]) => ({ brandId, brandName: v.brandName, items: v.items }))
    .sort((a, b) => a.brandName.localeCompare(b.brandName));
}

export default function ManufacturingBomsPage() {
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [brandFilterId, setBrandFilterId] = useState('');

  const bomsQ = useQuery({ queryKey: ['mfg-boms'], queryFn: manufacturingApi.boms });
  const fgCatalogQ = useFgProductCatalog();
  const rawQ = useQuery({
    queryKey: ['mfg-products-raw'],
    queryFn: () => manufacturingApi.products({ kind: 'RAW_MATERIAL' }),
  });

  const boms = (bomsQ.data?.boms ?? []) as Bom[];
  const fgVariants = fgCatalogQ.catalog;
  const rawProducts = (rawQ.data?.products ?? []) as Product[];
  const packProducts = useMemo(
    () => rawProducts.filter((p) => isPackagingRawMaterial(p)),
    [rawProducts],
  );
  const honeyProducts = useMemo(
    () => rawProducts.filter((p) => isHoneyRawMaterial(p)),
    [rawProducts],
  );

  const productImageMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const v of fgVariants) {
      if (!map.has(v.productId)) {
        map.set(v.productId, { id: v.productId, name: v.productName, code: v.sku ?? '' });
      }
    }
    for (const p of rawProducts) map.set(p.id, p);
    return map;
  }, [fgVariants, rawProducts]);

  const variantsWithBom = useMemo(
    () => new Set(boms.map((b) => b.finishedVariant?.id).filter(Boolean) as string[]),
    [boms],
  );

  const [form, setForm] = useState({
    finishedVariantId: '',
    name: '',
    rawHoneyProductId: '',
    honeyPerUnitKg: '0.25',
    packLines: [{ componentProductId: '', qtyPerUnit: '1' }],
  });

  const resetForm = () => {
    setForm({
      finishedVariantId: '',
      name: '',
      rawHoneyProductId: '',
      honeyPerUnitKg: '0.25',
      packLines: [{ componentProductId: '', qtyPerUnit: '1' }],
    });
  };

  const brandFilterRefs = useMemo(() => {
    const refs: Array<{
      tenantBrandId?: string | null;
      tenantBrandName?: string | null;
    }> = [];
    for (const b of boms) {
      const fp = b.finishedProduct;
      if (fp) refs.push(fp);
    }
    for (const v of fgVariants) {
      refs.push({
        tenantBrandId: v.tenantBrandId,
        tenantBrandName: v.tenantBrandName,
      });
    }
    return refs;
  }, [boms, fgVariants]);

  const { options: brandOptions } = useMfgBrandFilterOptions(brandFilterRefs);

  const bomsForBrand = useMemo(() => {
    if (!brandFilterId) return boms;
    return boms.filter((b) => {
      const id = bomBrandId(b);
      return brandFilterId === '__plant__' ? id === '__plant__' : id === brandFilterId;
    });
  }, [boms, brandFilterId]);

  const fgCatalogForForm = useMemo(() => {
    if (!brandFilterId) return fgVariants;
    if (brandFilterId === '__plant__') {
      return fgVariants.filter((v) => !v.tenantBrandId);
    }
    return fgVariants.filter((v) => v.tenantBrandId === brandFilterId);
  }, [fgVariants, brandFilterId]);

  const fgCatalogGroups = useMemo(() => fgCatalogBrandGroups(fgVariants), [fgVariants]);

  const loadBom = (b: Bom) => {
    setEditingId(b.id);
    setShowNew(true);
    const id = bomBrandId(b);
    if (id !== '__plant__') setBrandFilterId(id);
    else setBrandFilterId('__plant__');
    const spec = b.honeySpec;
    const rawHoneyProductId =
      rawProducts.filter(isHoneyRawMaterial).find(
        (p) =>
          spec?.rawHoneyName &&
          p.name.toLowerCase() === spec.rawHoneyName.toLowerCase(),
      )?.id ?? '';
    setForm({
      finishedVariantId: b.finishedVariant?.id ?? '',
      name: b.name ?? '',
      rawHoneyProductId,
      honeyPerUnitKg: spec ? String(spec.honeyPerUnitKg) : '0.5',
      packLines: packLinesFromBom(b),
    });
  };

  const saveRecipe = useMutation({
    mutationFn: async () => {
      const fgPick = fgVariants.find((v) => v.variantId === form.finishedVariantId);
      if (!fgPick) throw new ApiError(400, 'Select finished product variation');
      if (!form.rawHoneyProductId) throw new ApiError(400, 'Select bulk raw honey product');
      const honeyKg = Number(form.honeyPerUnitKg);
      if (honeyKg <= 0) throw new ApiError(400, 'Honey fill weight must be > 0');

      const packLines = consolidatePackLines(form.packLines).map((l) => ({
        componentProductId: l.componentProductId,
        qtyPerUnit: Number(l.qtyPerUnit),
      }));
      if (packLines.length === 0) {
        throw new ApiError(400, 'Add at least one packaging item with qty');
      }

      let bomId = editingId;
      if (!bomId) {
        const created = await manufacturingApi.createBom({
          finishedProductId: fgPick.productId,
          finishedVariantId: fgPick.variantId,
          name: form.name.trim() || undefined,
          lines: packLines,
        });
        bomId = (created as { bom: { id: string } }).bom.id;
      } else {
        await manufacturingApi.updateBom(bomId, {
          name: form.name.trim() || undefined,
          lines: packLines,
        });
      }

      const rawHoney = honeyProducts.find((p) => p.id === form.rawHoneyProductId);
      await manufacturingApi.upsertHoneyBomSpec(bomId, {
        honeyPerUnitKg: honeyKg,
        rawHoneyName: rawHoney?.name,
      });
      return bomId;
    },
    onSuccess: () => {
      toast.success('Packing recipe saved — ready for Packing & FG');
      setShowNew(false);
      setEditingId(null);
      resetForm();
      qc.invalidateQueries({ queryKey: ['mfg-boms'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const configured = useMemo(() => bomsForBrand.filter(isRecipeReady), [bomsForBrand]);
  const pending = useMemo(() => bomsForBrand.filter((b) => !isRecipeReady(b)), [bomsForBrand]);
  const totalPackItems = useMemo(
    () => configured.reduce((s, b) => s + displayPackLines(b).length, 0),
    [configured],
  );

  const selectedFgVariant = fgVariants.find((v) => v.variantId === form.finishedVariantId);
  const selectedFg = selectedFgVariant
    ? productImageMap.get(selectedFgVariant.productId)
    : undefined;
  const selectedHoney = productImageMap.get(form.rawHoneyProductId);

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Masters"
        title="Packing recipes (BOM)"
        subtitle="Visual recipe per FG — honey fill + packaging with product images"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'BOM' },
        ]}
        action={
          <MfgBtn
            onClick={() => {
              setEditingId(null);
              resetForm();
              setShowNew(true);
            }}
          >
            <Plus size={16} /> New packing recipe
          </MfgBtn>
        }
      />

      <MfgKpiGrid
        items={[
          {
            label: 'Ready recipes',
            value: String(configured.length),
            hint: brandFilterId ? 'In selected brand' : 'Can use in packing',
            tone: 'ok',
          },
          {
            label: 'Packaging lines',
            value: String(totalPackItems),
            hint: brandFilterId ? 'Ready recipes only' : 'Across all recipes',
          },
          {
            label: 'Needs setup',
            value: String(pending.length),
            hint: 'Missing honey spec',
            tone: pending.length > 0 ? 'warn' : 'default',
          },
        ]}
      />

      <MfgCard padding="sm" className="flex flex-wrap items-end gap-4">
        <div className="min-w-[220px] flex-1">
        <MfgField
          label="Brand"
          hint="Filter recipe cards & new-recipe FG list"
        >
          <MfgSelect
            value={brandFilterId}
            onChange={(e) => {
              setBrandFilterId(e.target.value);
              if (!editingId) {
                setForm((f) => ({ ...f, finishedVariantId: '' }));
              }
            }}
          >
            <option value="">All brands</option>
            {brandOptions.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </MfgSelect>
        </MfgField>
        </div>
        {brandFilterId ? (
          <MfgBtn size="sm" variant="secondary" onClick={() => setBrandFilterId('')}>
            Clear brand filter
          </MfgBtn>
        ) : null}
      </MfgCard>

      {showNew ? (
        <MfgCard className="space-y-5 border-emerald-200">
          <MfgSectionHeader
            title={editingId ? 'Edit packing recipe' : 'New packing recipe'}
            hint="Per 1 finished bottle/jar"
          />

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
            <BomProductThumb product={selectedFg} size="lg" />
            <div className="min-w-0 flex-1">
              <MfgField
                label="Finished product (FG variation)"
                hint="One packing recipe per size — e.g. Rose Petal 250 GM, 500 GM"
              >
                <MfgSelect
                  value={form.finishedVariantId}
                  onChange={(e) => {
                    const pick = fgVariants.find((v) => v.variantId === e.target.value);
                    if (pick?.tenantBrandId) setBrandFilterId(pick.tenantBrandId);
                    else if (pick) setBrandFilterId('__plant__');
                    setForm({ ...form, finishedVariantId: e.target.value });
                  }}
                  disabled={!!editingId}
                >
                  <option value="">Select variation…</option>
                  {brandFilterId
                    ? fgCatalogForForm.map((v) => (
                        <option
                          key={v.variantId}
                          value={v.variantId}
                          disabled={!editingId && variantsWithBom.has(v.variantId)}
                        >
                          {v.label}
                          {!editingId && variantsWithBom.has(v.variantId) ? ' · recipe exists' : ''}
                        </option>
                      ))
                    : fgCatalogGroups.map((g) => (
                        <optgroup key={g.brandId} label={g.brandName}>
                          {g.items.map((v) => (
                            <option
                              key={v.variantId}
                              value={v.variantId}
                              disabled={!editingId && variantsWithBom.has(v.variantId)}
                            >
                              {v.label}
                              {!editingId && variantsWithBom.has(v.variantId) ? ' · recipe exists' : ''}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                </MfgSelect>
              </MfgField>
            </div>
          </div>

          <MfgField label="Recipe name (optional)">
            <MfgInput
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. 500g jar standard"
            />
          </MfgField>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <p className="text-xs font-bold uppercase text-amber-900">Raw honey (from tank at packing)</p>
            <div className="flex flex-wrap items-end gap-3">
              <BomProductThumb product={selectedHoney} size="md" />
              <div className="flex-1 min-w-[200px]">
                <MfgField label="Bulk raw honey product">
                  <MfgSelect
                    value={form.rawHoneyProductId}
                    onChange={(e) => setForm({ ...form, rawHoneyProductId: e.target.value })}
                  >
                    <option value="">
                      {honeyProducts.length
                        ? 'Select raw honey…'
                        : 'No bulk honey products — create RM first'}
                    </option>
                    {honeyProducts.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                    ))}
                  </MfgSelect>
                  {honeyProducts.length === 0 ? (
                    <p className="mt-1.5 text-2xs text-amber-800">
                      Add a raw material like <strong>Natural Honey</strong> or <strong>RM-CAN-Natural Honey</strong>{' '}
                      (Catalog → Products, kind: Raw material). GRN/QC cans use this product.
                    </p>
                  ) : (
                    <p className="mt-1.5 text-2xs text-stone-500">
                      Same product as honey GRN / QC cans — links tank processing to this FG.
                    </p>
                  )}
                </MfgField>
              </div>
              <div className="w-full sm:w-36">
                <MfgField label="Honey kg / bottle">
                  <MfgInput
                    type="number"
                    step="0.001"
                    value={form.honeyPerUnitKg}
                    onChange={(e) => setForm({ ...form, honeyPerUnitKg: e.target.value })}
                  />
                </MfgField>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase text-stone-500">Packaging per bottle</p>
              <MfgBtn
                size="sm"
                variant="secondary"
                disabled={form.packLines.some((l) => !l.componentProductId)}
                onClick={() => {
                  if (form.packLines.some((l) => !l.componentProductId)) {
                    toast.message('Finish empty row first');
                    return;
                  }
                  setForm({
                    ...form,
                    packLines: [...form.packLines, { componentProductId: '', qtyPerUnit: '1' }],
                  });
                }}
              >
                + Add item
              </MfgBtn>
            </div>
            {form.packLines.map((line, i) => {
              const selected = packProducts.find((p) => p.id === line.componentProductId);
              const usedElsewhere = new Set(
                form.packLines
                  .filter((_, j) => j !== i && form.packLines[j].componentProductId)
                  .map((l) => l.componentProductId),
              );
              return (
                <div
                  key={`${i}-${line.componentProductId || 'empty'}`}
                  className="grid gap-2 sm:grid-cols-[auto_1fr_5rem_auto] items-center rounded-xl border border-stone-200 bg-stone-50/50 p-2"
                >
                  <BomProductThumb product={selected} size="sm" />
                  <MfgSelect
                    value={line.componentProductId}
                    onChange={(e) => {
                      const productId = e.target.value;
                      const hadDuplicate =
                        productId &&
                        form.packLines.some((l, j) => j !== i && l.componentProductId === productId);
                      setForm({
                        ...form,
                        packLines: applyPackProductSelect(form.packLines, i, productId),
                      });
                      if (hadDuplicate) toast.success('Same item — qty merged');
                    }}
                  >
                    <option value="">Select packing item…</option>
                    {packProducts.map((p) => (
                      <option key={p.id} value={p.id} disabled={usedElsewhere.has(p.id)}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </MfgSelect>
                  <MfgInput
                    type="number"
                    min={0}
                    step="0.01"
                    title="Qty per bottle"
                    value={line.qtyPerUnit}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        packLines: form.packLines.map((l, j) =>
                          j === i ? { ...l, qtyPerUnit: e.target.value } : l,
                        ),
                      })
                    }
                  />
                  {form.packLines.length > 1 ? (
                    <button
                      type="button"
                      className="text-xs text-red-600 px-2 min-h-10"
                      onClick={() =>
                        setForm({
                          ...form,
                          packLines: form.packLines.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove
                    </button>
                  ) : (
                    <span className="w-14 hidden sm:block" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <MfgBtn onClick={() => saveRecipe.mutate()} disabled={saveRecipe.isPending}>
              Save packing recipe
            </MfgBtn>
            <MfgBtn
              variant="secondary"
              onClick={() => {
                setShowNew(false);
                setEditingId(null);
                resetForm();
              }}
            >
              Cancel
            </MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {configured.map((b) => {
          const enriched: Bom = {
            ...b,
            finishedProduct: b.finishedProduct
              ? { ...b.finishedProduct, ...productImageMap.get(b.finishedProduct.id) }
              : b.finishedProduct,
            lines: b.lines.map((l) => ({
              ...l,
              componentProduct: l.componentProduct
                ? { ...l.componentProduct, ...productImageMap.get(l.componentProduct.id) }
                : l.componentProduct,
            })),
          };
          const honeyMatch = b.honeySpec?.rawHoneyName
            ? honeyProducts.find(
                (p) => p.name.toLowerCase() === b.honeySpec!.rawHoneyName!.toLowerCase(),
              )
            : null;
          return (
            <BomRecipeCard
              key={b.id}
              bom={enriched}
              honeyProduct={honeyMatch}
              onEdit={() => loadBom(b)}
            />
          );
        })}
      </div>

      {configured.length === 0 && !bomsQ.isLoading ? (
        <MfgCard className="text-center py-10 text-stone-500">
          {brandFilterId
            ? 'No packing recipes for this brand — try another brand or create a new recipe.'
            : (
              <>
                No packing recipes yet. Click <strong>New packing recipe</strong> above.
              </>
            )}
        </MfgCard>
      ) : null}

      {pending.length > 0 ? (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/40">
          <MfgSectionHeader title="BOMs missing packing spec" hint="Complete recipe to use in Packing" />
          <ul className="text-sm space-y-2">
            {pending.map((b) => (
              <li key={b.id} className="flex justify-between items-center gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <BomProductThumb
                    product={
                      b.finishedProduct
                        ? { ...b.finishedProduct, ...productImageMap.get(b.finishedProduct.id) }
                        : null
                    }
                    size="sm"
                  />
                  <span className="truncate">{fgDisplayLabel(b)}</span>
                </div>
                <MfgBtn size="sm" onClick={() => loadBom(b)}>Configure</MfgBtn>
              </li>
            ))}
          </ul>
        </MfgCard>
      ) : null}
    </div>
  );
}
