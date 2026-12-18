'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Layers, Pencil, Plus, Search, Trash2, ChevronLeft, ChevronRight, Package, Droplets, Boxes } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
  MfgTabs,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgResponsiveTable } from '@/components/manufacturing/mfg-responsive-data';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { TenantBrandPicker } from '@/components/manufacturing/tenant-brand-picker';
import {
  defaultPrimaryUomForRawClass,
  defaultSecondaryUomForRawClass,
  primaryUomOptions,
  secondaryUomOptions,
} from '@/features/manufacturing/products/mfg-uom-options';

type ProductVariant = {
  id: string;
  variantName: string;
  sku: string | null;
  barcode: string | null;
  imageUrl?: string | null;
  netQuantity: number;
  primaryUom?: string | null;
  caseLabelPrefix?: string | null;
  mrp: number | null;
  sellingPrice: number | null;
  isActive: boolean;
  stockOnHand: number;
  casePacks?: CasePack[];
};

type CasePack = {
  id: string;
  caseName: string;
  heightCm: number | null;
  breadthCm: number | null;
  lengthCm: number | null;
  unitsPerCase: number;
  labelPrefix?: string | null;
  isDefault: boolean;
};

type FgVariantDraft = {
  key: string;
  variantName: string;
  sku: string;
  skuAuto: boolean;
  barcode: string;
  primaryUom: string;
  netQuantity: string;
  mrp: string;
  discountPct: string;
  sellingPrice: string;
  caseLabelPrefix: string;
  imageUrl: string;
  casePacks: CasePackDraft[];
};

type PackagingVariantDraft = {
  key: string;
  variantName: string;
  sku: string;
  barcode: string;
  netQuantity: string;
  sizeUom: string;
  mrp: string;
  discountPct: string;
  sellingPrice: string;
};

function emptyPackagingVariant(): PackagingVariantDraft {
  return {
    key: Math.random().toString(36).slice(2),
    variantName: '',
    sku: '',
    barcode: '',
    netQuantity: '',
    sizeUom: 'GM',
    mrp: '',
    discountPct: '',
    sellingPrice: '',
  };
}

function defaultPackagingVariants(): PackagingVariantDraft[] {
  return [emptyPackagingVariant()];
}

function productSupportsVariations(p: Product) {
  return p.productKind === 'FINISHED_GOOD' || p.rawMaterialClass === 'PACKAGING';
}

function isPlaceholderVariantName(name: string | null | undefined): boolean {
  const n = (name ?? '').trim().toLowerCase();
  return n === '' || n === 'default' || n === 'standard';
}

/** Size variants to list in catalog (excludes lone "Default" SKU). */
function listedVariants(p: Product): ProductVariant[] {
  const vars = p.variants ?? [];
  if (vars.length === 0) return [];
  if (vars.length === 1 && isPlaceholderVariantName(vars[0].variantName)) return [];
  return vars;
}

function variantSizeLabel(v: ProductVariant): string {
  if (v.netQuantity && v.primaryUom) return `${v.netQuantity} ${v.primaryUom}`;
  return v.variantName;
}

type CatalogLine = {
  key: string;
  product: Product;
  variant: ProductVariant | null;
};

/** Show marketing name — hide FG-BRAND- code-style prefixes in the grid. */
function catalogProductDisplayName(p: Product): string {
  const raw = p.name.trim();
  if (!raw) return 'Product';
  const brandCode = p.tenantBrandCode?.trim();
  if (brandCode) {
    const prefix = `FG-${brandCode.toUpperCase()}-`;
    if (raw.toUpperCase().startsWith(prefix)) {
      return humanizeCatalogSlug(raw.slice(prefix.length));
    }
  }
  if (/^FG-[A-Z0-9]+-/i.test(raw)) {
    return humanizeCatalogSlug(raw.replace(/^FG-[A-Z0-9]+-/i, ''));
  }
  if (raw.toUpperCase() === p.code.trim().toUpperCase()) {
    return humanizeCatalogSlug(raw.replace(/^FG-/i, '').replace(/^RM-[A-Z]+-/i, ''));
  }
  return raw;
}

function humanizeCatalogSlug(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function catalogVariationLabel(p: Product, v: ProductVariant | null): string | null {
  if (!v) return null;
  const size = variantSizeLabel(v);
  const name = v.variantName?.trim();
  if (name && !isPlaceholderVariantName(name) && name.toLowerCase() !== size.toLowerCase()) {
    return `${name} · ${size}`;
  }
  return size || name || null;
}

function catalogLineImageUrl(line: CatalogLine): string | null {
  const url = line.variant?.imageUrl?.trim() || line.product.imageUrl?.trim();
  return url ? resolveProductImageUrl(url) : null;
}

function catalogLinesFromProducts(products: Product[]): CatalogLine[] {
  const lines: CatalogLine[] = [];
  for (const p of products) {
    const vars = listedVariants(p);
    if (vars.length === 0) {
      lines.push({ key: p.id, product: p, variant: null });
      continue;
    }
    for (const v of vars) {
      lines.push({ key: v.id, product: p, variant: v });
    }
  }
  return lines;
}

type CatalogBrandGroup = {
  key: string;
  label: string;
  code: string | null;
  lines: CatalogLine[];
};

function groupCatalogLinesByBrand(lines: CatalogLine[]): CatalogBrandGroup[] {
  const map = new Map<string, CatalogBrandGroup>();
  for (const line of lines) {
    const p = line.product;
    const isFg = p.productKind === 'FINISHED_GOOD';
    const key = isFg ? p.tenantBrandId ?? '__unbranded__' : '__non_fg__';
    const label = isFg ? p.tenantBrandName ?? 'Unbranded FG' : 'Raw & other';
    const code = isFg ? p.tenantBrandCode ?? null : null;
    const group = map.get(key) ?? { key, label, code, lines: [] };
    group.lines.push(line);
    map.set(key, group);
  }
  const groups = [...map.values()];
  groups.sort((a, b) => {
    if (a.key === '__non_fg__') return 1;
    if (b.key === '__non_fg__') return -1;
    if (a.key === '__unbranded__') return 1;
    if (b.key === '__unbranded__') return -1;
    return a.label.localeCompare(b.label);
  });
  for (const g of groups) {
    g.lines.sort((x, y) => {
      const byName = catalogProductDisplayName(x.product).localeCompare(
        catalogProductDisplayName(y.product),
      );
      if (byName !== 0) return byName;
      return (x.variant?.variantName ?? '').localeCompare(y.variant?.variantName ?? '');
    });
  }
  return groups;
}

function ProductCatalogThumb({ src, alt }: { src: string | null; alt: string }) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="size-11 shrink-0 rounded-lg border border-stone-200 object-cover bg-stone-50"
      />
    );
  }
  return (
    <div
      className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-stone-200 bg-stone-50 text-stone-400"
      aria-hidden
    >
      <Package size={18} />
    </div>
  );
}

type CatalogLinesTableProps = {
  lines: CatalogLine[];
  onAddVariation: (p: Product) => void;
  onClone: (p: Product) => void;
  onEdit: (p: Product) => void;
  onEditVariant: (p: Product, v: ProductVariant) => void;
  onDelete: (p: Product) => void;
};

