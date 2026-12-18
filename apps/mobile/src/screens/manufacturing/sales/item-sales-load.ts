import type { BranchSummary } from '../../../lib/branch-context';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { resolvePublicUrl } from '../../../lib/media-url';
import type { TreasuryPeriod } from '../../../components/manufacturing/treasury-period-picker';
import type { StockItem } from '../stock/stock-types';
import {
  rollupItemSalesFromBills,
  type BrandSalesRow,
  type ItemSalesBillLine,
  type ItemSalesRow,
} from './item-sales-rollup';

export type ItemSalesScopeMode = 'all' | 'company' | 'branch';

type VariantMeta = {
  productName: string;
  variantName: string;
  brandName: string;
  imageUrl?: string;
};

function pickBrand(...candidates: Array<string | null | undefined>): string | null {
  for (const c of candidates) {
    const t = c?.trim();
    if (t) return t;
  }
  return null;
}

function mergeVariantMetaMaps(...maps: Map<string, VariantMeta>[]): Map<string, VariantMeta> {
  const out = new Map<string, VariantMeta>();
  for (const m of maps) {
    for (const [id, meta] of m) {
      const prev = out.get(id);
      if (!prev) {
        out.set(id, { ...meta });
        continue;
      }
      if (!prev.brandName && meta.brandName) prev.brandName = meta.brandName;
      if (!prev.variantName && meta.variantName) prev.variantName = meta.variantName;
      if (!prev.productName && meta.productName) prev.productName = meta.productName;
      if (!prev.imageUrl && meta.imageUrl) prev.imageUrl = meta.imageUrl;
    }
  }
  return out;
}

function mapBillLines(
  lines: Array<Record<string, unknown>>,
  metaByVariant: Map<string, VariantMeta>,
): ItemSalesBillLine[] {
  return lines.map((line) => {
    const variantId = line.variantId != null ? String(line.variantId) : '';
    const meta = variantId ? metaByVariant.get(variantId) : undefined;
    const brandName = pickBrand(
      line.brandName != null ? String(line.brandName) : null,
      meta?.brandName,
    );
    return {
      variantId,
      productName: String(line.productName ?? meta?.productName ?? 'Product'),
      variantName: line.variantName != null ? String(line.variantName) : meta?.variantName ?? null,
      brandName,
      imageUrl:
        line.imageUrl != null
          ? resolvePublicUrl(String(line.imageUrl)) ?? String(line.imageUrl)
          : meta?.imageUrl ?? null,
      quantity: Number(line.quantity ?? 0),
      lineTotal: Number(line.lineTotal ?? 0),
      taxableAmount: Number(line.taxableAmount ?? 0),
    };
  });
}

async function fetchBranchBills(branchId: string, period: TreasuryPeriod) {
  const res = await manufacturingApi.retailBranchSalesReport(branchId, {
    from: period.from,
    to: period.to,
  });
  const data = unwrapData<{ bills?: Array<{ lines?: Array<Record<string, unknown>> }> }>(res.data);
  return data.bills ?? [];
}

async function mergeStockMeta(branchIds: string[]): Promise<Map<string, VariantMeta>> {
  const stockByVariant = new Map<string, VariantMeta>();
  const concurrency = 4;
  for (let i = 0; i < branchIds.length; i += concurrency) {
    const chunk = branchIds.slice(i, i + concurrency);
    const parts = await Promise.all(
      chunk.map((id) => manufacturingApi.branchStock(id).catch(() => null)),
    );
    for (const res of parts) {
      if (!res) continue;
      const data = unwrapData<{ items?: StockItem[] }>(res.data);
      for (const item of data.items ?? []) {
        const vid = String(item.variantId);
        const brandName = item.brandName ? String(item.brandName) : '';
        const entry: VariantMeta = {
          productName: String(item.productName ?? ''),
          variantName: item.variantName ? String(item.variantName) : '',
          brandName,
          imageUrl: item.imageUrl ? resolvePublicUrl(item.imageUrl) : undefined,
        };
        const prev = stockByVariant.get(vid);
        if (!prev) {
          stockByVariant.set(vid, entry);
        } else if (!prev.brandName && entry.brandName) {
          prev.brandName = entry.brandName;
        }
      }
    }
  }
  return stockByVariant;
}

async function fetchCatalogVariantMeta(variantIds: string[]): Promise<Map<string, VariantMeta>> {
  const map = new Map<string, VariantMeta>();
  const unique = [...new Set(variantIds.filter(Boolean))];
  const chunkSize = 80;
  const api = manufacturingApi as typeof manufacturingApi & {
    catalogVariantDisplay?: (ids: string[]) => Promise<{ data: unknown }>;
  };
  if (!api.catalogVariantDisplay) return map;

  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const res = await api.catalogVariantDisplay(chunk).catch(() => null);
    if (!res) continue;
    const data = unwrapData<{ variants?: Array<Record<string, unknown>> }>(res.data);
    for (const v of data.variants ?? []) {
      const id = String(v.id);
      map.set(id, {
        productName: String(v.productName ?? ''),
        variantName: v.variantName != null ? String(v.variantName) : '',
        brandName: v.brandName != null ? String(v.brandName) : '',
        imageUrl: v.imageUrl ? resolvePublicUrl(String(v.imageUrl)) : undefined,
      });
    }
  }
  return map;
}

export async function loadItemSalesReport(params: {
  period: TreasuryPeriod;
  scopeMode: ItemSalesScopeMode;
  selectedCompanyId: string | null;
  selectedBranchId: string | null;
  branches: BranchSummary[];
}): Promise<{ items: ItemSalesRow[]; brands: BrandSalesRow[]; branchCount: number }> {
  const { period, scopeMode, selectedCompanyId, selectedBranchId, branches } = params;

  let branchIds: string[] = [];
  if (scopeMode === 'branch' && selectedBranchId) {
    branchIds = [selectedBranchId];
  } else if (scopeMode === 'company' && selectedCompanyId) {
    branchIds = branches.filter((b) => b.legalEntityId === selectedCompanyId).map((b) => b.id);
  } else {
    branchIds = branches.map((b) => b.id);
  }

  if (!branchIds.length) {
    return { items: [], brands: [], branchCount: 0 };
  }

  const rawBills: Array<{ lines?: Array<Record<string, unknown>> }> = [];
  const concurrency = 4;
  for (let i = 0; i < branchIds.length; i += concurrency) {
    const chunk = branchIds.slice(i, i + concurrency);
    const chunkBills = await Promise.all(
      chunk.map((id) => fetchBranchBills(id, period).catch(() => [])),
    );
    for (const bills of chunkBills) {
      rawBills.push(...bills);
    }
  }

  const variantIds: string[] = [];
  for (const b of rawBills) {
    for (const line of b.lines ?? []) {
      if (line.variantId != null) variantIds.push(String(line.variantId));
    }
  }

  const [catalogMeta, stockMeta] = await Promise.all([
    fetchCatalogVariantMeta(variantIds),
    mergeStockMeta(branchIds),
  ]);
  const metaByVariant = mergeVariantMetaMaps(catalogMeta, stockMeta);

  const allBills = rawBills.map((b) => ({
    lines: mapBillLines(b.lines ?? [], metaByVariant),
  }));

  const rolled = rollupItemSalesFromBills(allBills);
  return { ...rolled, branchCount: branchIds.length };
}
