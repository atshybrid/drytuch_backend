'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ChevronDown, Plus, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  fetchAndShowPrintPreview,
  openPrintPreviewWindow,
} from '@/lib/mfg-print-preview';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { mfgCanFinance, getMfgPermissions } from '@/lib/mfg-permissions';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { HoneyBarcodeScanner } from '@/components/manufacturing/honey-barcode-scanner';
import {
  cleanFgProductDisplayName,
  formatSaleProductLabel,
  saleCatalogOptionAttrs,
  saleStockTone,
  saleStockToneTextClass,
  type SaleStockTone,
} from '@/features/manufacturing/sale-product-label';
import {
  formatOutletLotLabel,
  parseReleasedBatches,
  type OutletLotOption,
} from '@/features/manufacturing/outlet-lot-options';
import { formatFgBatchNoDisplay } from '@/features/manufacturing/fg-batch-label';
import {
  icPoRemainingQty,
  type IcPoPrefillLine,
} from '@/features/manufacturing/ic-po-plant-workflow';
import {
  MfgIntercompanyFlowStrip,
} from '@/features/manufacturing/intercompany/mfg-intercompany-flow-ui';
import { MfgPlantIntercompanyQuickNav } from '@/features/manufacturing/intercompany/mfg-intercompany-quick-nav';

type InvVariant = {
  variantId: string;
  variantName: string;
  sku: string | null;
  barcode?: string | null;
  sellingPrice: number | null;
  unitsPerCase?: number;
  stockOnHand: number;
  fullCases?: number;
  fifoLot?: {
    productionBatchId?: string;
    lotNo: string | null;
    expiryDate: string | null;
    batchNo: string;
    quantityRemaining?: number;
  } | null;
  releasedBatches?: Array<{
    productionBatchId: string;
    batchNo: string;
    warehouseId?: string;
    lotNo?: string | null;
    expiryDate?: string | null;
    quantityRemaining: number;
  }>;
};

type InvItem = {
  productId: string;
  code: string;
  name: string;
  hsnCode: string | null;
  mrp: number | null;
  unitsPerCase: number;
  variants: InvVariant[];
};

type FgProduct = {
  id: string;
  code?: string;
  name: string;
  hsnCode?: string | null;
  mrp?: number | null;
  gstPercent: number | null;
  tenantBrandName?: string | null;
  unitsPerCase?: number | null;
  variants: Array<{
    id: string;
    variantName?: string;
    sku?: string | null;
    sellingPrice?: number | null;
    mrp?: number | null;
    stockOnHand?: number;
    unitsPerCase?: number;
    fullCases?: number;
  }>;
};

type Customer = {
  id: string;
  displayName: string;
  partnerKind: string;
  code?: string;
  mobile?: string;
  gstin?: string | null;
  paymentTermsDays?: number;
  creditLimit?: number;
  currentOutstanding?: number;
  availableCredit?: number;
  linkedLegalEntityId?: string | null;
};

type CatalogItem = {
  variantId: string;
  productId: string;
  productCode: string;
  productName: string;
  variantName: string;
  sku: string;
  hsnCode: string;
  gstPercent: number;
  rate: number;
  stockOnHand: number;
  fullCases: number;
  unitsPerCase: number;
  uom: string;
  label: string;
  stockTone: SaleStockTone;
  barcode: string;
  outletLots: OutletLotOption[];
};

type GstTreatment = 'INCLUSIVE' | 'EXCLUSIVE';
type BillingUnit = 'PCS' | 'CASE';

type LineKind = 'paid' | 'scheme_free' | 'manual_free';

type DraftLine = {
  key: string;
  variantId: string;
  productId?: string;
  productCode: string;
  productName: string;
  variantName: string;
  sku: string;
  hsnCode: string;
  gstPercent: number;
  stockOnHand: number;
  unitsPerCase: number;
  fullCases: number;
  billingUnit: BillingUnit;
  uom: string;
  qty: string;
  rate: string;
  lineKind?: LineKind;
  schemeId?: string;
  schemeSourceKey?: string;
  productionBatchId?: string | null;
  batchNo?: string | null;
  fifoExpiry?: string | null;
};

type FreeItemScheme = {
  id: string;
  buyTenantProductId?: string | null;
  buyVariantId?: string | null;
  freeGrantType: 'SAME_AS_BOUGHT' | 'OTHER_PRODUCT' | 'SPECIFIC_VARIANT';
  freeTenantProductId?: string | null;
  freeVariantId?: string | null;
  buyQty: number;
  freeQty: number;
  isActive?: boolean;
};

function isFreeLine(line: DraftLine) {
  return line.lineKind === 'scheme_free' || line.lineKind === 'manual_free';
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function newLine(): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: '',
    productCode: '',
    productName: '',
    variantName: '',
    sku: '',
    hsnCode: '',
    gstPercent: 5,
    stockOnHand: 0,
    unitsPerCase: 12,
    fullCases: 0,
    billingUnit: 'PCS',
    uom: 'PCS',
    qty: '',
    rate: '',
  };
}

function lineFromCatalog(item: CatalogItem, qty = '1'): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: item.variantId,
    productId: item.productId,
    productCode: item.productCode,
    productName: item.productName,
    variantName: item.variantName,
    sku: item.sku,
    hsnCode: item.hsnCode,
    gstPercent: item.gstPercent,
    stockOnHand: item.stockOnHand,
    unitsPerCase: item.unitsPerCase,
    fullCases: item.fullCases,
    billingUnit: 'PCS',
    uom: item.uom,
    qty,
    rate: String(item.rate),
    productionBatchId: null,
    batchNo: null,
    fifoExpiry: null,
  };
}

function lineQty(line: DraftLine) {
  return Number(line.qty) || 0;
}

/** Free-qty schemes count base units (pcs); case qty is converted. */
function schemeQualifyingQty(line: DraftLine) {
  const qty = lineQty(line);
  if (line.billingUnit === 'CASE') return qty * (line.unitsPerCase || 1);
  return qty;
}

function stockQty(line: DraftLine) {
  const qty = lineQty(line);
  if (line.billingUnit === 'CASE') return qty * (line.unitsPerCase || 1);
  return qty;
}

function maxBillQty(line: DraftLine, catalog: CatalogItem[]) {
  const item = catalog.find((c) => c.variantId === line.variantId);
  const batch = item?.outletLots.find((b) => b.productionBatchId === line.productionBatchId);
  const pcs = batch ? batch.quantityRemaining : line.stockOnHand;
  const upc = line.unitsPerCase || 1;
  if (line.billingUnit === 'CASE') return Math.floor(pcs / upc);
  return pcs;
}

function lineNeedsBatch(line: DraftLine, catalog: CatalogItem[]) {
  if (!line.variantId || isFreeLine(line)) return false;
  const item = catalog.find((c) => c.variantId === line.variantId);
  return (item?.outletLots.length ?? 0) > 0;
}

function lineGross(line: DraftLine) {
  if (isFreeLine(line)) return 0;
  return round2(lineQty(line) * (Number(line.rate) || 0));
}

function lineTaxable(line: DraftLine, gstTreatment: GstTreatment) {
  const gross = lineGross(line);
  if (gstTreatment === 'INCLUSIVE' && line.gstPercent > 0) {
    return round2(gross / (1 + line.gstPercent / 100));
  }
  return gross;
}

function lineGst(line: DraftLine, gstTreatment: GstTreatment) {
  const gross = lineGross(line);
  if (gstTreatment === 'INCLUSIVE' && line.gstPercent > 0) {
    return round2(gross - lineTaxable(line, gstTreatment));
  }
  return round2((lineTaxable(line, gstTreatment) * line.gstPercent) / 100);
}

function lineTotal(line: DraftLine, gstTreatment: GstTreatment) {
  if (gstTreatment === 'INCLUSIVE') return lineGross(line);
  return round2(lineTaxable(line, gstTreatment) + lineGst(line, gstTreatment));
}

function normalizePaidLines(rows: DraftLine[]) {
  const paid = rows.filter((l) => !isFreeLine(l));
  const filled = paid.filter((l) => l.variantId);
  return filled.length ? [...filled, newLine()] : [newLine()];
}