function CatalogLinesTable({
  lines,
  onAddVariation,
  onClone,
  onEdit,
  onEditVariant,
  onDelete,
}: CatalogLinesTableProps) {
  return (
    <MfgResponsiveTable<CatalogLine>
      rows={lines}
      rowKey={(line) => line.key}
      emptyLabel="No lines"
      mobileTitle={(line) => {
        const title = catalogProductDisplayName(line.product);
        const varLabel = catalogVariationLabel(line.product, line.variant);
        return varLabel ? `${title} · ${varLabel}` : title;
      }}
      mobileSubtitle={(line) =>
        line.product.tenantBrandName && line.product.productKind === 'FINISHED_GOOD'
          ? line.product.tenantBrandName
          : kindLabel(line.product)
      }
      mobileActions={(line) => {
        const p = line.product;
        return (
          <div className="flex gap-1">
            {productSupportsVariations(p) ? (
              <button
                type="button"
                onClick={() => onAddVariation(p)}
                className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50"
                aria-label="Add variation"
              >
                <Layers size={16} />
              </button>
            ) : null}
            {p.productKind === 'FINISHED_GOOD' ? (
              <button
                type="button"
                onClick={() => onClone(p)}
                className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"
                aria-label="Copy to other brands"
                title="Copy to other brands"
              >
                <Copy size={16} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() =>
                line.variant ? onEditVariant(p, line.variant) : onEdit(p)
              }
              className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
              aria-label="Edit"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(p)}
              className="rounded-lg p-2 text-red-500 hover:bg-red-50"
              aria-label="Delete"
            >
              <Trash2 size={16} />
            </button>
          </div>
        );
      }}
      columns={[
        {
          key: 'item',
          label: 'Item',
          mobilePrimary: true,
          render: (line) => {
            const title = catalogProductDisplayName(line.product);
            const varLabel = catalogVariationLabel(line.product, line.variant);
            const img = catalogLineImageUrl(line);
            return (
              <div className="flex min-w-[10rem] items-center gap-3">
                <ProductCatalogThumb src={img} alt={title} />
                <div className="min-w-0">
                  <p className="font-semibold text-stone-900 leading-snug">{title}</p>
                  {varLabel ? (
                    <p className="mt-0.5 text-sm font-medium text-emerald-800">{varLabel}</p>
                  ) : (
                    <p className="mt-0.5 text-sm text-stone-500">Standard pack</p>
                  )}
                </div>
              </div>
            );
          },
        },
        {
          key: 'type',
          label: 'Type',
          mobileSecondary: true,
          render: (line) => {
            const p = line.product;
            return (
              <div className="space-y-1">
                <MfgStatusChip status={p.productKind} />
                {p.rawMaterialClass === 'HONEY' && p.honeyVariety ? (
                  <p className="text-xs text-amber-800">{p.honeyVariety}</p>
                ) : null}
                {p.finishType ? (
                  <p className="text-xs text-stone-500">{p.finishType.replace(/_/g, ' ')}</p>
                ) : null}
              </div>
            );
          },
        },
        {
          key: 'pricing',
          label: 'Pricing',
          align: 'right',
          render: (line) => {
            const p = line.product;
            const v = line.variant;
            return (
              <div className="text-right text-xs tabular-nums">
                {p.productKind === 'RAW_MATERIAL' && p.buyPrice != null && !v ? (
                  <p className="font-medium text-emerald-800">Buy ₹{p.buyPrice}</p>
                ) : null}
                {p.productKind === 'FINISHED_GOOD' ? (
                  <>
                    <p>MRP ₹{v?.mrp ?? p.mrp ?? '—'}</p>
                    <p className="text-stone-500">Sell ₹{v?.sellingPrice ?? p.sellPrice ?? '—'}</p>
                  </>
                ) : null}
                {p.hsnCode ? <p className="text-stone-400">HSN {p.hsnCode}</p> : null}
              </div>
            );
          },
        },
        {
          key: 'stock',
          label: 'Stock',
          align: 'right',
          render: (line) => (
            <span className="font-medium tabular-nums text-stone-800">
              {line.variant?.stockOnHand ?? line.product.stockOnHand}
            </span>
          ),
        },
        {
          key: 'actions',
          label: '',
          align: 'right',
          render: (line) => {
            const p = line.product;
            return (
              <div className="flex justify-end gap-1">
                {productSupportsVariations(p) ? (
                  <button
                    type="button"
                    onClick={() => onAddVariation(p)}
                    className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-800"
                    title="Add variation"
                    aria-label="Add variation"
                  >
                    <Layers size={15} />
                  </button>
                ) : null}
                {p.productKind === 'FINISHED_GOOD' ? (
                  <button
                    type="button"
                    onClick={() => onClone(p)}
                    className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"
                    title="Copy to other brands"
                    aria-label="Copy to other brands"
                  >
                    <Copy size={15} />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    line.variant ? onEditVariant(p, line.variant) : onEdit(p)
                  }
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-emerald-50 hover:text-emerald-700"
                  title="Edit"
                  aria-label="Edit"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(p)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  title="Delete"
                  aria-label="Delete"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          },
        },
      ]}
    />
  );
}

function productSearchHaystack(p: Product): string {
  const vars = p.variants ?? [];
  return [
    p.name,
    p.code,
    p.honeyVariety,
    p.categoryLabel,
    ...vars.map((v) => v.variantName),
    ...vars.map((v) => v.sku),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

type VariantDraft = {
  variantName: string;
  sku: string;
  barcode: string;
  primaryUom: string;
  netQuantity: string;
  mrp: string;
  discountPct: string;
  sellingPrice: string;
  caseLabelPrefix: string;
  caseName: string;
  unitsPerCase: string;
  imageUrl: string;
};

type CasePackDraft = {
  caseName: string;
  heightCm: string;
  breadthCm: string;
  lengthCm: string;
  unitsPerCase: string;
};

type Product = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  imageUrl?: string | null;
  isActive: boolean;
  categoryName: string | null;
  productKind: string;
  defaultVariantId: string | null;
  buyPrice: number | null;
  mrp: number | null;
  sellPrice: number | null;
  discountPct: number | null;
  hsnCode: string | null;
  gstPercent: number | null;
  isGstApplicable: boolean;
  primaryUom: string | null;
  secondaryUom: string | null;
  secondaryUomFactor: number | null;
  sourceLevel: string | null;
  honeyVariety: string | null;
  rawMaterialClass: string | null;
  finishType: string | null;
  categoryLabel: string | null;
  categoryId: string | null;
  unitsPerCase: number | null;
  caseLabelPrefix: string | null;
  videoUrl?: string | null;
  stockOnHand: number;
  tenantBrandId: string | null;
  tenantBrandName: string | null;
  tenantBrandCode?: string | null;
  variants: ProductVariant[];
};

type CreateStep = 'type' | 'form';

type ProductKindPick = 'FINISHED_GOOD' | 'RAW_MATERIAL';

type TabId = 'all' | 'raw_honey' | 'raw_packaging' | 'finished' | 'trading';

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'raw_honey', label: 'Raw honey' },
  { id: 'raw_packaging', label: 'Packaging' },
  { id: 'finished', label: 'Finished' },
  { id: 'trading', label: 'Trading' },
];

const FINISH_TYPES = [
  { value: '', label: '— Select —' },
  { value: 'BOTTLE', label: 'Bottle' },
  { value: 'POUCH', label: 'Pouch' },
  { value: 'PACKET', label: 'Packet' },
  { value: 'JAR', label: 'Jar' },
  { value: 'GIFT_BOX', label: 'Gift box' },
  { value: 'BULK', label: 'Bulk' },
];

const PRIMARY_UOMS = [
  { value: 'GM', label: 'Grams (g)' },
  { value: 'KG', label: 'Kilogram (kg)' },
  { value: 'PCS', label: 'Pieces (pcs)' },
];

function roundInr2(n: number) {
  return Math.round(n * 100) / 100;
}

function sellFromMrpDiscount(mrp: number, discountPct: number) {
  if (!mrp || mrp <= 0) return 0;
  return roundInr2(mrp * (1 - discountPct / 100));
}

function discountFromMrpSell(mrp: number, sell: number) {
  if (!mrp || mrp <= 0) return 0;
  return roundInr2((1 - sell / mrp) * 100);
}

function emptyCasePack(): CasePackDraft {
  return { caseName: 'Standard carton', heightCm: '', breadthCm: '', lengthCm: '', unitsPerCase: '12' };
}

function emptyFgVariant(): FgVariantDraft {
  return {
    key: Math.random().toString(36).slice(2),
    variantName: '',
    sku: '',
    skuAuto: true,
    barcode: '',
    primaryUom: 'GM',
    netQuantity: '',
    mrp: '',
    discountPct: '',
    sellingPrice: '',
    caseLabelPrefix: 'Vedic Hivery',
    imageUrl: '',
    casePacks: [emptyCasePack()],
  };
}

function emptyVariantDraft(): VariantDraft {
  return {
    variantName: '',
    sku: '',
    barcode: '',
    primaryUom: 'GM',
    netQuantity: '',
    mrp: '',
    discountPct: '',
    sellingPrice: '',
    caseLabelPrefix: '',
    caseName: 'Standard carton',
    unitsPerCase: '12',
    imageUrl: '',
  };
}

const emptyForm = {
  code: '',
  name: '',
  description: '',
  productKind: 'RAW_MATERIAL',
  rawMaterialClass: 'HONEY',
  buyPrice: '',
  mrp: '',
  sellPrice: '',
  discountPct: '',
  hsnCode: '',
  gstPercent: '5',
  isGstApplicable: true,
  primaryUom: 'KG',
  secondaryUom: 'CAN',
  secondaryUomFactor: '27.5',
  sourceLevel: 'FARMER',
  honeyVariety: '',
  finishType: '',
  categoryLabel: '',
  categoryId: '',
  unitsPerCase: '12',
  caseLabelPrefix: '',
  imageUrl: '',
  videoUrl: '',
  sku: '',
  variantName: 'Default',
  isActive: true,
  tenantBrandId: '',
};

function autoProductCodeFromName(
  name: string,
  productKind: string,
  rawMaterialClass?: string,
  brandCode?: string,
): string {
  const slug = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .join('-');
  if (!slug) return '';

  if (productKind === 'FINISHED_GOOD' && brandCode?.trim()) {
    const brand = brandCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    return `FG-${brand}-${slug}`.slice(0, 50);
  }

  let prefix = 'PRD';
  if (productKind === 'FINISHED_GOOD') prefix = 'FG';
  else if (productKind === 'RAW_MATERIAL') {
    if (rawMaterialClass === 'PACKAGING') prefix = 'RM-PKG';
    else if (rawMaterialClass === 'HONEY') prefix = 'RM-HNY';
    else prefix = 'RM';
  } else if (productKind === 'TRADING') prefix = 'TRD';

  return `${prefix}-${slug}`.slice(0, 50);
}

function computeAutoVariantSku(
  productCode: string,
  variant: Pick<FgVariantDraft, 'variantName' | 'netQuantity' | 'primaryUom'>,
  index: number,
): string {
  const base = productCode.trim().toUpperCase() || 'SKU';
  const qty = variant.netQuantity.trim();
  const uom = (variant.primaryUom ?? 'PCS').toUpperCase();
  if (qty && Number(qty) > 0) {
    // Include UOM + index so multiple variations (e.g. two 250 GM SKUs) stay unique
    return `${base}-${qty}${uom}-V${index + 1}`.slice(0, 50);
  }
  const slug = variant.variantName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  return (slug ? `${base}-${slug}-V${index + 1}` : `${base}-V${index + 1}`).slice(0, 50);
}

function tabQuery(tab: TabId): { kind?: string; rawClass?: string } {
  switch (tab) {
    case 'raw_honey':
      return { kind: 'RAW_MATERIAL', rawClass: 'HONEY' };
    case 'raw_packaging':
      return { kind: 'RAW_MATERIAL', rawClass: 'PACKAGING' };
    case 'finished':
      return { kind: 'FINISHED_GOOD' };
    case 'trading':
      return { kind: 'TRADING' };
    default:
      return {};
  }
}

function kindLabel(p: Product) {
  if (p.productKind === 'RAW_MATERIAL') {
    if (p.rawMaterialClass === 'HONEY') return 'Raw · Honey';
    if (p.rawMaterialClass === 'PACKAGING') return 'Raw · Packaging';
    return 'Raw material';
  }
  return p.productKind.replace(/_/g, ' ');
}

function uomLabel(p: Product) {
  const primary = p.primaryUom ?? '—';
  if (p.secondaryUom && p.secondaryUomFactor) {
    return `${primary} · 1 ${p.secondaryUom} = ${p.secondaryUomFactor} ${primary}`;
  }
  return primary;
}

async function uploadProductImage(file: File) {
  const { url } = await manufacturingApi.uploadProductImage(file);
  return url;
}

function resolveProductImageUrl(url?: string | null) {
  if (!url?.trim()) return null;
  return resolveUploadMediaUrl(url);
}

function ProductImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const previewSrc = resolveProductImageUrl(value);
  return (
    <MfgField label={label}>
      <div className="flex flex-wrap items-center gap-2">
        {previewSrc ? (
          <img src={previewSrc} alt="" className="h-12 w-12 rounded-lg border object-cover" />
        ) : null}
        <MfgInput value={value} onChange={(e) => onChange(e.target.value)} placeholder="Image URL" className="text-sm flex-1 min-w-[160px]" />
        <label className="cursor-pointer">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                const url = await uploadProductImage(file);
                onChange(url);
                toast.success('Image uploaded');
              } catch (err) {
                toast.error(err instanceof ApiError ? err.message : 'Upload failed');
              } finally {
                setUploading(false);
                e.target.value = '';
              }
            }}
          />
          <span className="inline-flex rounded-lg border border-stone-200 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50">
            {uploading ? 'Uploading…' : 'Upload'}
          </span>
        </label>
      </div>
    </MfgField>
  );
}

function productToForm(p: Product) {
  return {
    code: p.code,
    name: p.name,
    description: p.description ?? '',
    imageUrl: p.imageUrl ?? '',
    videoUrl: p.videoUrl ?? '',
    productKind: p.productKind,
    rawMaterialClass: p.rawMaterialClass ?? 'OTHER',
    buyPrice: p.buyPrice != null ? String(p.buyPrice) : '',
    mrp: p.mrp != null ? String(p.mrp) : '',
    sellPrice: p.sellPrice != null ? String(p.sellPrice) : '',
    discountPct: p.discountPct != null ? String(p.discountPct) : '',
    hsnCode: p.hsnCode ?? '',
    gstPercent: p.gstPercent != null ? String(p.gstPercent) : '5',
    isGstApplicable: p.isGstApplicable,
    primaryUom: p.primaryUom ?? 'KG',
    secondaryUom: p.secondaryUom ?? '',
    secondaryUomFactor: p.secondaryUomFactor != null ? String(p.secondaryUomFactor) : '',
    sourceLevel: p.sourceLevel ?? 'FARMER',
    honeyVariety: p.honeyVariety ?? '',
    finishType: p.finishType ?? '',
    categoryLabel: p.categoryLabel ?? p.categoryName ?? '',
    categoryId: p.categoryId ?? '',
    unitsPerCase: p.unitsPerCase != null ? String(p.unitsPerCase) : '12',
    caseLabelPrefix: p.caseLabelPrefix ?? '',
    sku: p.variants[0]?.sku ?? p.code,
    variantName: p.variants[0]?.variantName ?? 'Default',
    isActive: p.isActive,
    tenantBrandId: p.tenantBrandId ?? '',
  };
}