function resolveFreeVariantId(
  scheme: FreeItemScheme,
  purchasedVariantId: string,
  catalog: CatalogItem[],
): string | null {
  if (scheme.freeGrantType === 'SAME_AS_BOUGHT') return purchasedVariantId;
  if (scheme.freeGrantType === 'SPECIFIC_VARIANT' && scheme.freeVariantId) return scheme.freeVariantId;
  if (scheme.freeGrantType === 'OTHER_PRODUCT' && scheme.freeTenantProductId) {
    if (scheme.freeVariantId) return scheme.freeVariantId;
    const first = catalog.find((c) => c.productId === scheme.freeTenantProductId);
    return first?.variantId ?? null;
  }
  return purchasedVariantId;
}

function lineMatchesFreeScheme(line: DraftLine, scheme: FreeItemScheme) {
  if (scheme.isActive === false || scheme.buyQty < 1 || scheme.freeQty < 1) return false;
  if (scheme.buyVariantId) return scheme.buyVariantId === line.variantId;
  if (scheme.buyTenantProductId) return line.productId === scheme.buyTenantProductId;
  return false;
}

function recomputeSaleLines(
  rows: DraftLine[],
  freeSchemes: FreeItemScheme[],
  catalog: CatalogItem[],
): DraftLine[] {
  const manualFree = rows.filter((l) => l.lineKind === 'manual_free');
  const paid = normalizePaidLines(rows.filter((l) => l.lineKind !== 'scheme_free' && l.lineKind !== 'manual_free'));
  const schemeFree: DraftLine[] = [];

  const schemeTotals = new Map<
    string,
    { scheme: FreeItemScheme; totalQty: number; sourceKey: string; purchasedVariantId: string }
  >();

  for (const line of paid.filter((l) => l.variantId)) {
    if (!freeSchemes.length) continue;
    const scheme = freeSchemes.find((s) => lineMatchesFreeScheme(line, s));
    if (!scheme) continue;
    const qty = schemeQualifyingQty(line);
    if (qty <= 0) continue;
    const prev = schemeTotals.get(scheme.id);
    if (prev) prev.totalQty += qty;
    else {
      schemeTotals.set(scheme.id, {
        scheme,
        totalQty: qty,
        sourceKey: line.key,
        purchasedVariantId: line.variantId,
      });
    }
  }

  for (const { scheme, totalQty, sourceKey, purchasedVariantId } of schemeTotals.values()) {
    const freeQty = Math.floor(totalQty / scheme.buyQty) * scheme.freeQty;
    if (freeQty <= 0) continue;
    const freeVariantId = resolveFreeVariantId(scheme, purchasedVariantId, catalog);
    if (!freeVariantId) continue;
    const item = catalog.find((c) => c.variantId === freeVariantId);
    if (!item) continue;
    schemeFree.push({
      ...lineFromCatalog(item, String(freeQty)),
      lineKind: 'scheme_free',
      schemeId: scheme.id,
      schemeSourceKey: sourceKey,
      rate: '0',
      billingUnit: 'PCS',
    });
  }

  return [...paid, ...schemeFree, ...manualFree];
}

function normalizeBarcode(raw: string) {
  return raw.replace(/\s/g, '').trim().toUpperCase();
}

function findCatalogByBarcode(catalog: CatalogItem[], raw: string) {
  const code = normalizeBarcode(raw);
  if (!code) return undefined;
  return catalog.find(
    (c) =>
      normalizeBarcode(c.barcode) === code ||
      normalizeBarcode(c.sku) === code ||
      normalizeBarcode(c.productCode) === code,
  );
}

export type NewSaleDesktopProps = {
  /** Factory → child GST company — same bill flow, customer auto-linked to legal entity */
  internalGroupSales?: boolean;
};

export default function NewSalePage({ internalGroupSales = false }: NewSaleDesktopProps = {}) {
  const canFinance = mfgCanFinance(getMfgPermissions());
  const router = useRouter();
  const searchParams = useSearchParams();
  const buyerLegalEntityFromUrl = searchParams.get('buyerLegalEntityId');
  const icPoNoFromUrl = searchParams.get('icPoNo');
  const icPoIdFromUrl = searchParams.get('icPoId');
  const icPoLinesApplied = useRef(false);
  const qc = useQueryClient();

  const [partnerId, setPartnerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const debouncedCustomerSearch = useDebouncedValue(customerSearch, 280);
  const [customerName, setCustomerName] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'CREDIT' | 'UPI' | 'BANK'>(
    internalGroupSales ? 'CREDIT' : 'CASH',
  );
  const [saleChannel, setSaleChannel] = useState(internalGroupSales ? 'INTERNAL' : 'WHOLESALE');
  const [advance, setAdvance] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const billDateToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [paymentTermsDays, setPaymentTermsDays] = useState('30');
  const [vehicleNo, setVehicleNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [gstTreatment, setGstTreatment] = useState<GstTreatment>('EXCLUSIVE');
  const [showMore, setShowMore] = useState(false);
  const [quickAddId, setQuickAddId] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);

  const partnersQ = useQuery({
    queryKey: ['mfg-partners', internalGroupSales ? 'internal' : 'customers', debouncedCustomerSearch],
    queryFn: async (): Promise<{ partners?: Customer[] }> => {
      if (internalGroupSales) {
        const res = await manufacturingApi.orgInternalSalesCustomers();
        return { partners: (res.partners ?? []) as Customer[] };
      }
      const res = await manufacturingApi.partners({
        group: 'customers',
        activeOnly: true,
        search: debouncedCustomerSearch.trim() || undefined,
      });
      return { partners: (res.partners ?? []) as Customer[] };
    },
  });
  const invQ = useQuery({
    queryKey: ['mfg-inv-fg'],
    queryFn: () => manufacturingApi.inventory({ kind: 'FINISHED_GOOD' }),
  });

  const childLegalEntityId = useMemo(() => {
    if (!internalGroupSales || !partnerId) return undefined;
    const list = (partnersQ.data?.partners ?? []) as Customer[];
    return list.find((c) => c.id === partnerId)?.linkedLegalEntityId ?? undefined;
  }, [internalGroupSales, partnerId, partnersQ.data]);

  const fgProductsQ = useQuery({
    queryKey: ['mfg-products-fg', internalGroupSales ? childLegalEntityId ?? 'pick-customer' : 'all'],
    queryFn: () =>
      manufacturingApi.products({
        kind: 'FINISHED_GOOD',
        ...(childLegalEntityId ? { legalEntityId: childLegalEntityId } : {}),
      }),
    enabled: !internalGroupSales || Boolean(childLegalEntityId),
  });

  const icPoQ = useQuery({
    queryKey: ['mfg-ic-po-sale-prefill', icPoIdFromUrl],
    queryFn: () => manufacturingApi.getInterCompanyPurchaseOrder(icPoIdFromUrl!),
    enabled: internalGroupSales && Boolean(icPoIdFromUrl),
  });

  const whQ = useQuery({
    queryKey: ['mfg-warehouses'],
    queryFn: manufacturingApi.warehouses,
  });
  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
  });

  const partnerSummaryQ = useQuery({
    queryKey: ['mfg-partner-sales-summary', partnerId],
    queryFn: () => manufacturingApi.partnerSalesSummary(partnerId),
    enabled: !!partnerId,
  });

  const freeSchemesQ = useQuery({
    queryKey: ['mfg-free-item-schemes'],
    queryFn: manufacturingApi.freeItemSchemes,
  });

  const creditNotesQ = useQuery({
    queryKey: ['mfg-credit-notes', partnerId],
    queryFn: () => manufacturingApi.creditNotes(partnerId),
    enabled: !!partnerId,
  });

  const [autoApplyCreditNotes, setAutoApplyCreditNotes] = useState(true);

  useEffect(() => {
    const cfg = (settingsQ.data?.settings as { invoiceConfig?: { defaultGstTreatment?: string } } | undefined)
      ?.invoiceConfig;
    if (cfg?.defaultGstTreatment === 'INCLUSIVE' || cfg?.defaultGstTreatment === 'EXCLUSIVE') {
      setGstTreatment(cfg.defaultGstTreatment);
    }
  }, [settingsQ.data]);

  const customers = (partnersQ.data?.partners ?? []) as Customer[];
  const selectedCustomer = customers.find((c) => c.id === partnerId);
  const customerSelectOptions = useMemo(() => {
    const rows = customers.map((c) => ({
      value: c.id,
      label: c.displayName,
      description: [c.code, c.mobile, c.gstin].filter(Boolean).join(' · '),
    }));
    if (internalGroupSales) return rows;
    return [{ value: '', label: 'Walk-in', description: 'No customer ledger link' }, ...rows];
  }, [customers, internalGroupSales]);

  const warehouses = (whQ.data?.warehouses ?? []) as Array<{
    id: string;
    name: string;
    code?: string;
    warehouseKind?: string;
  }>;

  const partnerSummary = partnerSummaryQ.data ?? {};
  const freeSchemes = (
    (freeSchemesQ.data as { schemes?: FreeItemScheme[] })?.schemes ?? []
  ).filter((s) => s.isActive !== false);

  const openCreditNotes = (
    (creditNotesQ.data?.creditNotes ?? []) as Array<{
      id: string;
      cnNo: string;
      balanceRemaining: number;
      schemeId?: string | null;
      rewardKind?: string | null;
    }>
  ).filter((cn) => Number(cn.balanceRemaining) > 0);

  const openSchemeRewards = openCreditNotes.filter(
    (cn) => cn.schemeId || cn.rewardKind === 'SCHEME_COMMERCIAL',
  );

  const gstByVariant = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of (fgProductsQ.data?.products ?? []) as FgProduct[]) {
      for (const v of p.variants ?? []) {
        map.set(v.id, p.gstPercent ?? 5);
      }
    }
    return map;
  }, [fgProductsQ.data]);

  const brandNameByProductId = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const p of (fgProductsQ.data?.products ?? []) as FgProduct[]) {
      map.set(p.id, p.tenantBrandName ?? null);
    }
    return map;
  }, [fgProductsQ.data]);

  const invVariantById = useMemo(() => {
    const map = new Map<string, { stockOnHand: number; fullCases: number; sellingPrice: number | null; releasedBatches: InvVariant['releasedBatches'] }>();
    for (const p of (invQ.data?.items ?? []) as InvItem[]) {
      for (const v of p.variants) {
        map.set(v.variantId, {
          stockOnHand: v.stockOnHand,
          fullCases: v.fullCases ?? 0,
          sellingPrice: v.sellingPrice,
          releasedBatches: v.releasedBatches,
        });
      }
    }
    return map;
  }, [invQ.data]);

  const catalog = useMemo(() => {
    if (internalGroupSales && childLegalEntityId) {
      const fgRows = (fgProductsQ.data?.products ?? []) as FgProduct[];
      return fgRows.flatMap((p) => {
        const brandName = p.tenantBrandName ?? null;
        const productUpc = p.unitsPerCase && p.unitsPerCase > 0 ? p.unitsPerCase : 12;
        return (p.variants ?? []).map((v) => {
          const inv = invVariantById.get(v.id);
          const sku = v.sku ?? p.code ?? '';
          const upc = v.unitsPerCase && v.unitsPerCase > 0 ? v.unitsPerCase : productUpc;
          const stockOnHand = inv?.stockOnHand ?? Number(v.stockOnHand ?? 0);
          const rate =
            Number(v.sellingPrice ?? inv?.sellingPrice ?? v.mrp ?? p.mrp ?? 0) || 0;
          const fullCases = inv?.fullCases ?? v.fullCases ?? Math.floor(stockOnHand / upc);
          const displayName = formatSaleProductLabel(
            p.name,
            v.variantName ?? '',
            brandName,
            p.code ?? sku,
          );
          const outletLots = parseReleasedBatches(inv?.releasedBatches, warehouseId || undefined);
          const stockTone = saleStockTone(stockOnHand, upc);
          return {
            variantId: v.id,
            productId: p.id,
            productCode: p.code ?? '',
            productName: cleanFgProductDisplayName(p.name, p.code ?? sku),
            variantName: v.variantName ?? '',
            sku,
            barcode: '',
            hsnCode: p.hsnCode ?? '—',
            gstPercent: p.gstPercent ?? 5,
            rate,
            stockOnHand,
            fullCases,
            unitsPerCase: upc,
            uom: 'PCS',
            outletLots,
            stockTone,
            label: `${displayName} · ${stockOnHand} pcs`,
          } satisfies CatalogItem;
        });
      });
    }

    const raw = (invQ.data?.items ?? []) as InvItem[];
    return raw.flatMap((p) =>
      p.variants.map((v) => {
        const rate = v.sellingPrice ?? p.mrp ?? 0;
        const sku = v.sku ?? p.code;
        const upc = (v.unitsPerCase && v.unitsPerCase > 0 ? v.unitsPerCase : p.unitsPerCase) || 12;
        const fullCases = v.fullCases ?? Math.floor(v.stockOnHand / upc);
        const brandName = brandNameByProductId.get(p.productId) ?? null;
        const displayName = formatSaleProductLabel(p.name, v.variantName, brandName, p.code);
        const outletLots = parseReleasedBatches(v.releasedBatches, warehouseId || undefined);
        const stockTone = saleStockTone(v.stockOnHand, upc);
        const cases = fullCases;
        return {
          variantId: v.variantId,
          productId: p.productId,
          productCode: p.code,
          productName: cleanFgProductDisplayName(p.name, p.code),
          variantName: v.variantName,
          sku,
          barcode: v.barcode ?? '',
          hsnCode: p.hsnCode ?? '—',
          gstPercent: gstByVariant.get(v.variantId) ?? 5,
          rate,
          stockOnHand: v.stockOnHand,
          fullCases,
          unitsPerCase: upc,
          uom: 'PCS',
          outletLots,
          stockTone,
          label: `${displayName} · ${cases} cs`,
        } satisfies CatalogItem;
      }),
    );
  }, [
    invQ.data,
    warehouseId,
    gstByVariant,
    brandNameByProductId,
    internalGroupSales,
    childLegalEntityId,
    fgProductsQ.data,
    invVariantById,
  ]);

  const filledLines = useMemo(
    () => lines.filter((l) => l.variantId && !isFreeLine(l)),
    [lines],
  );
  const freeLines = useMemo(
    () => lines.filter((l) => l.variantId && isFreeLine(l)),
    [lines],
  );

  const subtotal = useMemo(
    () => round2(filledLines.reduce((s, l) => s + lineTaxable(l, gstTreatment), 0)),
    [filledLines, gstTreatment],
  );
  const totalGst = useMemo(
    () => round2(filledLines.reduce((s, l) => s + lineGst(l, gstTreatment), 0)),
    [filledLines, gstTreatment],
  );
  const grandTotal = useMemo(
    () => round2(filledLines.reduce((s, l) => s + lineTotal(l, gstTreatment), 0)),
    [filledLines, gstTreatment],
  );

  const availableSchemeReward = useMemo(
    () => openSchemeRewards.reduce((s, cn) => s + Number(cn.balanceRemaining), 0),
    [openSchemeRewards],
  );

  const advanceAmount = paymentMode === 'CREDIT' && advance ? Number(advance) || 0 : 0;
  const isPureCreditSale = paymentMode === 'CREDIT' && advanceAmount <= 0;
  const invoiceBalanceBeforeReward = Math.max(0, grandTotal - advanceAmount);
  const previewRewardApplied =
    autoApplyCreditNotes && !isPureCreditSale
      ? Math.min(availableSchemeReward, invoiceBalanceBeforeReward)
      : 0;
  const amountPayable = Math.max(0, invoiceBalanceBeforeReward - previewRewardApplied);

  const setSaleLines = (updater: (prev: DraftLine[]) => DraftLine[]) => {
    setLines((prev) => recomputeSaleLines(updater(prev), freeSchemes, catalog));
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setSaleLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const mergeIntoExisting = (
    prev: DraftLine[],
    variantId: string,
    qtyAdd: number,
    dropKey?: string,
  ): DraftLine[] | null => {
    const item = catalog.find((c) => c.variantId === variantId);
    if (!item) return null;
    const existing = prev.find(
      (l) =>
        l.variantId === variantId &&
        l.key !== dropKey &&
        !isFreeLine(l),
    );
    if (!existing) return null;
    if ((item.outletLots.length ?? 0) > 0) return null;

    const newQty = lineQty(existing) + qtyAdd;
    const maxQty = maxBillQty(existing, catalog);
    if (newQty > maxQty) {
      toast.error(`Stock limit ${maxQty} ${existing.billingUnit === 'CASE' ? 'cases' : 'pcs'} for ${item.sku}`);
      return null;
    }

    const merged = prev
      .filter((l) => l.key !== dropKey)
      .map((l) =>
        l.key === existing.key
          ? { ...l, qty: String(newQty), stockOnHand: item.stockOnHand }
          : l,
      );
    return merged;
  };

  const onProductPick = (key: string, variantId: string) => {
    if (!variantId) {
      updateLine(key, {
        variantId: '',
        productCode: '',
        productName: '',
        variantName: '',
        sku: '',
        hsnCode: '',
        qty: '',
        rate: '',
      });
      return;
    }

    const item = catalog.find((c) => c.variantId === variantId);
    if (!item) return;
    if (item.stockTone === 'zero') {
      toast.error('Out of stock');
      updateLine(key, { variantId: '' });
      return;
    }

    const current = lines.find((l) => l.key === key);
    const qtyAdd = current?.qty ? Number(current.qty) || 1 : 1;
    const duplicate =
      (item.outletLots?.length ?? 0) === 0
        ? lines.find(
            (l) => l.variantId === variantId && l.key !== key && !isFreeLine(l),
          )
        : undefined;
    if (duplicate) {
      const merged = mergeIntoExisting(lines, variantId, qtyAdd, key);
      if (merged) setSaleLines(() => merged);
      else updateLine(key, { variantId: '' });
      return;
    }

    const maxQty = item.stockOnHand;
    if (qtyAdd > maxQty) {
      toast.error(`Stock limit ${maxQty} pcs for ${item.sku}`);
      updateLine(key, { variantId: '' });
      return;
    }

    setSaleLines((prev) =>
      prev.map((l) =>
          l.key === key
            ? {
                ...l,
                variantId: item.variantId,
                productId: item.productId,
                productCode: item.productCode,
                productName: item.productName,
                variantName: item.variantName,
                sku: item.sku,
                hsnCode: item.hsnCode,
                gstPercent: item.gstPercent,
                stockOnHand: item.stockOnHand,
                unitsPerCase: item.unitsPerCase,
                fullCases: item.fullCases,
                billingUnit: current?.billingUnit ?? 'PCS',
                uom: item.uom,
                rate:
                  current?.lineKind === 'manual_free'
                    ? '0'
                    : current?.rate || String(item.rate),
                qty: current?.qty || '1',
                productionBatchId: null,
                batchNo: null,
                fifoExpiry: null,
              }
            : l,
      ),
    );
  };

  const onBatchPick = (key: string, productionBatchId: string) => {
    const line = lines.find((l) => l.key === key);
    const item = line ? catalog.find((c) => c.variantId === line.variantId) : undefined;
    const lots = item?.outletLots ?? [];
    const picked = lots.find((l) => l.productionBatchId === productionBatchId);
    if (!picked) {
      updateLine(key, { productionBatchId: null, batchNo: null, fifoExpiry: null });
      return;
    }
    updateLine(key, {
      productionBatchId: picked.productionBatchId,
      batchNo: picked.batchNo,
      fifoExpiry: picked.expiryDate,
      stockOnHand: picked.quantityRemaining,
    });
  };

  const onBarcodeScan = (raw: string) => {
    const item = findCatalogByBarcode(catalog, raw);
    if (!item) {
      toast.error(`No product for barcode: ${raw.trim()}`);
      return;
    }
    onQuickAdd(item.variantId);
    toast.success(`Added ${item.sku}`);
    setBarcodeInput('');
  };

  const onQuickAdd = (variantId: string) => {
    if (!variantId) return;
    const pick = catalog.find((c) => c.variantId === variantId);
    if (pick?.stockTone === 'zero') {
      toast.error('Out of stock');
      return;
    }
    setSaleLines((prev) => {
      const merged = mergeIntoExisting(prev, variantId, 1);
      if (merged) return merged;

      const item = catalog.find((c) => c.variantId === variantId);
      if (!item) return prev;
      if (1 > item.stockOnHand) {
        toast.error(`Out of stock: ${item.sku}`);
        return prev;
      }
      return [...prev.filter((l) => l.variantId && !isFreeLine(l)), lineFromCatalog(item, '1')];
    });
    setQuickAddId('');
  };

  const addManualFreeLine = () => {
    setSaleLines((prev) => [
      ...prev,
      { ...newLine(), lineKind: 'manual_free', rate: '0' },
    ]);
  };

  const removeLine = (key: string) => {
    setSaleLines((prev) =>
      prev.filter((l) => l.key !== key && l.schemeSourceKey !== key),
    );
  };

  const isLineValid = (line: DraftLine) => {
    if (!line.variantId) return false;
    const qty = lineQty(line);
    if (qty <= 0) return false;
    if (isFreeLine(line)) return qty <= maxBillQty(line, catalog);
    if (!line.rate) return false;
    if (lineNeedsBatch(line, catalog) && !line.productionBatchId) return false;
    return qty <= maxBillQty(line, catalog);
  };

  const validLines = [...filledLines.filter(isLineValid), ...freeLines.filter(isLineValid)];
  const stockErrors = validLines.filter((l) => lineQty(l) > maxBillQty(l, catalog));
  const batchErrors = filledLines.filter(
    (l) => l.variantId && lineNeedsBatch(l, catalog) && !l.productionBatchId,
  );
  const creditWarning =
    paymentMode === 'CREDIT' &&
    selectedCustomer &&
    (selectedCustomer.creditLimit ?? 0) > 0 &&
    (selectedCustomer.availableCredit ?? 0) < grandTotal;
  const canSave =
    filledLines.filter(isLineValid).length > 0 &&
    stockErrors.length === 0 &&
    batchErrors.length === 0 &&
    !creditWarning;

  useEffect(() => {
    if (!catalog.length) return;
    setLines((prev) => recomputeSaleLines(prev, freeSchemes, catalog));
  }, [freeSchemesQ.dataUpdatedAt, catalog.length, freeSchemes.length]);

  const save = useMutation({
    mutationFn: (previewWin: Window | null) =>
      manufacturingApi.createSupplyBill({
        partnerId: partnerId || undefined,
        customerName: customerName || undefined,
        interCompanyPurchaseOrderId: icPoIdFromUrl || undefined,
        paymentMode,
        saleChannel,
        warehouseId: warehouseId || undefined,
        paymentTermsDays: paymentMode === 'CREDIT' ? Number(paymentTermsDays) : undefined,
        advanceAmount: paymentMode === 'CREDIT' && advance ? Number(advance) : undefined,
        vehicleNo: vehicleNo || undefined,
        driverName: driverName || undefined,
        gstTreatment,
        lines: validLines.map((l) => ({
          tenantProductVariantId: l.variantId,
          productName: `${l.productName} ${l.variantName}`.trim(),
          quantity: lineQty(l),
          rate: isFreeLine(l) ? 0 : Number(l.rate),
          uom: l.billingUnit === 'CASE' ? 'CASE' : l.uom,
          billingUnit: l.billingUnit,
          unitsPerCase: l.billingUnit === 'CASE' ? l.unitsPerCase : undefined,
          isFree: isFreeLine(l),
          schemeId: l.schemeId,
          ...(l.productionBatchId ? { productionBatchId: l.productionBatchId } : {}),
        })),
      }),
    onSuccess: async (data, previewWin) => {
      const bill = (data as { bill?: { id: string; billNo?: string; gstInvoiceNo?: string } })?.bill;
      const gstInvoice = (data as { gstInvoice?: { invoiceNo?: string } })?.gstInvoice;
      const icPlantDelivery = (data as { icPlantDelivery?: { ok?: boolean; message?: string } })
        ?.icPlantDelivery;
      toast.success(gstInvoice ? 'Bill posted · GST invoice ready' : 'Supply bill created');
      if (internalGroupSales && icPlantDelivery && icPlantDelivery.ok === false) {
        toast.error(
          icPlantDelivery.message
            ? `Bill saved but child depot dispatch failed — ${icPlantDelivery.message}`
            : 'Bill saved but child depot dispatch did not complete — see bill notes',
          { duration: 12000 },
        );
      }

      const cfg = (settingsQ.data?.settings as { invoiceConfig?: Record<string, string> } | undefined)
        ?.invoiceConfig;
      const supplyLayout = cfg?.supplyBillLayout ?? 'A5_LANDSCAPE';
      const gstLayout = cfg?.gstInvoiceLayout ?? 'A5_LANDSCAPE';
      const gateLayout = cfg?.gatePassLayout ?? 'A5_PORTRAIT';

      const billPaid = Number((bill as { amountPaid?: number }).amountPaid ?? 0);
      const skipRewardOnCredit = paymentMode === 'CREDIT' && billPaid <= 0;
      if (bill?.id && autoApplyCreditNotes && openCreditNotes.length > 0 && !skipRewardOnCredit) {
        try {
          let remaining = Number((bill as { balanceDue?: number }).balanceDue ?? grandTotal);
          const applications: Array<{ creditNoteId: string; amount: number }> = [];
          for (const cn of openCreditNotes) {
            if (remaining <= 0) break;
            if (skipRewardOnCredit && cn.schemeId) continue;
            const apply = Math.min(remaining, Number(cn.balanceRemaining));
            if (apply > 0) {
              applications.push({ creditNoteId: cn.id, amount: apply });
              remaining -= apply;
            }
          }
          if (applications.length) {
            await manufacturingApi.applyCreditNotes(bill.id, applications);
            toast.success(`Scheme reward applied · ${formatInr(applications.reduce((s, a) => s + a.amount, 0))}`);
          }
        } catch {
          toast.error('Bill saved but credit note could not be applied — apply from ledger');
        }
      }

      if (bill?.id) {
        const supplyOk = await fetchAndShowPrintPreview(previewWin, () =>
          manufacturingApi.printSupplyBill(bill.id, supplyLayout),
        );
        if (!supplyOk) {
          toast.error('Allow popups in browser to see print preview');
        }

        if (gstInvoice?.invoiceNo || bill.gstInvoiceNo) {
          const gstWin = openPrintPreviewWindow('GST tax invoice');
          await fetchAndShowPrintPreview(gstWin, () =>
            manufacturingApi.printGstBill(bill.id, gstLayout),
          );
        } else if ((bill as { gatePass?: { passNo?: string } | null }).gatePass) {
          const gateWin = openPrintPreviewWindow('Gate pass');
          await fetchAndShowPrintPreview(gateWin, () =>
            manufacturingApi.printGatePassForBill(bill.id, gateLayout),
          );
        }
      } else if (previewWin && !previewWin.closed) {
        previewWin.close();
      }

      qc.invalidateQueries({ queryKey: ['mfg-sales-dash'] });
      qc.invalidateQueries({ queryKey: ['mfg-supply-bills'] });
      qc.invalidateQueries({ queryKey: ['mfg-inv-fg'] });
      router.push(internalGroupSales ? '/manufacturing/sales/internal' : '/manufacturing/sales');
    },
    onError: (e, previewWin) => {
      if (previewWin && !previewWin.closed) previewWin.close();
      toast.error(e instanceof ApiError ? e.message : 'Sale failed');
    },
  });

  const onCustomerChange = (id: string) => {
    const customerChanged = id !== partnerId;
    setPartnerId(id);
    if (internalGroupSales && customerChanged && !icPoIdFromUrl) {
      setLines([newLine()]);
      setQuickAddId('');
      icPoLinesApplied.current = false;
    }
    if (!id) {
      setPaymentMode('CASH');
      return;
    }
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.displayName);
      if (c.paymentTermsDays) setPaymentTermsDays(String(c.paymentTermsDays));
      if (c.partnerKind === 'b2c_customer') {
        setSaleChannel('B2C');
        setPaymentMode('CASH');
      } else if (c.partnerKind === 'b2b_customer') {
        if (!internalGroupSales) {
          setSaleChannel('B2B');
        }
        setPaymentMode('CREDIT');
      }
    }
  };

  useEffect(() => {
    if (!internalGroupSales || partnerId || !customers.length) return;
    if (buyerLegalEntityFromUrl) {
      const match = customers.find((c) => c.linkedLegalEntityId === buyerLegalEntityFromUrl);
      if (match) {
        onCustomerChange(match.id);
        return;
      }
    }
    onCustomerChange(customers[0]!.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bootstrap internal customer once
  }, [internalGroupSales, customers.length, partnerId, buyerLegalEntityFromUrl]);

  useEffect(() => {
    if (!internalGroupSales || warehouseId || !warehouses.length) return;
    const factory =
      warehouses.find((w) => w.warehouseKind === 'FACTORY') ??
      warehouses.find((w) => (w.code ?? '').toUpperCase().includes('FACTORY')) ??
      warehouses[0];
    if (factory) setWarehouseId(factory.id);
  }, [internalGroupSales, warehouses, warehouseId]);

  useEffect(() => {
    if (!internalGroupSales || !icPoIdFromUrl || icPoLinesApplied.current) return;
    if (!partnerId || !childLegalEntityId) return;
    if (icPoQ.isLoading || fgProductsQ.isLoading) return;
    if (icPoQ.isError) return;

    const po = icPoQ.data?.purchaseOrder as { lines?: IcPoPrefillLine[] } | undefined;
    if (!po?.lines?.length) return;

    const draft: DraftLine[] = [];

    for (const pl of po.lines) {
      const remaining = icPoRemainingQty(pl);
      if (remaining <= 0) continue;

      const catItem = catalog.find((c) => c.variantId === pl.variantId);
      if (catItem) {
        const row = lineFromCatalog(catItem, String(remaining));
        row.rate = String(pl.rate > 0 ? pl.rate : catItem.rate || '');
        draft.push(row);
        continue;
      }

      draft.push({
        ...newLine(),
        key: `icpo-${pl.variantId}`,
        variantId: pl.variantId,
        productName: pl.productName.split('—')[0]?.trim() || pl.productName,
        variantName: pl.productName.includes('—') ? pl.productName.split('—').slice(1).join('—').trim() : '',
        qty: String(remaining),
        rate: pl.rate > 0 ? String(pl.rate) : '',
      });
    }

    if (!draft.length) return;

    icPoLinesApplied.current = true;
    setSaleLines(() => draft);
  }, [
    internalGroupSales,
    icPoIdFromUrl,
    partnerId,
    childLegalEntityId,
    icPoQ.data,
    icPoQ.isLoading,
    icPoQ.isError,
    fgProductsQ.isLoading,
    catalog,
  ]);

  const setBillingUnit = (key: string, unit: BillingUnit) => {
    setSaleLines((prev) =>
      prev.map((l) => {
        if (l.key !== key || !l.variantId || isFreeLine(l) || l.billingUnit === unit) return l;

        const upc = l.unitsPerCase > 0 ? l.unitsPerCase : 12;
        const rate = Number(l.rate) || 0;
        let newRate = rate;
        let newQty = lineQty(l);

        if (unit === 'CASE') {
          if (l.billingUnit === 'PCS') {
            if (rate > 0) newRate = round2(rate * upc);
            // Pcs qty → case qty (min 1 case when any pcs entered)
            if (newQty > 0) {
              newQty = Math.max(1, Math.ceil(newQty / upc));
            }
          }
        } else if (l.billingUnit === 'CASE') {
          if (rate > 0) newRate = round2(rate / upc);
          if (newQty > 0) newQty = newQty * upc;
        }

        const max = unit === 'CASE' ? l.fullCases : l.stockOnHand;
        const qtyStr =
          newQty > max ? String(max || '') : newQty > 0 ? String(newQty) : l.qty;

        return {
          ...l,
          billingUnit: unit,
          rate: newRate > 0 ? String(newRate) : l.rate,
          qty: qtyStr,
        };
      }),
    );
  };

  const gstShort = gstTreatment === 'INCLUSIVE' ? 'incl' : 'excl';

  return (
    <div className="space-y-3 max-w-5xl pb-16">
      {internalGroupSales ? (
        <>
          <MfgPlantIntercompanyQuickNav />
          <MfgIntercompanyFlowStrip variant="plant-sale" activeStep={2} />
        </>
      ) : null}
      <MfgPageHeader
        eyebrow={internalGroupSales ? 'Internal sales' : 'Sales'}
        title={internalGroupSales ? 'Factory → child company bill' : 'New supply bill'}
        subtitle={
          internalGroupSales
            ? 'GST invoice + credit line on manufacturing books. Customer auto-linked to child GST unit. Collect under Sales → receivables.'
            : undefined
        }
        breadcrumb={
          internalGroupSales
            ? [
                { label: 'Trade', href: '/manufacturing/trade' },
                { label: 'Internal sale' },
              ]
            : [
                { label: 'Sales', href: '/manufacturing/sales' },
                { label: 'New' },
              ]
        }
      />

      <MfgCard padding="sm" className="space-y-3">
        {internalGroupSales ? (
          <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
            Step 2 · Select child → product → <strong>FG batch</strong> (factory stock column) → qty ≤ batch stock.
            Saves = factory OUT. Child depot IN only after gate + their confirm (steps 4–5).
            {icPoNoFromUrl && icPoIdFromUrl ? (
              <>
                {' '}
                PO <strong>{icPoNoFromUrl}</strong>. After save, return to{' '}
                <Link href={`/manufacturing/trade/internal-orders/${icPoIdFromUrl}`} className="underline font-semibold">
                  fulfilment desk
                </Link>{' '}
                for dispatch to their depot.
              </>
            ) : icPoNoFromUrl ? (
              <> PO <strong>{icPoNoFromUrl}</strong>.</>
            ) : (
              ' Open Trade → Child orders to link a factory PO.'
            )}
            {childLegalEntityId ? (
              <>
                {' '}
                FG list is limited to{' '}
                <strong>{selectedCustomer?.displayName ?? 'this child company'}</strong> brand catalog.
              </>
            ) : null}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MfgField label={internalGroupSales ? 'Child company (customer)' : 'Customer'}>
            <WebSearchSelect
              value={partnerId}
              onChange={onCustomerChange}
              options={customerSelectOptions}
              placeholder={internalGroupSales ? 'Select child company…' : 'Walk-in or search customer…'}
              searchPlaceholder="Name, mobile, GSTIN, code…"
              emptyLabel="No customers — try another search"
              loading={partnersQ.isFetching}
              onSearch={internalGroupSales ? undefined : setCustomerSearch}
            />
          </MfgField>
          <MfgField label="Bill name">
            <MfgInput value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="text-sm" />
          </MfgField>
          <MfgField label="Payment">
            <MfgSelect value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as typeof paymentMode)} className="text-sm">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank</option>
              <option value="CREDIT">Credit (B2B)</option>
            </MfgSelect>
          </MfgField>
          <MfgField label="Bill date">
            <div className="flex min-h-[38px] items-center rounded-lg border border-stone-200 bg-stone-50 px-3 text-sm text-stone-700">
              {new Date(`${billDateToday}T12:00:00`).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
              <span className="ml-2 text-2xs text-stone-400">(today only)</span>
            </div>
          </MfgField>
          <MfgField label="Channel">
            {internalGroupSales ? (
              <div className="flex min-h-[38px] items-center rounded-lg border border-stone-200 bg-stone-50 px-3 text-sm font-medium text-stone-800">
                Internal (group company)
              </div>
            ) : (
              <MfgSelect value={saleChannel} onChange={(e) => setSaleChannel(e.target.value)} className="text-sm">
                <option value="WHOLESALE">Wholesale</option>
                <option value="RETAIL">Retail</option>
                <option value="B2B">B2B</option>
                <option value="B2C">B2C</option>
              </MfgSelect>
            )}
          </MfgField>
          <MfgField label="GST basis">
            <div className="flex flex-wrap items-center gap-2 min-h-[38px]">
              <span className="rounded-lg bg-stone-100 px-2.5 py-1.5 text-sm font-medium text-stone-800">
                {gstTreatment === 'INCLUSIVE' ? 'Incl. GST' : 'Excl. GST'}
              </span>
              <Link href="/manufacturing/settings/invoice" className="text-xs text-emerald-800 underline">
                Invoice settings
              </Link>
            </div>
          </MfgField>
        </div>

        {canFinance && paymentMode === 'CREDIT' && selectedCustomer && (selectedCustomer.creditLimit ?? 0) > 0 ? (
          <p className="text-xs text-stone-600 border-t border-stone-100 pt-2">
            Credit: <strong className={creditWarning ? 'text-red-700' : ''}>{formatInr(selectedCustomer.availableCredit ?? 0)}</strong> available
          </p>
        ) : null}
        {canFinance && creditWarning ? (
          <p className="text-xs text-red-700 flex items-center gap-1"><AlertTriangle size={13} /> Credit limit exceeded</p>
        ) : null}
      </MfgCard>

      {partnerId ? (
        <MfgCard
          padding="sm"
          className="border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white space-y-3"
        >
          <div className="flex items-center gap-2">
            <Wallet size={18} className="text-emerald-800 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-emerald-950">
                {selectedCustomer?.displayName ?? 'Partner'} — due balance & account
              </p>
              <p className="text-2xs text-emerald-800/80">Outstanding before this bill</p>
            </div>
          </div>
          {partnerSummaryQ.isLoading ? (
            <p className="text-sm text-stone-500 py-2">Loading partner account…</p>
          ) : partnerSummaryQ.isError ? (
            <p className="text-xs text-amber-800 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
              Account summary unavailable — run finance DB migration on server or check API logs.
            </p>
          ) : (
            <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
              {[
                {
                  label: 'Due balance',
                  value: formatInr(Number(partnerSummary.outstanding ?? 0)),
                  dueDebt: Number(partnerSummary.outstanding ?? 0) > 0,
                },
                {
                  label: 'Overdue',
                  value: formatInr(Number(partnerSummary.overdueAmount ?? 0)),
                  warn: Number(partnerSummary.overdueAmount ?? 0) > 0,
                },
                {
                  label: 'Available credit',
                  value: formatInr(Number(partnerSummary.availableCredit ?? 0)),
                },
                { label: 'Open bills', value: String(partnerSummary.openBillsCount ?? 0) },
                {
                  label: 'Scheme reward',
                  value: formatInr(
                    Number(partnerSummary.availableSchemeReward ?? partnerSummary.openCreditNoteBalance ?? 0),
                  ),
                },
                {
                  label: 'Interest (est.)',
                  value: formatInr(Number(partnerSummary.interestDueEstimate ?? 0)),
                  warn: Number(partnerSummary.interestDueEstimate ?? 0) > 0,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className={cn(
                    'rounded-lg border px-2.5 py-2',
                    item.dueDebt
                      ? 'border-red-300 bg-red-50'
                      : item.warn
                        ? 'border-amber-200 bg-amber-50/80'
                        : 'border-emerald-100 bg-white/70',
                  )}
                >
                  <p className={cn('text-2xs', item.dueDebt ? 'text-red-700/80' : 'text-stone-500')}>
                    {item.label}
                  </p>
                  <p
                    className={cn(
                      'text-sm font-bold tabular-nums mt-0.5',
                      item.dueDebt || item.warn ? 'text-red-700' : 'text-stone-900',
                    )}
                  >
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          )}
          {openSchemeRewards.length > 0 ? (
            <label className="flex items-center gap-2 text-xs text-stone-700 pt-1 border-t border-emerald-100">
              <input
                type="checkbox"
                checked={autoApplyCreditNotes}
                onChange={(e) => setAutoApplyCreditNotes(e.target.checked)}
                className="rounded border-stone-300 text-emerald-700"
              />
              Auto-apply scheme reward as payment adjustment (
              {openSchemeRewards.map((cn) => cn.cnNo).join(', ')}) — GST unchanged
            </label>
          ) : null}
        </MfgCard>
      ) : null}

      {freeSchemes.length > 0 ? (
        <MfgCard padding="sm" className="border-violet-100 bg-violet-50/40 text-xs text-violet-950">
          <p className="font-semibold">Active free-qty schemes</p>
          <ul className="mt-1 space-y-0.5 list-disc list-inside">
            {freeSchemes.map((s) => (
              <li key={s.id}>
                Buy {s.buyQty} pcs get {s.freeQty} free
                {s.buyVariantId ? ' (one SKU)' : ' (all variants)'}
                {' — '}repeats per slab (e.g. buy 12×3 = 6 free) · Case or Pcs
              </li>
            ))}
          </ul>
          <p className="text-2xs text-violet-800 mt-1">
            Free lines added automatically — Finance → Free qty schemes.
          </p>
        </MfgCard>
      ) : null}

      <MfgCard padding="sm" className="space-y-3">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="text-xs text-stone-500 hover:text-stone-800 flex items-center gap-1"
        >
          <ChevronDown size={13} className={cn(showMore && 'rotate-180')} />
          {showMore ? 'Less options' : 'Warehouse · terms · vehicle'}
        </button>
        {showMore ? (
          <div className="grid gap-2 sm:grid-cols-4 border-t border-stone-100 pt-2">
            <MfgField label="Warehouse">
              <MfgSelect value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="text-sm">
                <option value="">Default</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </MfgSelect>
            </MfgField>
            {paymentMode === 'CREDIT' ? (
              <>
                <MfgField label="Terms (d)">
                  <MfgInput type="number" value={paymentTermsDays} onChange={(e) => setPaymentTermsDays(e.target.value)} className="text-sm" />
                </MfgField>
                <MfgField label="Advance">
                  <MfgInput type="number" value={advance} onChange={(e) => setAdvance(e.target.value)} className="text-sm" />
                </MfgField>
              </>
            ) : null}
            <MfgField label="Vehicle">
              <MfgInput value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} className="text-sm" />
            </MfgField>
            <MfgField label="Driver">
              <MfgInput value={driverName} onChange={(e) => setDriverName(e.target.value)} className="text-sm" />
            </MfgField>
          </div>
        ) : null}
      </MfgCard>

      {internalGroupSales && childLegalEntityId && !fgProductsQ.isLoading && catalog.length === 0 ? (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/50 text-sm text-amber-950">
          No factory FG stock for this child company&apos;s brand catalog. Assign finished goods to their brand in{' '}
          <Link href="/manufacturing/products" className="underline font-medium">Products</Link>
          {' '}or pack stock under that brand first.
        </MfgCard>
      ) : null}

      <MfgCard padding="sm">
        <div className="flex flex-wrap items-center gap-2 mb-3 pb-2 border-b border-stone-200">
          <span className="text-xs font-semibold text-stone-700 uppercase tracking-wide">Items</span>
          <div className="flex flex-1 min-w-[220px] max-w-lg items-center gap-2">
            <MfgInput
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onBarcodeScan(barcodeInput);
                }
              }}
              placeholder="Scan barcode / SKU…"
              className="text-sm font-mono flex-1"
              autoComplete="off"
            />
            <HoneyBarcodeScanner onScan={onBarcodeScan} />
          </div>
          <div className="min-w-[200px] max-w-md">
            <MfgSelect
              value={quickAddId}
              onChange={(e) => onQuickAdd(e.target.value)}
              className="text-sm"
            >
              <option value="">+ Search product to add…</option>
              {catalog.map((c) => (
                <option key={c.variantId} value={c.variantId} {...saleCatalogOptionAttrs(c.stockTone)}>
                  {c.label}
                </option>
              ))}
            </MfgSelect>
          </div>
          <MfgBtn size="sm" variant="secondary" onClick={() => setSaleLines((p) => [...p, newLine()])}>
            <Plus size={14} /> Row
          </MfgBtn>
          <MfgBtn size="sm" variant="secondary" onClick={addManualFreeLine}>
            <Plus size={14} /> Free item
          </MfgBtn>
        </div>

        <MfgResponsiveTable>
          <table
            className={cn(
              'w-full text-sm border-collapse',
              internalGroupSales ? 'min-w-[1280px]' : 'min-w-[760px]',
            )}
          >
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs font-semibold uppercase tracking-wide text-stone-500 bg-stone-50">
                <th className="py-2.5 px-3 w-10">#</th>
                <th className={cn('py-2.5 px-3', internalGroupSales ? 'min-w-[240px]' : 'min-w-[200px]')}>
                  Item
                </th>
                <th className={cn('py-2.5 px-3', internalGroupSales ? 'min-w-[220px]' : 'min-w-[160px]')}>
                  FG batch
                </th>
                <th className="py-2.5 px-3 min-w-[88px]">Expiry</th>
                <th className="py-2.5 px-3 min-w-[72px] text-right">Stock</th>
                <th className={cn('py-2.5 px-3', internalGroupSales ? 'min-w-[112px]' : 'min-w-[88px]')}>
                  Qty
                </th>
                <th className="py-2.5 px-3 min-w-[72px] text-center">Type</th>
                <th className={cn('py-2.5 px-3', internalGroupSales ? 'min-w-[130px]' : 'min-w-[108px]')}>
                  Unit
                </th>
                <th className={cn('py-2.5 px-3', internalGroupSales ? 'min-w-[128px]' : 'min-w-[108px]')}>
                  Rate ({gstShort})
                </th>
                <th className="py-2.5 px-3 min-w-[96px] text-right">Amount</th>
                <th className="py-2.5 px-3 w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => {
                const freeRow = isFreeLine(line);
                const total = line.variantId ? lineTotal(line, gstTreatment) : 0;
                const billQty = line.variantId ? lineQty(line) : 0;
                const item = catalog.find((c) => c.variantId === line.variantId);
                const lots = item?.outletLots ?? [];
                const overStock = line.variantId && billQty > maxBillQty(line, catalog);
                const missingBatch = line.variantId && lineNeedsBatch(line, catalog) && !line.productionBatchId;
                const stkLabel = line.variantId
                  ? line.billingUnit === 'CASE'
                    ? `${line.fullCases} cs`
                    : `${line.stockOnHand} pcs`
                  : '—';
                return (
                  <tr
                    key={line.key}
                    className={cn(
                      'border-b border-stone-100 transition-colors hover:bg-stone-50/50',
                      overStock && 'bg-red-50/80',
                      freeRow && 'bg-violet-50/60',
                    )}
                  >
                    <td className="py-2.5 px-3 text-stone-400 text-xs align-top">{idx + 1}</td>
                    <td className="py-2.5 px-3 align-top">
                      <MfgSelect
                        value={line.variantId}
                        onChange={(e) => onProductPick(line.key, e.target.value)}
                        className={cn('text-sm w-full', internalGroupSales && 'min-h-11')}
                        disabled={line.lineKind === 'scheme_free'}
                      >
                        <option value="">— select product —</option>
                        {catalog.map((c) => (
                          <option
                            key={c.variantId}
                            value={c.variantId}
                            {...saleCatalogOptionAttrs(c.stockTone)}
                          >
                            {c.label}
                          </option>
                        ))}
                      </MfgSelect>
                      {line.hsnCode ? (
                        <p className="mt-1 text-2xs text-stone-500 leading-snug">HSN {line.hsnCode}</p>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      {lots.length > 0 ? (
                        <MfgSelect
                          value={line.productionBatchId ?? ''}
                          onChange={(e) => onBatchPick(line.key, e.target.value)}
                          className={cn(
                            'text-sm w-full min-w-[12rem]',
                            internalGroupSales && 'min-h-11 min-w-[14rem]',
                            missingBatch && 'border-amber-500',
                          )}
                        >
                          <option value="">Select batch…</option>
                          {lots.map((lot) => (
                            <option key={lot.productionBatchId} value={lot.productionBatchId}>
                              {formatOutletLotLabel(lot)}
                            </option>
                          ))}
                        </MfgSelect>
                      ) : line.batchNo ? (
                        <span className="text-xs font-mono text-stone-700 pt-2 block">
                          {formatFgBatchNoDisplay(line.batchNo)}
                        </span>
                      ) : (
                        <span className="text-xs text-stone-400 pt-2 block">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-stone-600 align-top pt-3 tabular-nums">
                      {line.fifoExpiry
                        ? new Date(line.fifoExpiry).toLocaleDateString('en-IN')
                        : '—'}
                    </td>
                    <td
                      className={cn(
                        'py-2.5 px-3 text-right tabular-nums text-xs align-top pt-3.5',
                        item ? saleStockToneTextClass(item.stockTone) : 'text-stone-600',
                      )}
                    >
                      {stkLabel}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <MfgInput
                        type="number"
                        min={0}
                        inputMode="decimal"
                        value={line.qty}
                        onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                        className={cn(
                          'text-sm h-11 w-full min-w-[5.5rem] text-center font-semibold tabular-nums',
                          overStock && 'border-red-400 ring-red-100',
                        )}
                        disabled={!line.variantId || line.lineKind === 'scheme_free'}
                        placeholder="0"
                      />
                    </td>
                    <td className="py-2.5 px-3 align-top text-center pt-3.5">
                      {line.lineKind === 'scheme_free' ? (
                        <span className="inline-flex rounded-md bg-violet-200 text-violet-950 text-2xs font-bold px-2 py-1">
                          SCHEME
                        </span>
                      ) : line.lineKind === 'manual_free' ? (
                        <span className="inline-flex rounded-md bg-amber-100 text-amber-950 text-2xs font-bold px-2 py-1">
                          FREE
                        </span>
                      ) : (
                        <span className="text-stone-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      {line.variantId && !freeRow ? (
                        <div className="space-y-1">
                          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-stone-200 bg-stone-50 p-1">
                            {(['PCS', 'CASE'] as const).map((u) => (
                              <button
                                key={u}
                                type="button"
                                onClick={() => setBillingUnit(line.key, u)}
                                className={cn(
                                  'rounded-md py-2.5 px-1 text-xs font-semibold transition-colors touch-manipulation min-h-[2.5rem]',
                                  line.billingUnit === u
                                    ? 'bg-emerald-700 text-white shadow-sm'
                                    : 'text-stone-600 hover:bg-white',
                                )}
                              >
                                {u === 'PCS' ? 'Pcs' : 'Case'}
                              </button>
                            ))}
                          </div>
                          {line.billingUnit === 'CASE' ? (
                            <p className="text-2xs text-center text-stone-500 tabular-nums leading-snug">
                              {line.unitsPerCase} pcs/cs
                              {lineQty(line) > 0 ? (
                                <>
                                  <br />
                                  <span className="font-medium text-stone-700">
                                    {lineQty(line)} cs = {stockQty(line)} pcs
                                  </span>
                                </>
                              ) : null}
                            </p>
                          ) : lineQty(line) > 0 ? (
                            <p className="text-2xs text-center text-stone-500">{lineQty(line)} pcs</p>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-stone-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <MfgInput
                        type="number"
                        min={0}
                        inputMode="decimal"
                        value={line.rate}
                        onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                        className="text-sm h-11 w-full min-w-[6rem] tabular-nums"
                        disabled={!line.variantId || freeRow}
                        placeholder="0"
                      />
                      {line.variantId && !freeRow ? (
                        <p className="mt-1 text-2xs text-stone-500 text-center">
                          per {line.billingUnit === 'CASE' ? 'case' : 'pc'}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 text-right align-top pt-3">
                      {line.variantId ? (
                        <div>
                          <p className="font-bold tabular-nums">
                            {freeRow ? '₹0' : formatInr(total)}
                          </p>
                          {line.billingUnit === 'CASE' && lineQty(line) > 0 ? (
                            <p className="text-2xs text-stone-500 mt-0.5">
                              {lineQty(line)} cs × {formatInr(Number(line.rate) || 0)}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top pt-3">
                      {line.variantId ? (
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                          aria-label="Remove line"
                        >
                          <Trash2 size={15} />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-stone-200 bg-stone-50 text-sm">
                <td colSpan={6} className="py-3 px-3 text-right text-stone-500 text-xs">
                  {canFinance ? (
                    <>Taxable value {formatInr(subtotal)} · GST {formatInr(totalGst)}</>
                  ) : (
                    'Total'
                  )}
                </td>
                <td className="py-3 px-3 text-right text-base font-bold tabular-nums text-emerald-900">
                  {formatInr(grandTotal)}
                </td>
                <td />
              </tr>
              {canFinance && availableSchemeReward > 0 ? (
                <>
                  <tr className="bg-violet-50/60 text-sm border-t border-violet-100">
                    <td colSpan={7} className="py-2 px-3 text-xs font-semibold text-violet-900">
                      Payment adjustment / scheme benefit
                    </td>
                    <td />
                  </tr>
                  <tr className="bg-violet-50/40 text-sm">
                    <td colSpan={6} className="py-1.5 px-3 text-right text-stone-600 text-xs">
                      Invoice total
                    </td>
                    <td className="py-1.5 px-3 text-right tabular-nums font-medium">
                      {formatInr(grandTotal)}
                    </td>
                    <td />
                  </tr>
                  {advanceAmount > 0 ? (
                    <tr className="bg-violet-50/40 text-sm">
                      <td colSpan={6} className="py-1.5 px-3 text-right text-stone-600 text-xs">
                        Advance on bill
                      </td>
                      <td className="py-1.5 px-3 text-right tabular-nums text-stone-700">
                        −{formatInr(advanceAmount)}
                      </td>
                      <td />
                    </tr>
                  ) : null}
                  <tr className="bg-violet-50/40 text-sm">
                    <td colSpan={6} className="py-1.5 px-3 text-right text-stone-600 text-xs">
                      Available scheme reward
                    </td>
                    <td className="py-1.5 px-3 text-right tabular-nums text-violet-800">
                      {formatInr(availableSchemeReward)}
                    </td>
                    <td />
                  </tr>
                  {autoApplyCreditNotes && previewRewardApplied > 0 ? (
                    <tr className="bg-violet-50/40 text-sm">
                      <td colSpan={6} className="py-1.5 px-3 text-right text-stone-600 text-xs">
                        Reward applied (after GST)
                      </td>
                      <td className="py-1.5 px-3 text-right tabular-nums text-violet-900 font-semibold">
                        −{formatInr(previewRewardApplied)}
                      </td>
                      <td />
                    </tr>
                  ) : null}
                  <tr className="bg-violet-50/70 text-sm border-t border-violet-100">
                    <td colSpan={6} className="py-2 px-3 text-right text-xs font-semibold text-violet-950">
                      Amount payable
                    </td>
                    <td className="py-2 px-3 text-right text-base font-bold tabular-nums text-violet-950">
                      {formatInr(amountPayable)}
                    </td>
                    <td />
                  </tr>
                </>
              ) : null}
            </tfoot>
          </table>
        </MfgResponsiveTable>

        {stockErrors.length > 0 ? (
          <p className="text-xs text-red-600 mt-2">Quantity exceeds available stock.</p>
        ) : null}
        {batchErrors.length > 0 ? (
          <p className="text-xs text-amber-800 mt-2">
            Select an <strong>FG batch</strong> for each line (required when stock is batch-tracked).
          </p>
        ) : null}
      </MfgCard>

      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-stone-200 bg-white/95 backdrop-blur-sm px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] md:pl-64">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-2">
          <MfgBtn
            className="touch-manipulation min-h-11"
            onClick={() => {
              const previewWin = openPrintPreviewWindow('Supply bill');
              save.mutate(previewWin);
            }}
            disabled={save.isPending || !canSave}
          >
            Post bill & gate pass
          </MfgBtn>
          <MfgBtn variant="secondary" className="touch-manipulation min-h-11" onClick={() => router.back()}>
            Cancel
          </MfgBtn>
          <div className="ml-auto text-right">
            {availableSchemeReward > 0 && autoApplyCreditNotes ? (
              <>
                <p className="text-2xs text-stone-500 uppercase tracking-wide">Amount payable</p>
                <p className="text-lg font-bold tabular-nums text-violet-900">{formatInr(amountPayable)}</p>
                <p className="text-2xs text-stone-400 tabular-nums">
                  Invoice {formatInr(grandTotal)} · GST {formatInr(totalGst)}
                </p>
              </>
            ) : (
              <>
                <p className="text-2xs text-stone-500 uppercase tracking-wide">Invoice total</p>
                <p className="text-lg font-bold tabular-nums text-emerald-900">{formatInr(grandTotal)}</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