export default function ManufacturingProductsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabId>('all');
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [cloneTarget, setCloneTarget] = useState<Product | null>(null);
  const [cloneBrandIds, setCloneBrandIds] = useState<string[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [variantDraft, setVariantDraft] = useState<VariantDraft>(emptyVariantDraft());
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState({ code: '', name: '' });
  const [wizardStep, setWizardStep] = useState(1);
  const [createStep, setCreateStep] = useState<CreateStep>('type');
  const [fgVariants, setFgVariants] = useState<FgVariantDraft[]>([emptyFgVariant()]);
  const [packagingVariants, setPackagingVariants] = useState<PackagingVariantDraft[]>(defaultPackagingVariants());
  const [activeCaseVariantKey, setActiveCaseVariantKey] = useState<string | null>(null);
  const [casePackEdit, setCasePackEdit] = useState<CasePackDraft[]>([]);
  const [casePackVariantId, setCasePackVariantId] = useState<string | null>(null);
  const [casePackLabelPrefix, setCasePackLabelPrefix] = useState('');
  const [autoProductCode, setAutoProductCode] = useState(true);
  const [variantSheetOpen, setVariantSheetOpen] = useState(false);
  const [variantProductId, setVariantProductId] = useState<string | null>(null);
  const [variantContextProduct, setVariantContextProduct] = useState<Product | null>(null);
  const variantSectionRef = useRef<HTMLDivElement>(null);

  const queryOpts = tabQuery(tab);
  const productsQ = useQuery({
    queryKey: ['mfg-products', tab],
    queryFn: () => manufacturingApi.products(queryOpts),
  });

  const detailQ = useQuery({
    queryKey: ['mfg-product', editingId],
    queryFn: () => manufacturingApi.getProduct(editingId!),
    enabled: !!editingId && sheetOpen,
  });

  const variantDetailQ = useQuery({
    queryKey: ['mfg-product', variantProductId],
    queryFn: () => manufacturingApi.getProduct(variantProductId!),
    enabled: !!variantProductId && variantSheetOpen,
  });

  const brandsQ = useQuery({
    queryKey: ['mfg-org-brands'],
    queryFn: () => manufacturingApi.orgBrands(),
  });

  const brandCodeById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of (brandsQ.data?.brands ?? []) as Array<{ id: string; code: string }>) {
      map.set(b.id, b.code);
    }
    return map;
  }, [brandsQ.data]);

  const categoriesQ = useQuery({
    queryKey: ['mfg-categories', form.productKind],
    queryFn: () => manufacturingApi.productCategories(form.productKind),
    enabled: sheetOpen && (editingId != null || createStep === 'form'),
  });

  const categories = (categoriesQ.data?.categories ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    productKind?: string;
  }>;

  const categoryTypeLabel =
    form.productKind === 'FINISHED_GOOD'
      ? 'Finished good'
      : form.productKind === 'RAW_MATERIAL'
        ? 'Raw material'
        : 'Trading';

  const categoryCodePlaceholder =
    form.productKind === 'FINISHED_GOOD'
      ? 'Code e.g. FG-HONEY'
      : form.productKind === 'RAW_MATERIAL'
        ? 'Code e.g. RAW-PKG'
        : 'Code e.g. TRD-01';

  useEffect(() => {
    if (!sheetOpen) setCategoryModalOpen(false);
  }, [sheetOpen]);

  const products = (productsQ.data?.products ?? []) as Product[];
  const editingProduct = (detailQ.data?.product ?? null) as Product | null;

  useEffect(() => {
    if (!editingId || !editingProduct || !sheetOpen) return;
    setForm(productToForm(editingProduct));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when product detail loads
  }, [editingId, detailQ.dataUpdatedAt, sheetOpen]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products;
    if (brandFilter) {
      list = list.filter((p) => p.tenantBrandId === brandFilter);
    }
    if (!q) return list;
    return list.filter((p) => productSearchHaystack(p).includes(q));
  }, [products, search, brandFilter]);

  const catalogLines = useMemo(
    () => catalogLinesFromProducts(filteredProducts),
    [filteredProducts],
  );

  const catalogGroups = useMemo(() => groupCatalogLinesByBrand(catalogLines), [catalogLines]);

  const fgBrandOptions = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; code: string }>();
    for (const p of products) {
      if (p.productKind !== 'FINISHED_GOOD' || !p.tenantBrandId || !p.tenantBrandName) continue;
      if (!seen.has(p.tenantBrandId)) {
        seen.set(p.tenantBrandId, {
          id: p.tenantBrandId,
          name: p.tenantBrandName,
          code: p.tenantBrandCode ?? '',
        });
      }
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [products]);

  const showBrandGrouping = tab === 'finished' || tab === 'all';

  const isRaw = form.productKind === 'RAW_MATERIAL';
  const isFg = form.productKind === 'FINISHED_GOOD';
  const isHoney = isRaw && form.rawMaterialClass === 'HONEY';
  const isPackaging = isRaw && form.rawMaterialClass === 'PACKAGING';
  const isCreating = !editingId;
  const isFgWizard = isCreating && createStep === 'form' && isFg;
  const isRawForm = isCreating && createStep === 'form' && isRaw;
  const showTypePicker = isCreating && createStep === 'type';

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['mfg-products'] });
    if (editingId) await qc.invalidateQueries({ queryKey: ['mfg-product', editingId] });
    if (variantProductId) await qc.invalidateQueries({ queryKey: ['mfg-product', variantProductId] });
  };

  const openCreate = () => {
    closeVariantSheet();
    setEditingId(null);
    setCreateStep('type');
    setForm(emptyForm);
    setWizardStep(1);
    setFgVariants([emptyFgVariant()]);
    setActiveCaseVariantKey(null);
    setEditingVariantId(null);
    setCategoryModalOpen(false);
    setNewCategory({ code: '', name: '' });
    setAutoProductCode(true);
    setVariantDraft(emptyVariantDraft());
    setPackagingVariants(defaultPackagingVariants());
    setSheetOpen(true);
  };

  const pickProductType = (kind: ProductKindPick, rawClass: 'HONEY' | 'PACKAGING' | 'OTHER' = 'HONEY') => {
    const rmClass = kind === 'RAW_MATERIAL' ? rawClass : 'HONEY';
    setForm({
      ...emptyForm,
      productKind: kind,
      rawMaterialClass: rmClass,
      finishType: kind === 'FINISHED_GOOD' ? 'BOTTLE' : '',
      primaryUom: defaultPrimaryUomForRawClass(rmClass),
      secondaryUom: defaultSecondaryUomForRawClass(rmClass),
      secondaryUomFactor: rmClass === 'HONEY' ? '27.5' : '',
      gstPercent: rmClass === 'PACKAGING' ? '18' : '5',
    });
    setCreateStep('form');
    setWizardStep(1);
    setCategoryModalOpen(false);
    setNewCategory({ code: '', name: '' });
    setAutoProductCode(true);
    if (kind === 'FINISHED_GOOD') {
      setFgVariants([emptyFgVariant()]);
    }
    if (rawClass === 'PACKAGING') {
      setPackagingVariants([emptyPackagingVariant()]);
    }
  };

  const backToTypePicker = () => {
    setCreateStep('type');
    setWizardStep(1);
  };

  const resetVariantDraft = () => {
    setEditingVariantId(null);
    setVariantDraft(emptyVariantDraft());
  };

  const closeVariantSheet = () => {
    setVariantSheetOpen(false);
    setVariantProductId(null);
    setVariantContextProduct(null);
    resetVariantDraft();
  };

  const variantSheetIsFg = variantContextProduct?.productKind === 'FINISHED_GOOD';
  const variantSheetIsPackaging = variantContextProduct?.rawMaterialClass === 'PACKAGING';
  const variantSheetVariants =
    ((variantDetailQ.data as { product?: Product })?.product?.variants ?? []) as ProductVariant[];

  const patchVariantDraftPricing = (
    patch: Partial<Pick<VariantDraft, 'mrp' | 'discountPct' | 'sellingPrice'>>,
    source: 'mrp' | 'discount' | 'sell',
  ) => {
    setVariantDraft((d) => {
      const next = { ...d, ...patch };
      const mrp = Number(next.mrp);
      const discount = Number(next.discountPct);
      const sell = Number(next.sellingPrice);
      if (source === 'mrp' || source === 'discount') {
        if (mrp > 0 && Number.isFinite(discount)) {
          next.sellingPrice = String(sellFromMrpDiscount(mrp, discount));
        }
      } else if (source === 'sell' && mrp > 0 && sell >= 0) {
        next.discountPct = String(discountFromMrpSell(mrp, sell));
      }
      return next;
    });
  };

  const renderVariantDraftFields = (forFg: boolean, forPackaging: boolean) => (
    <div className="grid gap-2 sm:grid-cols-2">
      <MfgField label="Variation name">
        <MfgInput
          placeholder="e.g. 250 GM"
          value={variantDraft.variantName}
          onChange={(e) => setVariantDraft((d) => ({ ...d, variantName: e.target.value }))}
        />
      </MfgField>
      <MfgField label="SKU">
        <MfgInput
          placeholder="Auto or manual"
          value={variantDraft.sku}
          onChange={(e) => setVariantDraft((d) => ({ ...d, sku: e.target.value }))}
        />
      </MfgField>
      <MfgField label="Unit">
        <MfgSelect
          value={variantDraft.primaryUom}
          onChange={(e) => setVariantDraft((d) => ({ ...d, primaryUom: e.target.value }))}
        >
          {(forPackaging
            ? primaryUomOptions('PACKAGING', 'RAW_MATERIAL')
            : PRIMARY_UOMS.map((u) => ({ value: u.value, label: u.label }))
          ).map((u) => (
            <option key={u.value} value={u.value}>{u.label}</option>
          ))}
        </MfgSelect>
      </MfgField>
      <MfgField label="Pack size value">
        <MfgInput
          type="number"
          placeholder="500"
          value={variantDraft.netQuantity}
          onChange={(e) => setVariantDraft((d) => ({ ...d, netQuantity: e.target.value }))}
        />
      </MfgField>
      {forFg || forPackaging ? (
        <MfgField label="Barcode">
          <MfgInput
            value={variantDraft.barcode}
            onChange={(e) => setVariantDraft((d) => ({ ...d, barcode: e.target.value }))}
            placeholder="EAN / internal scan code"
          />
        </MfgField>
      ) : null}
      {forPackaging ? (
        <p className="sm:col-span-2 text-xs text-amber-900 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2">
          Internal packaging — barcode and unit rates are for godown / PO / packing cost only. Not sold at retail branches.
        </p>
      ) : null}
      {forFg || forPackaging ? (
        <>
          <MfgField label={forPackaging ? 'Reference MRP (₹)' : 'MRP (₹)'}>
            <MfgInput
              type="number"
              value={variantDraft.mrp}
              onChange={(e) => patchVariantDraftPricing({ mrp: e.target.value }, 'mrp')}
            />
          </MfgField>
          <MfgField label="Discount %">
            <MfgInput
              type="number"
              value={variantDraft.discountPct}
              onChange={(e) => patchVariantDraftPricing({ discountPct: e.target.value }, 'discount')}
              placeholder="0"
            />
          </MfgField>
          <MfgField label={forPackaging ? 'Unit buy / cost (₹)' : 'Sell price (₹)'}>
            <MfgInput
              type="number"
              value={variantDraft.sellingPrice}
              onChange={(e) => patchVariantDraftPricing({ sellingPrice: e.target.value }, 'sell')}
            />
          </MfgField>
          {forFg ? (
            <>
              <MfgField label="Case size name">
                <MfgInput
                  value={variantDraft.caseName}
                  onChange={(e) => setVariantDraft((d) => ({ ...d, caseName: e.target.value }))}
                  placeholder="Standard carton"
                />
              </MfgField>
              <MfgField label="Case qty (pcs/case)">
                <MfgInput
                  type="number"
                  value={variantDraft.unitsPerCase}
                  onChange={(e) => setVariantDraft((d) => ({ ...d, unitsPerCase: e.target.value }))}
                  placeholder="12"
                />
              </MfgField>
              <div className="sm:col-span-2">
                <MfgField label="Case label prefix">
                  <MfgInput
                    placeholder="Vedic Hivery"
                    value={variantDraft.caseLabelPrefix}
                    onChange={(e) => setVariantDraft((d) => ({ ...d, caseLabelPrefix: e.target.value }))}
                  />
                </MfgField>
              </div>
            </>
          ) : null}
          <div className="sm:col-span-2">
            <ProductImageField
              label="Variation image (optional)"
              value={variantDraft.imageUrl}
              onChange={(url) => setVariantDraft((d) => ({ ...d, imageUrl: url }))}
            />
          </div>
        </>
      ) : null}
    </div>
  );

  const patchPackagingVariantPricing = (
    key: string,
    patch: Partial<Pick<PackagingVariantDraft, 'mrp' | 'discountPct' | 'sellingPrice'>>,
    source: 'mrp' | 'discount' | 'sell',
  ) => {
    setPackagingVariants((rows) =>
      rows.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        const mrp = Number(next.mrp);
        const discount = Number(next.discountPct);
        const sell = Number(next.sellingPrice);
        if (source === 'mrp' || source === 'discount') {
          if (mrp > 0 && Number.isFinite(discount)) {
            next.sellingPrice = String(sellFromMrpDiscount(mrp, discount));
          }
        } else if (source === 'sell' && mrp > 0 && sell >= 0) {
          next.discountPct = String(discountFromMrpSell(mrp, sell));
        }
        return next;
      }),
    );
  };

  const patchFgVariantPricing = (
    key: string,
    patch: Partial<Pick<FgVariantDraft, 'mrp' | 'discountPct' | 'sellingPrice'>>,
    source: 'mrp' | 'discount' | 'sell',
  ) => {
    setFgVariants((rows) =>
      rows.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        const mrp = Number(next.mrp);
        const discount = Number(next.discountPct);
        const sell = Number(next.sellingPrice);
        if (source === 'mrp' || source === 'discount') {
          if (mrp > 0 && Number.isFinite(discount)) {
            next.sellingPrice = String(sellFromMrpDiscount(mrp, discount));
          }
        } else if (source === 'sell' && mrp > 0 && sell >= 0) {
          next.discountPct = String(discountFromMrpSell(mrp, sell));
        }
        return next;
      }),
    );
  };

  const openEdit = (p: Product) => {
    closeVariantSheet();
    setEditingId(p.id);
    setForm(productToForm(p));
    resetVariantDraft();
    setSheetOpen(true);
  };

  const openAddVariation = (p: Product) => {
    setSheetOpen(false);
    setEditingId(null);
    setVariantContextProduct(p);
    setVariantProductId(p.id);
    resetVariantDraft();
    setVariantSheetOpen(true);
  };

  const openEditVariationOnly = (p: Product, v: ProductVariant) => {
    setSheetOpen(false);
    setEditingId(null);
    setVariantContextProduct(p);
    setVariantProductId(p.id);
    const mrp = v.mrp != null ? Number(v.mrp) : 0;
    const sell = v.sellingPrice != null ? Number(v.sellingPrice) : 0;
    setEditingVariantId(v.id);
    setVariantDraft({
      variantName: v.variantName,
      sku: v.sku ?? '',
      barcode: v.barcode ?? '',
      primaryUom: v.primaryUom ?? 'GM',
      netQuantity: String(v.netQuantity),
      mrp: v.mrp != null ? String(v.mrp) : '',
      discountPct: mrp > 0 && sell > 0 ? String(discountFromMrpSell(mrp, sell)) : '',
      sellingPrice: v.sellingPrice != null ? String(v.sellingPrice) : '',
      caseLabelPrefix: v.caseLabelPrefix ?? '',
      caseName: v.casePacks?.[0]?.caseName ?? 'Standard carton',
      unitsPerCase: v.casePacks?.[0] ? String(v.casePacks[0].unitsPerCase) : '12',
      imageUrl: v.imageUrl ?? '',
    });
    setVariantSheetOpen(true);
  };

  const fgVariantsMissingCasePacks = () =>
    fgVariants.filter(
      (v) => !v.casePacks.some((c) => c.caseName.trim() && Number(c.unitsPerCase) > 0),
    );

  const upsertVariantFromDraft = async (
    productId: string,
    variantId: string | null,
    draft: VariantDraft,
    forFg: boolean,
  ) => {
    const body = {
      variantName: draft.variantName.trim(),
      sku: draft.sku.trim() || undefined,
      barcode: draft.barcode.trim() || undefined,
      primaryUom: draft.primaryUom,
      netQuantity: draft.netQuantity ? Number(draft.netQuantity) : 1,
      mrp: draft.mrp ? Number(draft.mrp) : undefined,
      sellingPrice: draft.sellingPrice ? Number(draft.sellingPrice) : undefined,
      caseLabelPrefix: draft.caseLabelPrefix.trim() || undefined,
      imageUrl: draft.imageUrl.trim() || undefined,
    };
    let result: { variant?: { id: string } };
    if (variantId) {
      result = (await manufacturingApi.updateProductVariant(productId, variantId, body)) as {
        variant?: { id: string };
      };
    } else {
      result = (await manufacturingApi.createProductVariant(productId, body)) as {
        variant?: { id: string };
      };
    }
    const savedId = variantId ?? result.variant?.id;
    if (forFg && savedId && draft.caseName.trim() && Number(draft.unitsPerCase) > 0) {
      await manufacturingApi.syncVariantCasePacks(productId, savedId, {
        caseLabelPrefix: draft.caseLabelPrefix.trim() || undefined,
        casePacks: [
          {
            caseName: draft.caseName.trim(),
            unitsPerCase: Number(draft.unitsPerCase),
            isDefault: true,
          },
        ],
      });
    }
    return savedId;
  };

  const save = useMutation({
    mutationFn: async () => {
      if (isFgWizard) {
        const missingCase = fgVariantsMissingCasePacks();
        if (missingCase.length > 0) {
          throw new Error(
            `Add case size for every variation: ${missingCase.map((v) => v.variantName || 'unnamed').join(', ')}`,
          );
        }
        return manufacturingApi.createProduct({
          code: form.code.trim(),
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          productKind: 'FINISHED_GOOD',
          tenantBrandId: form.tenantBrandId || undefined,
          finishType: form.finishType || undefined,
          categoryId: form.categoryId || undefined,
          categoryLabel: form.categoryLabel.trim() || undefined,
          hsnCode: form.hsnCode.trim() || undefined,
          gstPercent: form.gstPercent ? Number(form.gstPercent) : undefined,
          isGstApplicable: form.isGstApplicable,
          imageUrl: form.imageUrl.trim() || undefined,
          videoUrl: form.videoUrl.trim() || undefined,
          variants: fgVariants.map((v, vi) => ({
            variantName: v.variantName.trim(),
            sku: v.sku.trim() || `${form.code.trim()}-${vi + 1}`,
            barcode: v.barcode.trim() || undefined,
            primaryUom: v.primaryUom,
            netQuantity: Number(v.netQuantity),
            mrp: v.mrp ? Number(v.mrp) : undefined,
            sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : undefined,
            caseLabelPrefix: v.caseLabelPrefix.trim() || undefined,
            imageUrl: v.imageUrl.trim() || undefined,
            casePacks: v.casePacks
              .filter((c) => c.caseName.trim() && Number(c.unitsPerCase) > 0)
              .map((c, ci) => ({
                caseName: c.caseName.trim(),
                heightCm: c.heightCm ? Number(c.heightCm) : undefined,
                breadthCm: c.breadthCm ? Number(c.breadthCm) : undefined,
                lengthCm: c.lengthCm ? Number(c.lengthCm) : undefined,
                unitsPerCase: Number(c.unitsPerCase),
                isDefault: ci === 0,
              })),
          })),
        });
      }

      const profileBody = {
        productKind: form.productKind,
        buyPrice: form.buyPrice ? Number(form.buyPrice) : undefined,
        mrp: isFg ? undefined : form.mrp ? Number(form.mrp) : undefined,
        sellPrice: isFg ? undefined : form.sellPrice ? Number(form.sellPrice) : undefined,
        discountPct: isFg ? undefined : form.discountPct ? Number(form.discountPct) : undefined,
        hsnCode: form.hsnCode.trim() || undefined,
        gstPercent: form.gstPercent ? Number(form.gstPercent) : undefined,
        isGstApplicable: form.isGstApplicable,
        primaryUom: form.primaryUom.trim() || undefined,
        secondaryUom: isFg ? undefined : form.secondaryUom.trim() || undefined,
        secondaryUomFactor: isFg ? undefined : form.secondaryUomFactor ? Number(form.secondaryUomFactor) : undefined,
        sourceLevel: isRaw ? form.sourceLevel : undefined,
        honeyVariety: isHoney ? form.honeyVariety.trim() || undefined : undefined,
        rawMaterialClass: isRaw ? form.rawMaterialClass : undefined,
        finishType: isFg ? form.finishType || undefined : undefined,
        categoryLabel: form.categoryLabel.trim() || undefined,
        categoryId: form.categoryId || undefined,
        unitsPerCase: isFg ? undefined : form.unitsPerCase ? Number(form.unitsPerCase) : undefined,
        caseLabelPrefix: isFg ? undefined : form.caseLabelPrefix.trim() || undefined,
      };

      if (editingId) {
        if ((isFg || isPackaging) && variantDraft.variantName.trim()) {
          await upsertVariantFromDraft(
            editingId,
            editingVariantId,
            variantDraft,
            isFg,
          );
        }
        await manufacturingApi.updateProduct(editingId, {
          code: form.code.trim(),
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          imageUrl: form.imageUrl.trim() || undefined,
          videoUrl: form.videoUrl.trim() || undefined,
          isActive: form.isActive,
          ...(isFg && form.tenantBrandId ? { tenantBrandId: form.tenantBrandId } : {}),
        });
        await manufacturingApi.updateProductProfile(editingId, profileBody);
        return { id: editingId };
      }

      const enabledPackSizes = isPackaging
        ? packagingVariants.filter(
            (v) => v.variantName.trim() && Number(v.netQuantity) > 0,
          )
        : [];

      if (isPackaging) {
        if (!enabledPackSizes.length) {
          throw new Error('Add at least one packaging variation (name + size)');
        }
        const code = form.code.trim();
        return manufacturingApi.createProduct({
          code,
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          productKind: form.productKind,
          buyPrice: form.buyPrice ? Number(form.buyPrice) : undefined,
          hsnCode: form.hsnCode.trim() || undefined,
          gstPercent: form.gstPercent ? Number(form.gstPercent) : undefined,
          isGstApplicable: form.isGstApplicable,
          primaryUom: form.primaryUom.trim() || 'PCS',
          secondaryUom: form.secondaryUom.trim() || undefined,
          secondaryUomFactor: form.secondaryUomFactor ? Number(form.secondaryUomFactor) : undefined,
          rawMaterialClass: form.rawMaterialClass,
          categoryLabel: form.categoryLabel.trim() || undefined,
          categoryId: form.categoryId || undefined,
          sourceLevel: 'VENDOR',
          variants: enabledPackSizes.map((v, vi) => ({
            variantName: v.variantName.trim(),
            sku:
              v.sku.trim() ||
              `${code}-${v.variantName.replace(/\s+/g, '-').toUpperCase()}`.slice(0, 50) ||
              `${code}-${vi + 1}`,
            barcode: v.barcode.trim() || undefined,
            primaryUom: v.sizeUom,
            netQuantity: Number(v.netQuantity),
            mrp: v.mrp ? Number(v.mrp) : undefined,
            sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : undefined,
          })),
        });
      }

      return manufacturingApi.createProduct({
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        productKind: form.productKind,
        sku: form.sku.trim() || form.code.trim(),
        variantName: form.variantName.trim() || 'Default',
        buyPrice: form.buyPrice ? Number(form.buyPrice) : undefined,
        mrp: form.mrp ? Number(form.mrp) : undefined,
        sellPrice: form.sellPrice ? Number(form.sellPrice) : undefined,
        sellingPrice: form.sellPrice ? Number(form.sellPrice) : undefined,
        discountPct: form.discountPct ? Number(form.discountPct) : undefined,
        hsnCode: form.hsnCode.trim() || undefined,
        gstPercent: form.gstPercent ? Number(form.gstPercent) : undefined,
        isGstApplicable: form.isGstApplicable,
        primaryUom: form.primaryUom.trim() || undefined,
        secondaryUom: form.secondaryUom.trim() || undefined,
        secondaryUomFactor: form.secondaryUomFactor ? Number(form.secondaryUomFactor) : undefined,
        sourceLevel: isRaw ? form.sourceLevel : undefined,
        honeyVariety: isHoney ? form.honeyVariety.trim() || undefined : undefined,
        rawMaterialClass: isRaw ? form.rawMaterialClass : undefined,
        finishType: isFg ? form.finishType || undefined : undefined,
        categoryLabel: form.categoryLabel.trim() || undefined,
        categoryId: form.categoryId || undefined,
        unitsPerCase: form.unitsPerCase ? Number(form.unitsPerCase) : undefined,
        caseLabelPrefix: form.caseLabelPrefix.trim() || undefined,
      });
    },
    onSuccess: async () => {
      toast.success(editingId ? 'Product updated' : 'Product created');
      resetVariantDraft();
      await invalidate();
      setSheetOpen(false);
      setEditingId(null);
      setCreateStep('type');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteProduct(id),
    onSuccess: () => {
      toast.success('Product removed');
      setDeleteTarget(null);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  const cloneToBrands = useMutation({
    mutationFn: () =>
      manufacturingApi.cloneProductToBrands(cloneTarget!.id, { tenantBrandIds: cloneBrandIds }),
    onSuccess: (data) => {
      const created = (data as { created?: Array<{ brandName: string; code: string }> }).created ?? [];
      const skipped = (data as { skipped?: Array<{ reason: string }> }).skipped ?? [];
      if (created.length) {
        toast.success(
          `Copied to ${created.length} brand(s): ${created.map((c) => c.brandName).join(', ')}`,
        );
      }
      if (skipped.length) {
        toast.message(skipped.map((s) => s.reason).join(' · '));
      }
      if (!created.length && !skipped.length) {
        toast.error('Nothing copied — pick at least one brand');
      }
      setCloneTarget(null);
      setCloneBrandIds([]);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Copy failed'),
  });

  const createCategory = useMutation({
    mutationFn: () =>
      manufacturingApi.createProductCategory({
        productKind: form.productKind,
        code: newCategory.code.trim(),
        name: newCategory.name.trim(),
      }),
    onSuccess: (data) => {
      const cat = (data as { category?: { id: string } }).category;
      if (cat?.id) setForm((f) => ({ ...f, categoryId: cat.id }));
      setNewCategory({ code: '', name: '' });
      setCategoryModalOpen(false);
      qc.invalidateQueries({ queryKey: ['mfg-categories'] });
      toast.success('Category created');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed to create category'),
  });

  const saveVariant = useMutation({
    mutationFn: async (opts: { productId: string; variantId: string | null; forFg: boolean }) => {
      if (!variantDraft.variantName.trim()) throw new Error('Enter variation name');
      await upsertVariantFromDraft(opts.productId, opts.variantId, variantDraft, opts.forFg);
    },
    onSuccess: async (_data, variables) => {
      toast.success(variables.variantId ? 'Variation updated' : 'Variation added');
      const pid = variables.productId;
      resetVariantDraft();
      await invalidate();
      if (pid) await qc.refetchQueries({ queryKey: ['mfg-product', pid] });
      if (variantSheetOpen) closeVariantSheet();
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Variant save failed'),
  });

  const removeVariant = useMutation({
    mutationFn: ({ productId, variantId }: { productId: string; variantId: string }) =>
      manufacturingApi.deleteProductVariant(productId, variantId),
    onSuccess: () => {
      toast.success('Variant removed');
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Cannot delete variant'),
  });

  const variants = editingProduct?.variants ?? [];

  const saveCasePacks = useMutation({
    mutationFn: () =>
      manufacturingApi.syncVariantCasePacks(editingId!, casePackVariantId!, {
        caseLabelPrefix: casePackLabelPrefix.trim() || undefined,
        casePacks: casePackEdit
          .filter((c) => c.caseName.trim() && Number(c.unitsPerCase) > 0)
          .map((c, i) => ({
            caseName: c.caseName.trim(),
            heightCm: c.heightCm ? Number(c.heightCm) : undefined,
            breadthCm: c.breadthCm ? Number(c.breadthCm) : undefined,
            lengthCm: c.lengthCm ? Number(c.lengthCm) : undefined,
            unitsPerCase: Number(c.unitsPerCase),
            isDefault: i === 0,
          })),
      }),
    onSuccess: () => {
      toast.success('Case packs saved');
      setCasePackVariantId(null);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Case pack save failed'),
  });

  const wizardCanNext = () => {
    if (wizardStep === 1) {
      return Boolean(form.code.trim() && form.name.trim() && form.tenantBrandId);
    }
    if (wizardStep === 2) {
      return (
        fgVariants.some((v) => v.variantName.trim() && Number(v.netQuantity) > 0) &&
        fgVariants.every((v) =>
          v.casePacks.some((c) => c.caseName.trim() && Number(c.unitsPerCase) > 0),
        )
      );
    }
    return true;
  };

  const wizardNext = () => {
    if (!wizardCanNext()) {
      if (wizardStep === 1) {
        toast.error('Enter product code, name, and brand');
      } else {
        toast.error('Add variation size, pricing, and case qty for every variation');
      }
      return;
    }
    if (wizardStep === 1) {
      setFgVariants((rows) =>
        rows.map((r, idx) =>
          (r.skuAuto ?? true)
            ? { ...r, sku: computeAutoVariantSku(form.code, r, idx) }
            : r,
        ),
      );
    }
    setWizardStep((s) => Math.min(2, s + 1));
  };

  const wizardBack = () => {
    if (wizardStep <= 1) {
      backToTypePicker();
      return;
    }
    setWizardStep((s) => s - 1);
  };

  const refreshAutoVariantSkus = (productCode: string) => {
    setFgVariants((rows) =>
      rows.map((r, idx) =>
        (r.skuAuto ?? true) ? { ...r, sku: computeAutoVariantSku(productCode, r, idx) } : r,
      ),
    );
  };

  useEffect(() => {
    if (!isFgWizard || !form.code.trim()) return;
    refreshAutoVariantSkus(form.code);
  }, [form.code, isFgWizard]);

  const updateFgVariant = (key: string, patch: Partial<FgVariantDraft>) => {
    setFgVariants((rows) =>
      rows.map((r, idx) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        if (patch.skuAuto === true) {
          next.skuAuto = true;
        }
        if (patch.sku !== undefined && patch.skuAuto !== true) {
          next.skuAuto = false;
        }
        const skuAuto = next.skuAuto ?? true;
        const skuDrivers =
          patch.variantName !== undefined ||
          patch.netQuantity !== undefined ||
          patch.primaryUom !== undefined;
        if (skuAuto && (skuDrivers || patch.skuAuto === true)) {
          next.sku = computeAutoVariantSku(form.code, next, idx);
        }
        return next;
      }),
    );
  };

  const fgBrandCode = form.tenantBrandId ? brandCodeById.get(form.tenantBrandId) : undefined;

  const onProductNameChange = (name: string) => {
    setForm((f) => ({
      ...f,
      name,
      code:
        autoProductCode && isCreating
          ? autoProductCodeFromName(
              name,
              f.productKind,
              f.rawMaterialClass,
              f.productKind === 'FINISHED_GOOD'
                ? brandCodeById.get(f.tenantBrandId)
                : undefined,
            )
          : f.code,
    }));
  };

  const onTenantBrandChange = (tenantBrandId: string) => {
    setForm((f) => {
      const brandCode = brandCodeById.get(tenantBrandId);
      const code =
        autoProductCode && isCreating && f.productKind === 'FINISHED_GOOD'
          ? autoProductCodeFromName(f.name, f.productKind, f.rawMaterialClass, brandCode)
          : f.code;
      return { ...f, tenantBrandId, code };
    });
  };

  const openCloneToBrands = (p: Product) => {
    setCloneTarget(p);
    setCloneBrandIds([]);
  };

  const cloneBrandOptions = useMemo(() => {
    if (!cloneTarget) return [];
    return ((brandsQ.data?.brands ?? []) as Array<{ id: string; name: string; code: string }>).filter(
      (b) => b.id !== cloneTarget.tenantBrandId,
    );
  }, [brandsQ.data, cloneTarget]);

  const onProductCodeChange = (code: string) => {
    setAutoProductCode(false);
    setForm((f) => ({ ...f, code }));
  };

  const updateFgCase = (variantKey: string, caseIdx: number, patch: Partial<CasePackDraft>) => {
    setFgVariants((rows) =>
      rows.map((r) => {
        if (r.key !== variantKey) return r;
        const casePacks = r.casePacks.map((c, i) => (i === caseIdx ? { ...c, ...patch } : c));
        return { ...r, casePacks };
      }),
    );
  };

  const selectedCategory = categories.find((c) => c.id === form.categoryId);

  const openCategoryModal = () => {
    setNewCategory({ code: '', name: '' });
    setCategoryModalOpen(true);
  };

  const categoryFieldUi = (
    <div className="sm:col-span-2">
      <MfgField label={`Category · ${categoryTypeLabel}`}>
        {categoriesQ.isLoading ? (
          <p className="text-sm text-stone-500 py-2">Loading categories…</p>
        ) : categories.length === 0 ? (
          <button
            type="button"
            onClick={openCategoryModal}
            className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-5 text-center transition hover:border-emerald-400 hover:bg-emerald-50"
          >
            <Plus size={20} className="text-emerald-700" />
            <span className="text-sm font-semibold text-emerald-900">Add category</span>
            <span className="text-xs text-stone-500">No {categoryTypeLabel.toLowerCase()} categories yet</span>
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <MfgSelect
                className="flex-1"
                value={form.categoryId}
                onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </MfgSelect>
              <MfgBtn type="button" variant="secondary" size="sm" onClick={openCategoryModal}>
                + New
              </MfgBtn>
            </div>
            {selectedCategory ? (
              <p className="text-xs text-emerald-800">
                Selected: <span className="font-semibold">{selectedCategory.name}</span>
              </p>
            ) : (
              <button
                type="button"
                onClick={openCategoryModal}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Or create a new category
              </button>
            )}
          </div>
        )}
      </MfgField>
    </div>
  );

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Masters"
        title="Product catalog"
        subtitle="Photo · product name · size — grouped by brand (SKU codes hidden in list)"
        action={<MfgBtn onClick={openCreate}>+ Add product</MfgBtn>}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <MfgTabs
          tabs={TABS.map((t) => ({ id: t.id, label: t.label }))}
          active={tab}
          onChange={(id) => setTab(id as TabId)}
        />
        <div className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row">
          {(tab === 'finished' || tab === 'all') && fgBrandOptions.length > 0 ? (
            <MfgSelect
              className="sm:w-44"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            >
              <option value="">All brands</option>
              {fgBrandOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </MfgSelect>
          ) : null}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <MfgInput
              className="pl-9"
              placeholder="Search name, size, brand…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <MfgCard padding="sm" className="overflow-hidden p-0">
        {catalogLines.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-stone-500">
            {productsQ.isLoading ? 'Loading…' : 'No products in this category'}
          </p>
        ) : showBrandGrouping ? (
          <div className="divide-y divide-stone-100">
            {catalogGroups.map((group) => (
              <section key={group.key}>
                {group.key !== '__non_fg__' ? (
                  <div className="flex flex-wrap items-center gap-2 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/90 to-white px-4 py-2.5">
                    <span className="text-sm font-bold text-emerald-950">{group.label}</span>
                    {group.code ? (
                      <span className="rounded-md bg-white px-1.5 py-0.5 text-2xs font-mono text-emerald-800 ring-1 ring-emerald-200">
                        {group.code}
                      </span>
                    ) : null}
                    <span className="text-2xs text-stone-500">{group.lines.length} lines</span>
                  </div>
                ) : group.lines.length > 0 ? (
                  <div className="border-b border-stone-100 bg-stone-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-stone-600">
                    Raw &amp; other
                  </div>
                ) : null}
                <CatalogLinesTable
                  lines={group.lines}
                  onAddVariation={openAddVariation}
                  onClone={openCloneToBrands}
                  onEdit={openEdit}
                  onEditVariant={openEditVariationOnly}
                  onDelete={setDeleteTarget}
                />
              </section>
            ))}
          </div>
        ) : (
          <CatalogLinesTable
            lines={catalogLines}
            onAddVariation={openAddVariation}
            onClone={openCloneToBrands}
            onEdit={openEdit}
            onEditVariant={openEditVariationOnly}
            onDelete={setDeleteTarget}
          />
        )}
      </MfgCard>

      <MfgSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditingId(null);
          setCreateStep('type');
        }}
        title={
          editingId
            ? 'Edit product'
            : showTypePicker
              ? 'Add product'
              : isFg
                ? 'New finished good'
                : 'New raw material'
        }
        description={
          showTypePicker
            ? 'Choose what you want to add'
            : isFgWizard
              ? `Step ${wizardStep} of 2 — Primary details → Variations`
              : isRawForm
                ? 'Honey, packaging & procurement items'
                : 'Master data for procurement, packing & sales'
        }
        className="sm:max-w-2xl"
        footer={
          showTypePicker ? (
            <div className="flex justify-end">
              <MfgBtn variant="secondary" onClick={() => setSheetOpen(false)}>Cancel</MfgBtn>
            </div>
          ) : isFgWizard ? (
            <div className="flex w-full flex-wrap gap-2">
              <MfgBtn variant="secondary" onClick={wizardBack}>
                <ChevronLeft size={16} /> Back
              </MfgBtn>
              <div className="flex-1" />
              {wizardStep < 2 ? (
                <MfgBtn onClick={wizardNext}>
                  Next <ChevronRight size={16} />
                </MfgBtn>
              ) : (
                <MfgBtn
                  disabled={save.isPending}
                  onClick={() => {
                    const missingCase = fgVariantsMissingCasePacks();
                    if (missingCase.length > 0) {
                      toast.error(
                        `Add case size for: ${missingCase.map((v) => v.variantName || 'variation').join(', ')}`,
                      );
                      return;
                    }
                    save.mutate();
                  }}
                >
                  Create product
                </MfgBtn>
              )}
              <MfgBtn variant="secondary" onClick={() => setSheetOpen(false)}>Cancel</MfgBtn>
            </div>
          ) : isRawForm ? (
            <div className="flex w-full flex-wrap gap-2">
              <MfgBtn variant="secondary" onClick={backToTypePicker}>
                <ChevronLeft size={16} /> Back
              </MfgBtn>
              <div className="flex-1" />
              <MfgBtn disabled={save.isPending || !form.code.trim() || !form.name.trim()} onClick={() => save.mutate()}>
                Create product
              </MfgBtn>
              <MfgBtn variant="secondary" onClick={() => setSheetOpen(false)}>Cancel</MfgBtn>
            </div>
          ) : (
            <div className="flex gap-2">
              <MfgBtn disabled={save.isPending} onClick={() => save.mutate()}>
                {editingId ? 'Save changes' : 'Create product'}
              </MfgBtn>
              <MfgBtn variant="secondary" onClick={() => setSheetOpen(false)}>Cancel</MfgBtn>
            </div>
          )
        }
      >
        {showTypePicker ? (
          <div className="space-y-4">
            <p className="text-sm text-stone-600">Select product type to open the right form.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => pickProductType('FINISHED_GOOD')}
                className={`rounded-2xl border-2 p-5 text-left transition hover:border-emerald-600 hover:bg-emerald-50/50 ${
                  tab === 'finished' ? 'border-emerald-600 bg-emerald-50/60' : 'border-stone-200 bg-white'
                }`}
              >
                <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                  <Package size={22} />
                </div>
                <p className="font-bold text-stone-900">Finished good</p>
                <p className="mt-1 text-xs text-stone-500">
                  Bottle, pouch, packet — sizes, MRP, case boxes for dispatch
                </p>
              </button>
              <button
                type="button"
                onClick={() =>
                  pickProductType(
                    'RAW_MATERIAL',
                    tab === 'raw_packaging' ? 'PACKAGING' : 'HONEY',
                  )
                }
                className={`rounded-2xl border-2 p-5 text-left transition hover:border-amber-600 hover:bg-amber-50/50 ${
                  tab === 'raw_honey' || tab === 'raw_packaging'
                    ? 'border-amber-600 bg-amber-50/60'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
                  <Droplets size={22} />
                </div>
                <p className="font-bold text-stone-900">Raw material</p>
                <p className="mt-1 text-xs text-stone-500">
                  Bulk honey, bottles, caps, labels — buy price & UOM for PO/GRN
                </p>
              </button>
            </div>
            <div className="rounded-xl bg-stone-50 p-3 text-xs text-stone-600">
              <p className="font-semibold text-stone-700">Raw sub-types</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <MfgBtn variant="secondary" size="sm" onClick={() => pickProductType('RAW_MATERIAL', 'HONEY')}>
                  <Droplets size={14} /> Honey
                </MfgBtn>
                <MfgBtn variant="secondary" size="sm" onClick={() => pickProductType('RAW_MATERIAL', 'PACKAGING')}>
                  <Boxes size={14} /> Packaging
                </MfgBtn>
                <MfgBtn variant="secondary" size="sm" onClick={() => pickProductType('RAW_MATERIAL', 'OTHER')}>
                  Other raw
                </MfgBtn>
              </div>
            </div>
          </div>
        ) : isFgWizard ? (
          <div className="space-y-6">
            <div className="flex gap-2 text-xs font-semibold">
              {['Primary details', 'Variations'].map((label, i) => (
                <span
                  key={label}
                  className={`rounded-full px-3 py-1 ${
                    wizardStep === i + 1 ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {i + 1}. {label}
                </span>
              ))}
            </div>

            {wizardStep === 1 ? (
              <section className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Primary details</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <MfgField label="Product name">
                    <MfgInput
                      value={form.name}
                      onChange={(e) => onProductNameChange(e.target.value)}
                      placeholder="Vedic Forest Honey"
                    />
                  </MfgField>
                  <MfgField label="Product code (SKU)">
                    <MfgInput
                      className={`font-mono uppercase ${autoProductCode ? 'bg-stone-50' : ''}`}
                      value={form.code}
                      onChange={(e) => onProductCodeChange(e.target.value.toUpperCase())}
                      placeholder="Auto from name"
                    />
                    {autoProductCode ? (
                      <p className="mt-1 text-2xs text-stone-500">Auto-generated from product name</p>
                    ) : (
                      <button
                        type="button"
                        className="mt-1 text-2xs font-medium text-emerald-700 hover:underline"
                        onClick={() => {
                          setAutoProductCode(true);
                          setForm((f) => ({
                            ...f,
                            code: autoProductCodeFromName(
                              f.name,
                              f.productKind,
                              f.rawMaterialClass,
                              f.productKind === 'FINISHED_GOOD'
                                ? brandCodeById.get(f.tenantBrandId)
                                : undefined,
                            ),
                          }));
                        }}
                      >
                        Reset to auto
                      </button>
                    )}
                  </MfgField>
                  <MfgField label="Finish type">
                    <MfgSelect value={form.finishType} onChange={(e) => setForm((f) => ({ ...f, finishType: e.target.value }))}>
                      {FINISH_TYPES.filter((t) => t.value).map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </MfgSelect>
                  </MfgField>
                  <TenantBrandPicker
                    required
                    value={form.tenantBrandId}
                    onChange={onTenantBrandChange}
                    enabled={sheetOpen && form.productKind === 'FINISHED_GOOD'}
                  />
                  {form.tenantBrandId && !fgBrandCode ? (
                    <p className="sm:col-span-2 text-2xs text-amber-800">
                      Select brand first — product code will include brand prefix (e.g. FG-BGO-…) so
                      child companies can share the same product name.
                    </p>
                  ) : null}
                  {categoryFieldUi}
                  <MfgField label="HSN code">
                    <MfgInput value={form.hsnCode} onChange={(e) => setForm((f) => ({ ...f, hsnCode: e.target.value }))} />
                  </MfgField>
                  <MfgField label="GST %">
                    <MfgInput type="number" value={form.gstPercent} onChange={(e) => setForm((f) => ({ ...f, gstPercent: e.target.value }))} />
                  </MfgField>
                  <MfgField label="Default unit">
                    <MfgSelect
                      value={form.primaryUom}
                      onChange={(e) => setForm((f) => ({ ...f, primaryUom: e.target.value }))}
                    >
                      {PRIMARY_UOMS.map((u) => (
                        <option key={u.value} value={u.value}>{u.label}</option>
                      ))}
                    </MfgSelect>
                  </MfgField>
                  <div className="sm:col-span-2">
                    <ProductImageField
                      label="Main product image"
                      value={form.imageUrl}
                      onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <MfgField label="Video URL (optional)">
                      <MfgInput
                        value={form.videoUrl}
                        onChange={(e) => setForm((f) => ({ ...f, videoUrl: e.target.value }))}
                        placeholder="YouTube / MP4 link"
                      />
                    </MfgField>
                  </div>
                </div>
              </section>
            ) : null}

            {wizardStep === 2 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Variations</h3>
                  <MfgBtn
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setFgVariants((rows) => {
                        const draft = emptyFgVariant();
                        return [
                          ...rows,
                          {
                            ...draft,
                            sku: computeAutoVariantSku(form.code, draft, rows.length),
                          },
                        ];
                      })
                    }
                  >
                    <Plus size={14} /> Add variation
                  </MfgBtn>
                </div>
                <p className="text-xs text-stone-500">Select primary unit (KG / Grams) and enter pack size value for each SKU.</p>
                <div className="space-y-3">
                  {fgVariants.map((v) => (
                    <div key={v.key} className="rounded-xl border border-stone-200 bg-stone-50/50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-900">Variation</span>
                        {fgVariants.length > 1 ? (
                          <button
                            type="button"
                            className="text-red-500 text-xs"
                            onClick={() => {
                              setFgVariants((rows) => rows.filter((r) => r.key !== v.key));
                              if (activeCaseVariantKey === v.key) {
                                setActiveCaseVariantKey(fgVariants.find((r) => r.key !== v.key)?.key ?? null);
                              }
                            }}
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <MfgField label="Variation name">
                          <MfgInput
                            placeholder="e.g. 250 GM"
                            value={v.variantName}
                            onChange={(e) => updateFgVariant(v.key, { variantName: e.target.value })}
                          />
                        </MfgField>
                        <MfgField label="SKU">
                          <MfgInput
                            className={`font-mono uppercase ${(v.skuAuto ?? true) ? 'bg-stone-50' : ''}`}
                            placeholder="Auto from size"
                            value={v.sku}
                            onChange={(e) => updateFgVariant(v.key, { sku: e.target.value.toUpperCase() })}
                          />
                          {(v.skuAuto ?? true) ? (
                            <p className="mt-1 text-2xs text-stone-500">Auto: {form.code || 'code'}-size</p>
                          ) : (
                            <button
                              type="button"
                              className="mt-1 text-2xs font-medium text-emerald-700 hover:underline"
                              onClick={() => updateFgVariant(v.key, { skuAuto: true })}
                            >
                              Reset to auto
                            </button>
                          )}
                        </MfgField>
                        <MfgField label="Unit">
                          <MfgSelect value={v.primaryUom} onChange={(e) => updateFgVariant(v.key, { primaryUom: e.target.value as FgVariantDraft['primaryUom'] })}>
                            {PRIMARY_UOMS.map((u) => (
                              <option key={u.value} value={u.value}>{u.label}</option>
                            ))}
                          </MfgSelect>
                        </MfgField>
                        <MfgField label="Pack size value">
                          <MfgInput
                            type="number"
                            placeholder="250"
                            value={v.netQuantity}
                            onChange={(e) => updateFgVariant(v.key, { netQuantity: e.target.value })}
                          />
                        </MfgField>
                        <MfgField label="Barcode">
                          <MfgInput
                            value={v.barcode}
                            onChange={(e) => updateFgVariant(v.key, { barcode: e.target.value })}
                            placeholder="EAN / SKU barcode"
                          />
                        </MfgField>
                        <MfgField label="MRP (₹)">
                          <MfgInput
                            type="number"
                            value={v.mrp}
                            onChange={(e) => patchFgVariantPricing(v.key, { mrp: e.target.value }, 'mrp')}
                          />
                        </MfgField>
                        <MfgField label="Discount %">
                          <MfgInput
                            type="number"
                            value={v.discountPct}
                            onChange={(e) => patchFgVariantPricing(v.key, { discountPct: e.target.value }, 'discount')}
                            placeholder="0"
                          />
                        </MfgField>
                        <MfgField label="Sell price (₹)">
                          <MfgInput
                            type="number"
                            value={v.sellingPrice}
                            onChange={(e) => patchFgVariantPricing(v.key, { sellingPrice: e.target.value }, 'sell')}
                          />
                        </MfgField>
                        <MfgField label="Case size name">
                          <MfgInput
                            value={v.casePacks[0]?.caseName ?? ''}
                            onChange={(e) => updateFgCase(v.key, 0, { caseName: e.target.value })}
                            placeholder="Standard carton"
                          />
                        </MfgField>
                        <MfgField label="Case qty (pcs/case)">
                          <MfgInput
                            type="number"
                            value={v.casePacks[0]?.unitsPerCase ?? ''}
                            onChange={(e) => updateFgCase(v.key, 0, { unitsPerCase: e.target.value })}
                            placeholder="12"
                          />
                        </MfgField>
                        <div className="sm:col-span-2">
                          <MfgField label="Case label prefix">
                            <MfgInput
                              placeholder="Vedic Hivery"
                              value={v.caseLabelPrefix}
                              onChange={(e) => updateFgVariant(v.key, { caseLabelPrefix: e.target.value })}
                            />
                          </MfgField>
                        </div>
                        <div className="sm:col-span-2">
                          <ProductImageField
                            label="Variation image (optional)"
                            value={v.imageUrl}
                            onChange={(url) => updateFgVariant(v.key, { imageUrl: url })}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : (
        <div className="space-y-6">
          {isRawForm ? (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              <Droplets size={14} />
              Raw material · {form.rawMaterialClass === 'PACKAGING' ? 'Packaging' : form.rawMaterialClass === 'HONEY' ? 'Honey' : 'Other'}
              <button type="button" className="ml-auto text-amber-700 underline" onClick={backToTypePicker}>
                Change type
              </button>
            </div>
          ) : null}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">
              {isFg && editingId ? 'Primary details' : 'Identity'}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label={isFg ? 'Product name' : 'Name'}>
              <MfgInput value={form.name} onChange={(e) => onProductNameChange(e.target.value)} />
            </MfgField>
            <MfgField label={isFg ? 'Product SKU / code' : 'Code (SKU)'}>
              <MfgInput
                className={`font-mono uppercase ${autoProductCode && isCreating ? 'bg-stone-50' : ''}`}
                value={form.code}
                onChange={(e) => onProductCodeChange(e.target.value.toUpperCase())}
                readOnly={!!editingId}
              />
              {isCreating && autoProductCode ? (
                <p className="mt-1 text-2xs text-stone-500">Auto-generated from name</p>
              ) : null}
            </MfgField>
              {categoryFieldUi}
              <div className="sm:col-span-2">
                <MfgField label="Description">
                  <MfgInput
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </MfgField>
              </div>
              {editingId ? (
                <MfgField label="Status">
                  <MfgSelect
                    value={form.isActive ? 'active' : 'inactive'}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.value === 'active' }))}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </MfgSelect>
                </MfgField>
              ) : null}
              {editingId ? (
                <MfgField label="Product type">
                  <MfgSelect
                    value={form.productKind}
                    onChange={(e) => setForm((f) => ({ ...f, productKind: e.target.value }))}
                  >
                    <option value="RAW_MATERIAL">Raw material</option>
                    <option value="FINISHED_GOOD">Finished good</option>
                    <option value="TRADING">Trading</option>
                  </MfgSelect>
                </MfgField>
              ) : null}
              {isFg ? (
                <TenantBrandPicker
                  value={form.tenantBrandId}
                  onChange={onTenantBrandChange}
                  enabled={sheetOpen && isFg}
                />
              ) : null}
              {isFg ? (
                <>
                  <MfgField label="Finish type">
                    <MfgSelect
                      value={form.finishType}
                      onChange={(e) => setForm((f) => ({ ...f, finishType: e.target.value }))}
                    >
                      {FINISH_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </MfgSelect>
                  </MfgField>
                  <MfgField label="Default unit">
                    <MfgSelect
                      value={form.primaryUom}
                      onChange={(e) => setForm((f) => ({ ...f, primaryUom: e.target.value }))}
                    >
                      {PRIMARY_UOMS.map((u) => (
                        <option key={u.value} value={u.value}>{u.label}</option>
                      ))}
                    </MfgSelect>
                  </MfgField>
                  <MfgField label="HSN code">
                    <MfgInput value={form.hsnCode} onChange={(e) => setForm((f) => ({ ...f, hsnCode: e.target.value }))} />
                  </MfgField>
                  <MfgField label="GST %">
                    <MfgInput
                      type="number"
                      value={form.gstPercent}
                      onChange={(e) => setForm((f) => ({ ...f, gstPercent: e.target.value }))}
                    />
                  </MfgField>
                  <div className="sm:col-span-2">
                    <ProductImageField
                      label="Main product image"
                      value={form.imageUrl}
                      onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <MfgField label="Video URL (optional)">
                      <MfgInput
                        value={form.videoUrl}
                        onChange={(e) => setForm((f) => ({ ...f, videoUrl: e.target.value }))}
                        placeholder="YouTube / MP4 link"
                      />
                    </MfgField>
                  </div>
                </>
              ) : null}
            </div>
          </section>

          {isRaw ? (
            <section className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Raw material</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <MfgField label="Raw class">
                  <MfgSelect
                    value={form.rawMaterialClass}
                    onChange={(e) => {
                      const rawMaterialClass = e.target.value;
                      setForm((f) => ({
                        ...f,
                        rawMaterialClass,
                        primaryUom: defaultPrimaryUomForRawClass(rawMaterialClass),
                        secondaryUom: defaultSecondaryUomForRawClass(rawMaterialClass),
                        secondaryUomFactor: rawMaterialClass === 'HONEY' ? '27.5' : '',
                        gstPercent: rawMaterialClass === 'PACKAGING' ? '18' : '5',
                      }));
                      if (rawMaterialClass === 'PACKAGING') {
                        setPackagingVariants([emptyPackagingVariant()]);
                      }
                    }}
                  >
                    <option value="HONEY">Honey (bulk)</option>
                    <option value="PACKAGING">Packaging (bottle, cap, label)</option>
                    <option value="OTHER">Other</option>
                  </MfgSelect>
                </MfgField>
                <MfgField label="Buy price (₹/primary UOM)">
                  <MfgInput
                    type="number"
                    value={form.buyPrice}
                    onChange={(e) => setForm((f) => ({ ...f, buyPrice: e.target.value }))}
                  />
                </MfgField>
                {isHoney ? (
                  <>
                    <MfgField label="Honey variety">
                      <MfgInput
                        value={form.honeyVariety}
                        onChange={(e) => setForm((f) => ({ ...f, honeyVariety: e.target.value }))}
                        placeholder="Forest, Ginger, Multiflora…"
                      />
                    </MfgField>
                    <MfgField label="Source level">
                      <MfgSelect
                        value={form.sourceLevel}
                        onChange={(e) => setForm((f) => ({ ...f, sourceLevel: e.target.value }))}
                      >
                        <option value="FARMER">Farmer</option>
                        <option value="VENDOR">Vendor</option>
                        <option value="COOP">Co-op</option>
                      </MfgSelect>
                    </MfgField>
                  </>
                ) : null}
              </div>
            </section>
          ) : null}

          {!isFg ? (
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">UOM & tax</h3>
            <p className="text-xs text-stone-500">
              {isPackaging
                ? 'Stock in pieces/bottles (PCS, BTL, JAR). Sizes go under variations below.'
                : 'Pick GST unit codes — do not type free text.'}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <MfgField label={isPackaging ? 'Stock UOM (how you count)' : 'Primary UOM'}>
                <MfgSelect
                  value={form.primaryUom}
                  onChange={(e) => setForm((f) => ({ ...f, primaryUom: e.target.value }))}
                >
                  {primaryUomOptions(form.rawMaterialClass, form.productKind).map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Secondary UOM (optional)">
                <MfgSelect
                  value={form.secondaryUom}
                  onChange={(e) => setForm((f) => ({ ...f, secondaryUom: e.target.value }))}
                >
                  {secondaryUomOptions(form.rawMaterialClass).map((o) => (
                    <option key={o.value || 'none'} value={o.value}>{o.label}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              {form.secondaryUom ? (
                <MfgField label={`1 ${form.secondaryUom} = how many ${form.primaryUom}?`}>
                  <MfgInput
                    type="number"
                    value={form.secondaryUomFactor}
                    onChange={(e) => setForm((f) => ({ ...f, secondaryUomFactor: e.target.value }))}
                    placeholder={isHoney ? '27.5' : '24'}
                  />
                </MfgField>
              ) : null}
              <MfgField label="GST %">
                <MfgInput
                  type="number"
                  value={form.gstPercent}
                  onChange={(e) => setForm((f) => ({ ...f, gstPercent: e.target.value }))}
                />
              </MfgField>
            </div>
          </section>
          ) : null}

          {isPackaging && !editingId ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Variations</h3>
                  <p className="text-xs text-stone-500">
                    Each size gets barcode + unit cost (internal godown / PO only — not branch retail).
                  </p>
                </div>
                <MfgBtn
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPackagingVariants((rows) => [...rows, emptyPackagingVariant()])}
                >
                  <Plus size={14} className="mr-1 inline" /> Add variation
                </MfgBtn>
              </div>
              <div className="space-y-3">
                {packagingVariants.map((v, vi) => (
                  <div
                    key={v.key}
                    className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-stone-600">Variation {vi + 1}</p>
                      {packagingVariants.length > 1 ? (
                        <button
                          type="button"
                          className="text-xs text-red-600 hover:underline"
                          onClick={() =>
                            setPackagingVariants((rows) => rows.filter((r) => r.key !== v.key))
                          }
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <MfgField label="Variation name">
                        <MfgInput
                          value={v.variantName}
                          onChange={(e) =>
                            setPackagingVariants((rows) =>
                              rows.map((r) =>
                                r.key === v.key ? { ...r, variantName: e.target.value } : r,
                              ),
                            )
                          }
                          placeholder="e.g. 250 GM glass jar"
                        />
                      </MfgField>
                      <MfgField label="Size value">
                        <MfgInput
                          type="number"
                          value={v.netQuantity}
                          onChange={(e) =>
                            setPackagingVariants((rows) =>
                              rows.map((r) =>
                                r.key === v.key ? { ...r, netQuantity: e.target.value } : r,
                              ),
                            )
                          }
                          placeholder="250"
                        />
                      </MfgField>
                      <MfgField label="Size unit">
                        <MfgSelect
                          value={v.sizeUom}
                          onChange={(e) =>
                            setPackagingVariants((rows) =>
                              rows.map((r) =>
                                r.key === v.key ? { ...r, sizeUom: e.target.value } : r,
                              ),
                            )
                          }
                        >
                          <option value="GM">GM</option>
                          <option value="KG">KG</option>
                          <option value="ML">ML</option>
                          <option value="LTR">LTR</option>
                          <option value="PCS">PCS</option>
                        </MfgSelect>
                      </MfgField>
                      <MfgField label="SKU (optional)">
                        <MfgInput
                          value={v.sku}
                          onChange={(e) =>
                            setPackagingVariants((rows) =>
                              rows.map((r) => (r.key === v.key ? { ...r, sku: e.target.value } : r)),
                            )
                          }
                          placeholder="Auto from code"
                        />
                      </MfgField>
                      <MfgField label="Barcode">
                        <MfgInput
                          value={v.barcode}
                          onChange={(e) =>
                            setPackagingVariants((rows) =>
                              rows.map((r) => (r.key === v.key ? { ...r, barcode: e.target.value } : r)),
                            )
                          }
                          placeholder="EAN / scan code"
                        />
                      </MfgField>
                      <MfgField label="Reference MRP (₹)">
                        <MfgInput
                          type="number"
                          value={v.mrp}
                          onChange={(e) => patchPackagingVariantPricing(v.key, { mrp: e.target.value }, 'mrp')}
                        />
                      </MfgField>
                      <MfgField label="Discount %">
                        <MfgInput
                          type="number"
                          value={v.discountPct}
                          onChange={(e) =>
                            patchPackagingVariantPricing(v.key, { discountPct: e.target.value }, 'discount')
                          }
                          placeholder="0"
                        />
                      </MfgField>
                      <MfgField label="Unit buy / cost (₹)">
                        <MfgInput
                          type="number"
                          value={v.sellingPrice}
                          onChange={(e) =>
                            patchPackagingVariantPricing(v.key, { sellingPrice: e.target.value }, 'sell')
                          }
                        />
                      </MfgField>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {!editingId && !isPackaging ? (
            <section className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Default variant</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <MfgField label="Variant name">
                  <MfgInput
                    value={form.variantName}
                    onChange={(e) => setForm((f) => ({ ...f, variantName: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="SKU">
                  <MfgInput value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} />
                </MfgField>
              </div>
            </section>
          ) : null}

          {editingId && (isFg || isPackaging) ? (
            <section ref={variantSectionRef} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Variations</h3>
                <p className="text-2xs text-stone-500">
                  {isPackaging
                    ? 'Name, size & SKU per packaging item'
                    : 'MRP, discount, sell price, barcode & case per size'}
                </p>
              </div>
              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/50 p-3">
                {variants.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-stone-100"
                  >
                    <div>
                      <p className="font-medium text-stone-900">{v.variantName}</p>
                      <p className="text-xs text-stone-500">
                        {v.sku ?? '—'} · {v.netQuantity}{v.primaryUom ? ` ${v.primaryUom}` : ''} · Stock {v.stockOnHand}
                        {isFg && v.mrp != null ? ` · MRP ₹${v.mrp}` : ''}
                        {isFg && v.casePacks?.length ? ` · ${v.casePacks.length} case size(s)` : ''}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {isFg ? (
                        <button
                          type="button"
                          className="rounded px-2 py-1 text-2xs font-semibold text-emerald-700 hover:bg-emerald-50"
                          onClick={() => {
                            setCasePackVariantId(v.id);
                            setCasePackLabelPrefix(v.caseLabelPrefix ?? v.casePacks?.[0]?.labelPrefix ?? '');
                            setCasePackEdit(
                              v.casePacks?.length
                                ? v.casePacks.map((c) => ({
                                    caseName: c.caseName,
                                    heightCm: c.heightCm != null ? String(c.heightCm) : '',
                                    breadthCm: c.breadthCm != null ? String(c.breadthCm) : '',
                                    lengthCm: c.lengthCm != null ? String(c.lengthCm) : '',
                                    unitsPerCase: String(c.unitsPerCase),
                                  }))
                                : [emptyCasePack()],
                            );
                          }}
                        >
                          Cases
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="rounded p-1 text-stone-500 hover:bg-stone-100"
                        onClick={() => {
                          setEditingVariantId(v.id);
                          const mrp = v.mrp != null ? Number(v.mrp) : 0;
                          const sell = v.sellingPrice != null ? Number(v.sellingPrice) : 0;
                          setVariantDraft({
                            variantName: v.variantName,
                            sku: v.sku ?? '',
                            barcode: v.barcode ?? '',
                            primaryUom: v.primaryUom ?? 'GM',
                            netQuantity: String(v.netQuantity),
                            mrp: v.mrp != null ? String(v.mrp) : '',
                            discountPct: mrp > 0 && sell > 0 ? String(discountFromMrpSell(mrp, sell)) : '',
                            sellingPrice: v.sellingPrice != null ? String(v.sellingPrice) : '',
                            caseLabelPrefix: v.caseLabelPrefix ?? '',
                            caseName: v.casePacks?.[0]?.caseName ?? 'Standard carton',
                            unitsPerCase: v.casePacks?.[0] ? String(v.casePacks[0].unitsPerCase) : '12',
                            imageUrl: v.imageUrl ?? '',
                          });
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      {variants.length > 1 ? (
                        <button
                          type="button"
                          className="rounded p-1 text-red-500 hover:bg-red-50"
                          onClick={() => removeVariant.mutate({ productId: editingId, variantId: v.id })}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}

                <div className="mt-3 space-y-2 border-t border-stone-200 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-stone-600">
                      {editingVariantId ? 'Edit variation' : 'Add variation'}
                    </p>
                    {editingVariantId ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                        onClick={resetVariantDraft}
                      >
                        + New variation
                      </button>
                    ) : null}
                  </div>
                  {renderVariantDraftFields(isFg, isPackaging)}
                  <MfgBtn
                    variant="secondary"
                    className="w-full sm:w-auto"
                    disabled={!variantDraft.variantName.trim() || saveVariant.isPending}
                    onClick={() =>
                      saveVariant.mutate({
                        productId: editingId!,
                        variantId: editingVariantId,
                        forFg: isFg,
                      })
                    }
                  >
                    <Plus size={14} className="mr-1 inline" />
                    {editingVariantId ? 'Update variation' : 'Add variation'}
                  </MfgBtn>
                </div>
              </div>
            </section>
          ) : null}

          {casePackVariantId && editingId ? (
            <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/30 p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Edit case boxes</h3>
                <button type="button" className="text-xs text-stone-500" onClick={() => setCasePackVariantId(null)}>
                  Close
                </button>
              </div>
              <MfgField label="Case label prefix (this variation)">
                <MfgInput
                  placeholder="Vedic Hivery"
                  value={casePackLabelPrefix}
                  onChange={(e) => setCasePackLabelPrefix(e.target.value)}
                />
              </MfgField>
              {casePackEdit.map((c, ci) => (
                <div key={ci} className="rounded-lg bg-white p-3 space-y-2 ring-1 ring-stone-100">
                  <MfgInput placeholder="Case name" value={c.caseName} onChange={(e) => setCasePackEdit((rows) => rows.map((r, i) => (i === ci ? { ...r, caseName: e.target.value } : r)))} />
                  <div className="grid grid-cols-3 gap-2">
                    <MfgInput type="number" placeholder="H cm" value={c.heightCm} onChange={(e) => setCasePackEdit((rows) => rows.map((r, i) => (i === ci ? { ...r, heightCm: e.target.value } : r)))} />
                    <MfgInput type="number" placeholder="B cm" value={c.breadthCm} onChange={(e) => setCasePackEdit((rows) => rows.map((r, i) => (i === ci ? { ...r, breadthCm: e.target.value } : r)))} />
                    <MfgInput type="number" placeholder="L cm" value={c.lengthCm} onChange={(e) => setCasePackEdit((rows) => rows.map((r, i) => (i === ci ? { ...r, lengthCm: e.target.value } : r)))} />
                  </div>
                  <MfgInput type="number" placeholder="Pieces per case" value={c.unitsPerCase} onChange={(e) => setCasePackEdit((rows) => rows.map((r, i) => (i === ci ? { ...r, unitsPerCase: e.target.value } : r)))} />
                </div>
              ))}
              <div className="flex gap-2">
                <MfgBtn variant="secondary" size="sm" onClick={() => setCasePackEdit((rows) => [...rows, emptyCasePack()])}>
                  <Plus size={14} /> Add case size
                </MfgBtn>
                <MfgBtn size="sm" disabled={saveCasePacks.isPending} onClick={() => saveCasePacks.mutate()}>
                  Save cases
                </MfgBtn>
              </div>
            </section>
          ) : null}
        </div>
        )}
      </MfgSheet>

      <MfgSheet
        open={variantSheetOpen}
        onClose={closeVariantSheet}
        title={editingVariantId ? 'Edit variation' : 'Add variation'}
        description={
          variantContextProduct
            ? `${variantContextProduct.name} · ${variantContextProduct.code}`
            : undefined
        }
        className="sm:max-w-lg"
        footer={
          <div className="flex w-full flex-wrap gap-2">
            {variantContextProduct ? (
              <MfgBtn
                variant="secondary"
                onClick={() => openEdit(variantContextProduct)}
              >
                Edit full product
              </MfgBtn>
            ) : null}
            <div className="flex-1" />
            <MfgBtn
              disabled={!variantDraft.variantName.trim() || saveVariant.isPending || !variantProductId}
              onClick={() =>
                variantProductId &&
                saveVariant.mutate({
                  productId: variantProductId,
                  variantId: editingVariantId,
                  forFg: !!variantSheetIsFg,
                })
              }
            >
              {editingVariantId ? 'Update variation' : 'Add variation'}
            </MfgBtn>
            <MfgBtn variant="secondary" onClick={closeVariantSheet}>Cancel</MfgBtn>
          </div>
        }
      >
        <div className="space-y-4">
          {variantSheetVariants.length > 0 ? (
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
              <p className="text-2xs font-bold uppercase tracking-wide text-stone-500 mb-2">
                Existing ({variantSheetVariants.length})
              </p>
              <ul className="space-y-1.5 text-sm">
                {variantSheetVariants.map((v) => (
                  <li
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-stone-100"
                  >
                    <span className="font-medium text-stone-800">{v.variantName}</span>
                    <button
                      type="button"
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                      onClick={() =>
                        variantContextProduct && openEditVariationOnly(variantContextProduct, v)
                      }
                    >
                      Edit
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-xs font-semibold text-stone-600">
                {editingVariantId ? 'Variation details' : 'New variation'}
              </p>
              {editingVariantId ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                  onClick={resetVariantDraft}
                >
                  + New variation
                </button>
              ) : null}
            </div>
            {renderVariantDraftFields(!!variantSheetIsFg, !!variantSheetIsPackaging)}
          </div>
        </div>
      </MfgSheet>

      <MfgSheet
        open={!!cloneTarget}
        onClose={() => {
          setCloneTarget(null);
          setCloneBrandIds([]);
        }}
        title="Copy master to other brands"
        description={
          cloneTarget
            ? `Same name & variations for each brand — new codes like FG-{BRAND}-…. Source: ${cloneTarget.name} (${cloneTarget.tenantBrandName ?? 'brand'})`
            : undefined
        }
        footer={
          <div className="flex gap-2">
            <MfgBtn
              disabled={!cloneBrandIds.length || cloneToBrands.isPending}
              onClick={() => cloneToBrands.mutate()}
            >
              {cloneToBrands.isPending ? 'Copying…' : `Copy to ${cloneBrandIds.length || '…'} brand(s)`}
            </MfgBtn>
            <MfgBtn
              variant="secondary"
              onClick={() => {
                setCloneTarget(null);
                setCloneBrandIds([]);
              }}
            >
              Cancel
            </MfgBtn>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-stone-600">
            Barcodes are not copied — assign per brand after copy. SKUs and case packs match the master.
          </p>
          {cloneBrandOptions.length === 0 ? (
            <p className="text-sm text-amber-800">Add more brands under Setup → Org to copy this product.</p>
          ) : (
            <ul className="space-y-2">
              {cloneBrandOptions.map((b) => {
                const checked = cloneBrandIds.includes(b.id);
                return (
                  <li key={b.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-stone-200 px-3 py-2 hover:bg-stone-50">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-700"
                        checked={checked}
                        onChange={() => {
                          setCloneBrandIds((ids) =>
                            checked ? ids.filter((id) => id !== b.id) : [...ids, b.id],
                          );
                        }}
                      />
                      <span className="text-sm font-medium text-stone-900">{b.name}</span>
                      <span className="text-xs font-mono text-stone-500">{b.code}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </MfgSheet>

      <MfgSheet
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete product?"
        description={
          deleteTarget
            ? `${deleteTarget.name} (${deleteTarget.code}) will be archived. Products with stock cannot be deleted.`
            : undefined
        }
        footer={
          <div className="flex gap-2">
            <MfgBtn
              variant="danger"
              disabled={remove.isPending}
              onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
            >
              Delete
            </MfgBtn>
            <MfgBtn variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</MfgBtn>
          </div>
        }
      >
        <p className="text-sm text-stone-600">
          Prefer deactivating if this product appears in historical POs, BOMs, or packing runs.
        </p>
      </MfgSheet>

      <MfgSheet
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        zIndex={60}
        title="New category"
        description={`For ${categoryTypeLabel.toLowerCase()} products`}
        className="sm:max-w-md"
        footer={
          <div className="flex gap-2">
            <MfgBtn
              disabled={!newCategory.code.trim() || !newCategory.name.trim() || createCategory.isPending}
              onClick={() => createCategory.mutate()}
            >
              Save category
            </MfgBtn>
            <MfgBtn variant="secondary" onClick={() => setCategoryModalOpen(false)}>Cancel</MfgBtn>
          </div>
        }
      >
        <div className="space-y-4">
          <MfgField label="Category code">
            <MfgInput
              placeholder={categoryCodePlaceholder}
              value={newCategory.code}
              onChange={(e) => setNewCategory((c) => ({ ...c, code: e.target.value.toUpperCase() }))}
              className="font-mono uppercase"
            />
          </MfgField>
          <MfgField label="Category name">
            <MfgInput
              placeholder="e.g. Honey bottles"
              value={newCategory.name}
              onChange={(e) => setNewCategory((c) => ({ ...c, name: e.target.value }))}
            />
          </MfgField>
          <p className="text-xs text-stone-500">
            Saved under <strong>{categoryTypeLabel}</strong> — only shown for this product type.
          </p>
        </div>
      </MfgSheet>
    </div>
  );
}
