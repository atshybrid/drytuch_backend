'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { HoneyBarcodeScanner } from '@/components/manufacturing/honey-barcode-scanner';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { getApiUrl } from '@/lib/api/config';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import {
  formatOutletLotLabel,
  parseOutletLots,
  type OutletLotOption,
} from '@/features/manufacturing/outlet-lot-options';
import {
  icPoRemainingPlantDispatchQty,
  type IcPoPrefillLine,
} from '@/features/manufacturing/ic-po-plant-workflow';

function resolveImageUrl(url?: string | null) {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  const base = getApiUrl().replace(/\/$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

function ProductThumb({ url, label }: { url?: string | null; label: string }) {
  const src = resolveImageUrl(url);
  if (!src) {
    return (
      <div className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 bg-stone-100 flex items-center justify-center text-2xs text-stone-400">
        FG
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={label}
      className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 object-cover bg-white"
    />
  );
}

type WarehouseOption = {
  id: string;
  name: string;
  code: string;
  warehouseKind?: string;
  effectiveGstin?: string | null;
  effectiveStateCode?: string | null;
};

type RetailBranchOption = {
  id: string;
  name: string;
  code: string;
  warehouseId?: string | null;
};

type CatalogItem = {
  variantId: string;
  productCode: string;
  productName: string;
  variantName: string;
  sku: string;
  barcode: string;
  hsnCode: string;
  gstPercent: number;
  stockOnHand: number;
  unitCost: number;
  uom: string;
  fifoLotNo: string | null;
  fifoExpiry: string | null;
  productionBatchId: string | null;
  imageUrl: string | null;
  label: string;
  outletLots: OutletLotOption[];
};

type DraftLine = {
  key: string;
  variantId: string;
  productCode: string;
  productName: string;
  variantName: string;
  sku: string;
  hsnCode: string;
  gstPercent: number;
  stockOnHand: number;
  unitCost: number;
  uom: string;
  qty: string;
  lotNo: string;
  expiryDate: string;
  productionBatchId: string | null;
};

type TaxPreview = {
  documentType?: string;
  isInterState?: boolean;
  sourceGstin?: string | null;
  destGstin?: string | null;
  placeOfSupply?: string | null;
  taxableTotal?: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  grandTotal?: number;
  ewayBillRequired?: boolean;
  complianceNotes?: string[];
};

const DOC_LABEL: Record<string, string> = {
  DELIVERY_CHALLAN: 'Delivery Challan',
  STOCK_TRANSFER_INVOICE: 'Stock Transfer Tax Invoice',
};

function newLine(): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: '',
    productCode: '',
    productName: '',
    variantName: '',
    sku: '',
    hsnCode: '',
    gstPercent: 0,
    stockOnHand: 0,
    unitCost: 0,
    uom: 'PCS',
    qty: '',
    lotNo: '',
    expiryDate: '',
    productionBatchId: null,
  };
}

function normalizeBarcode(raw: string) {
  return raw.replace(/\s/g, '').trim().toUpperCase();
}

function lineQty(line: DraftLine) {
  return Number(line.qty) || 0;
}

function lineTaxable(line: DraftLine) {
  return Math.round(lineQty(line) * line.unitCost * 100) / 100;
}

function lineTax(line: DraftLine) {
  if (!line.gstPercent) return 0;
  return Math.round(lineTaxable(line) * line.gstPercent) / 100;
}

function lineTotal(line: DraftLine) {
  return Math.round((lineTaxable(line) + lineTax(line)) * 100) / 100;
}

export function StockTransferForm({ transferId }: { transferId?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const icPoIdParam = searchParams.get('icPoId');
  const icPoNoParam = searchParams.get('icPoNo');
  const toWarehouseParam = searchParams.get('toWarehouseId');
  const directGodownParam = searchParams.get('directGodown') === '1';
  const qc = useQueryClient();
  const isEdit = Boolean(transferId);
  const icPoLinesApplied = useRef(false);

  const whQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const hubsQ = useQuery({ queryKey: ['mfg-transit-hubs'], queryFn: manufacturingApi.transitHubs });
  const existingQ = useQuery({
    queryKey: ['mfg-stock-transfer', transferId],
    queryFn: () => manufacturingApi.getStockTransfer(transferId!),
    enabled: isEdit,
  });

  const warehouses = (whQ.data?.warehouses ?? []) as WarehouseOption[];
  const retailBranches = (branchesQ.data?.branches ?? []) as RetailBranchOption[];

  const [fromWarehouseId, setFromWarehouseId] = useState('');
  const [toRetailBranchId, setToRetailBranchId] = useState('');

  const fleetBranchFilter = toRetailBranchId || '';
  const fleetQ = useQuery({
    queryKey: ['mfg-fleet-vehicles-transfer', fleetBranchFilter],
    queryFn: () => manufacturingApi.fleetListVehicles(fleetBranchFilter || undefined),
  });
  const fleetVehicles =
    (fleetQ.data as { vehicles?: Array<{ id: string; registrationNo: string; nickname?: string | null }> })
      ?.vehicles ?? [];
  const sourceWarehouses = useMemo(
    () =>
      warehouses.filter((w) => {
        const kind = (w.warehouseKind ?? '').toUpperCase();
        return kind === 'FACTORY' || kind === 'DEPOT' || !kind;
      }),
    [warehouses],
  );
  const transitHubs = (hubsQ.data?.transitHubs ?? []) as Array<{ id: string; name: string; code: string }>;
  const [toWarehouseId, setToWarehouseId] = useState('');
  const [useDirectGodown, setUseDirectGodown] = useState(false);
  const [transitWarehouseId, setTransitWarehouseId] = useState('');
  const [useTransitHub, setUseTransitHub] = useState(true);
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [vehicleNo, setVehicleNo] = useState('');
  const [fleetVehicleId, setFleetVehicleId] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [lrNo, setLrNo] = useState('');
  const [ewayBillNo, setEwayBillNo] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);
  const [quickAddId, setQuickAddId] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [preview, setPreview] = useState<TaxPreview | null>(null);

  const stockQ = useQuery({
    queryKey: ['mfg-wh-stock-form', fromWarehouseId, 'FINISHED_GOOD'],
    queryFn: () => manufacturingApi.warehouseStock(fromWarehouseId, 'FINISHED_GOOD'),
    enabled: Boolean(fromWarehouseId),
  });

  const icPoQ = useQuery({
    queryKey: ['mfg-ic-po-prefill', icPoIdParam],
    queryFn: () => manufacturingApi.getInterCompanyPurchaseOrder(icPoIdParam!),
    enabled: Boolean(icPoIdParam) && !isEdit,
  });

  const fgProductsQ = useQuery({
    queryKey: ['mfg-products-fg-ic-prefill'],
    queryFn: () => manufacturingApi.products({ kind: 'FINISHED_GOOD' }),
    enabled: Boolean(icPoIdParam) && !isEdit,
  });

  const catalog = useMemo(() => {
    const items = (stockQ.data?.items ?? []) as Array<Record<string, unknown>>;
    return items.map((item) => {
      const fifo = item.fifoLot as { lotNo?: string; expiryDate?: string; productionBatchId?: string } | null;
      const sku = String(item.sku ?? item.productCode ?? '');
      const stock = Number(item.quantity ?? 0);
      const name = String(item.productName ?? '');
      const variant = String(item.variantName ?? '');
      return {
        variantId: String(item.variantId),
        productCode: String(item.productCode ?? ''),
        productName: name,
        variantName: variant,
        sku,
        barcode: sku,
        hsnCode: String(item.hsnCode ?? '—'),
        gstPercent: Number(item.gstPercent ?? 0),
        stockOnHand: stock,
        unitCost: Number(item.unitCost ?? 0),
        uom: String(item.uom ?? 'PCS'),
        fifoLotNo: fifo?.lotNo ?? null,
        fifoExpiry: fifo?.expiryDate ?? null,
        productionBatchId: fifo?.productionBatchId ?? null,
        imageUrl: (item.imageUrl as string | null) ?? (item.variantImageUrl as string | null) ?? (item.productImageUrl as string | null) ?? null,
        outletLots: parseOutletLots(item),
        label: `${name} — ${variant} (${sku}) · stk ${stock.toLocaleString('en-IN')}`,
      } satisfies CatalogItem;
    });
  }, [stockQ.data]);

  useEffect(() => {
    const t = existingQ.data?.transfer as Record<string, unknown> | undefined;
    if (!t) return;
    setFromWarehouseId(String(t.fromWarehouseId ?? ''));
    setToWarehouseId(String(t.toWarehouseId ?? ''));
    setTransitWarehouseId(String(t.transitWarehouseId ?? ''));
    setUseTransitHub(Boolean(t.transitWarehouseId) || transitHubs.length > 0);
    setTransferDate(String(t.transferDate).slice(0, 10));
    setVehicleNo(String(t.vehicleNo ?? ''));
    setFleetVehicleId(String(t.fleetVehicleId ?? ''));
    setTransporterName(String(t.transporterName ?? ''));
    setLrNo(String(t.lrNo ?? ''));
    setEwayBillNo(String(t.ewayBillNo ?? ''));
    setNotes(String(t.notes ?? ''));
    const rawLines = (t.lines as Array<Record<string, unknown>>) ?? [];
    setLines(
      rawLines.length
        ? rawLines.map((l) => ({
            key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            variantId: String(l.tenantProductVariantId),
            productCode: String(l.productCode ?? ''),
            productName: String(l.productName ?? ''),
            variantName: String(l.variantName ?? ''),
            sku: String(l.sku ?? ''),
            hsnCode: String(l.hsnCode ?? ''),
            gstPercent: Number(l.gstPercent ?? 0),
            stockOnHand: Number(l.quantity),
            unitCost: Number(l.unitCost),
            uom: String(l.uom ?? 'PCS'),
            qty: String(l.quantity),
            lotNo: String(l.lotNo ?? ''),
            expiryDate: l.expiryDate ? String(l.expiryDate).slice(0, 10) : '',
            productionBatchId: l.productionBatchId ? String(l.productionBatchId) : null,
          }))
        : [newLine()],
    );
  }, [existingQ.data, transitHubs.length]);

  useEffect(() => {
    if (isEdit) return;
    if (directGodownParam) setUseDirectGodown(true);
    if (toWarehouseParam) setToWarehouseId(toWarehouseParam);
    if (icPoNoParam) {
      setNotes((n) => (n.trim() ? n : `Against ${icPoNoParam}`));
    }
  }, [isEdit, directGodownParam, toWarehouseParam, icPoNoParam]);

  useEffect(() => {
    if (isEdit || !icPoIdParam || fromWarehouseId || !sourceWarehouses.length) return;
    const factory =
      sourceWarehouses.find((w) => (w.warehouseKind ?? '').toUpperCase() === 'FACTORY') ??
      sourceWarehouses[0];
    if (factory) setFromWarehouseId(factory.id);
  }, [isEdit, icPoIdParam, fromWarehouseId, sourceWarehouses]);

  useEffect(() => {
    if (!isEdit && fromWarehouseId && !icPoIdParam) {
      setPreview(null);
      setLines([newLine()]);
    }
  }, [fromWarehouseId, toRetailBranchId, toWarehouseId, useDirectGodown, isEdit, icPoIdParam]);

  useEffect(() => {
    if (isEdit || !icPoIdParam || icPoLinesApplied.current || !fromWarehouseId) return;
    if (!icPoQ.data?.purchaseOrder) return;

    const po = icPoQ.data.purchaseOrder as { lines?: IcPoPrefillLine[] };
    if (!po.lines?.length) return;

    type FgVariant = {
      id: string;
      variantName?: string;
      sku?: string | null;
      sellingPrice?: number | null;
    };
    type FgProduct = {
      id: string;
      code?: string;
      name: string;
      hsnCode?: string | null;
      gstPercent?: number | null;
      variants?: FgVariant[];
    };
    const fgProducts = (fgProductsQ.data?.products ?? []) as FgProduct[];

    const draft: DraftLine[] = [];
    for (const pl of po.lines) {
      const remaining = icPoRemainingPlantDispatchQty(pl);
      if (remaining <= 0) continue;

      const cat = catalog.find((c) => c.variantId === pl.variantId);
      if (cat) {
        draft.push({
          key: `${Date.now()}-${pl.variantId}`,
          variantId: cat.variantId,
          productCode: cat.productCode,
          productName: cat.productName,
          variantName: cat.variantName,
          sku: cat.sku,
          hsnCode: cat.hsnCode,
          gstPercent: cat.gstPercent,
          stockOnHand: cat.stockOnHand,
          unitCost: pl.rate > 0 ? pl.rate : cat.unitCost,
          uom: cat.uom,
          qty: String(remaining),
          lotNo: cat.fifoLotNo ?? '',
          expiryDate: cat.fifoExpiry ?? '',
          productionBatchId: cat.productionBatchId,
        });
        continue;
      }

      for (const p of fgProducts) {
        const v = (p.variants ?? []).find((x) => x.id === pl.variantId);
        if (!v) continue;
        draft.push({
          key: `${Date.now()}-${pl.variantId}`,
          variantId: v.id,
          productCode: p.code ?? '',
          productName: p.name,
          variantName: v.variantName ?? '',
          sku: v.sku ?? p.code ?? '',
          hsnCode: p.hsnCode ?? '—',
          gstPercent: Number(p.gstPercent ?? 0),
          stockOnHand: 0,
          unitCost: pl.rate > 0 ? pl.rate : Number(v.sellingPrice ?? 0),
          uom: 'PCS',
          qty: String(remaining),
          lotNo: '',
          expiryDate: '',
          productionBatchId: null,
        });
        break;
      }
    }

    if (draft.length) {
      setLines(draft);
      icPoLinesApplied.current = true;
    }
  }, [isEdit, icPoIdParam, fromWarehouseId, catalog, icPoQ.data, fgProductsQ.data]);

  const selectedBranch = retailBranches.find((b) => b.id === toRetailBranchId);
  const resolvedToWarehouseId =
    useDirectGodown ? toWarehouseId : (selectedBranch?.warehouseId ?? '');
  const sameWarehouse =
    fromWarehouseId && resolvedToWarehouseId && fromWarehouseId === resolvedToWarehouseId;
  const fromWh = warehouses.find((w) => w.id === fromWarehouseId);
  const toWh = warehouses.find((w) => w.id === resolvedToWarehouseId);
  const hasDestination = useDirectGodown ? Boolean(toWarehouseId) : Boolean(toRetailBranchId);

  const filledLines = useMemo(() => lines.filter((l) => l.variantId), [lines]);

  const icPoDispatchMode = Boolean(icPoIdParam && !isEdit);

  const validLines = useMemo(
    () =>
      filledLines
        .filter((l) => {
          const q = lineQty(l);
          if (q <= 0) return false;
          if (icPoDispatchMode) return true;
          return q <= l.stockOnHand;
        })
        .map((l) => ({
          variantId: l.variantId,
          quantity: lineQty(l),
          unitCost: l.unitCost,
          lotNo: l.lotNo.trim() || undefined,
          expiryDate: l.expiryDate.trim() || undefined,
          productionBatchId: l.productionBatchId || undefined,
        })),
    [filledLines, icPoDispatchMode],
  );

  const localSubtotal = useMemo(
    () => filledLines.reduce((s, l) => s + lineTaxable(l), 0),
    [filledLines],
  );
  const localTax = useMemo(() => filledLines.reduce((s, l) => s + lineTax(l), 0), [filledLines]);
  const localGrand = useMemo(() => filledLines.reduce((s, l) => s + lineTotal(l), 0), [filledLines]);

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const applyLineBatch = (key: string, lot: OutletLotOption) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const qty = lineQty(l);
        return {
          ...l,
          lotNo: lot.batchNo,
          expiryDate: lot.expiryDate ?? '',
          productionBatchId: lot.productionBatchId,
          stockOnHand: lot.quantityRemaining,
          qty: qty > lot.quantityRemaining ? String(lot.quantityRemaining) : l.qty,
        };
      }),
    );
  };

  const removeLine = (key: string) => {
    setLines((prev) => {
      const next = prev.filter((l) => l.key !== key);
      return next.length ? next : [newLine()];
    });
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
        lotNo: '',
        expiryDate: '',
        productionBatchId: null,
      });
      return;
    }

    const item = catalog.find((c) => c.variantId === variantId);
    if (!item) return;

    const current = lines.find((l) => l.key === key);
    const qty = current?.qty ? String(Number(current.qty) || 1) : '1';
    if (Number(qty) > item.stockOnHand) {
      toast.error(`Stock limit ${item.stockOnHand} for ${item.sku}`);
      return;
    }

    updateLine(key, {
      variantId: item.variantId,
      productCode: item.productCode,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      hsnCode: item.hsnCode,
      gstPercent: item.gstPercent,
      stockOnHand: item.stockOnHand,
      unitCost: item.unitCost,
      uom: item.uom,
      qty,
      lotNo: item.fifoLotNo ?? '',
      expiryDate: item.fifoExpiry ?? '',
      productionBatchId: item.productionBatchId,
    });
  };

  const addFromCatalog = (variantId: string, qty = 1) => {
    const item = catalog.find((c) => c.variantId === variantId);
    if (!item) return;

    const existing = lines.find((l) => l.variantId === variantId);
    if (existing) {
      const newQty = lineQty(existing) + qty;
      if (newQty > item.stockOnHand) {
        toast.error(`Stock limit ${item.stockOnHand} for ${item.sku}`);
        return;
      }
      updateLine(existing.key, { qty: String(newQty), stockOnHand: item.stockOnHand });
      return;
    }

    const emptyRow = lines.find((l) => !l.variantId);
    const row = emptyRow ?? newLine();
    const payload: DraftLine = {
      ...row,
      variantId: item.variantId,
      productCode: item.productCode,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      hsnCode: item.hsnCode,
      gstPercent: item.gstPercent,
      stockOnHand: item.stockOnHand,
      unitCost: item.unitCost,
      uom: item.uom,
      qty: String(qty),
      lotNo: item.fifoLotNo ?? '',
      expiryDate: item.fifoExpiry ?? '',
      productionBatchId: item.productionBatchId,
    };

    if (emptyRow) {
      setLines((prev) => prev.map((l) => (l.key === emptyRow.key ? payload : l)));
    } else {
      setLines((prev) => [...prev.filter((l) => l.variantId), payload, newLine()]);
    }
  };

  const onBarcodeScan = (raw: string) => {
    const code = normalizeBarcode(raw);
    const item = catalog.find(
      (c) =>
        normalizeBarcode(c.barcode) === code ||
        normalizeBarcode(c.sku) === code ||
        normalizeBarcode(c.productCode) === code,
    );
    if (!item) {
      toast.error(`No product for: ${raw.trim()}`);
      return;
    }
    addFromCatalog(item.variantId, 1);
    toast.success(`Added ${item.sku}`);
    setBarcodeInput('');
  };

  const runPreview = useCallback(async () => {
    if (sameWarehouse || !validLines.length || !fromWarehouseId || !resolvedToWarehouseId) {
      setPreview(null);
      return;
    }
    try {
      const data = await manufacturingApi.previewStockTransfer({
        fromWarehouseId,
        toWarehouseId: resolvedToWarehouseId,
        lines: validLines,
      });
      setPreview((data as { preview?: TaxPreview }).preview ?? null);
    } catch {
      setPreview(null);
    }
  }, [sameWarehouse, validLines, fromWarehouseId, resolvedToWarehouseId]);

  useEffect(() => {
    const t = setTimeout(() => runPreview(), 500);
    return () => clearTimeout(t);
  }, [runPreview]);

  const saveM = useMutation({
    mutationFn: async () => {
      if (isEdit && transferId) {
        return manufacturingApi.updateStockTransfer(transferId, {
          transferDate,
          lines: validLines,
          transitWarehouseId: useTransitHub && transitWarehouseId ? transitWarehouseId : null,
          vehicleNo: fleetVehicleId ? undefined : vehicleNo.trim() || undefined,
          fleetVehicleId: fleetVehicleId || null,
          transporterName: transporterName.trim() || undefined,
          lrNo: lrNo.trim() || undefined,
          notes: notes.trim() || undefined,
        });
      }
      return manufacturingApi.createStockTransfer({
        fromWarehouseId,
        ...(useDirectGodown
          ? { toWarehouseId }
          : { toRetailBranchId }),
        transferDate,
        lines: validLines,
        transitWarehouseId: useTransitHub && transitWarehouseId ? transitWarehouseId : undefined,
        vehicleNo: fleetVehicleId ? undefined : vehicleNo.trim() || undefined,
        fleetVehicleId: fleetVehicleId || undefined,
        transporterName: transporterName.trim() || undefined,
        lrNo: lrNo.trim() || undefined,
        ewayBillNo: ewayBillNo.trim() || undefined,
        notes: notes.trim() || undefined,
        ...(icPoIdParam ? { interCompanyPurchaseOrderId: icPoIdParam } : {}),
      });
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Transfer updated' : 'Transfer draft saved');
      qc.invalidateQueries({ queryKey: ['mfg-stock-transfers'] });
      router.push('/manufacturing/stock-transfers?status=DRAFT&saved=1');
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  const stockErrors = icPoDispatchMode
    ? []
    : filledLines.filter((l) => lineQty(l) > l.stockOnHand);
  const canSave =
    Boolean(fromWarehouseId) &&
    hasDestination &&
    !sameWarehouse &&
    validLines.length > 0 &&
    stockErrors.length === 0;

  const displayTaxable = preview?.taxableTotal ?? localSubtotal;
  const displayTax = preview
    ? (preview.cgstTotal ?? 0) + (preview.sgstTotal ?? 0) + (preview.igstTotal ?? 0)
    : localTax;
  const displayGrand = preview?.grandTotal ?? localGrand;

  return (
    <div className="space-y-3 max-w-5xl pb-20">
      <div className="flex items-center gap-3">
        <Link
          href="/manufacturing/stock-transfers"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50"
        >
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          eyebrow="Inventory"
          title={isEdit ? 'Edit stock transfer' : 'New stock transfer'}
          subtitle="Finished goods only · invoice-style · lot & expiry on bill"
          breadcrumb={[
            { label: 'Stock transfers', href: '/manufacturing/stock-transfers' },
            { label: isEdit ? 'Edit' : 'New' },
          ]}
        />
      </div>


      <MfgCard padding="sm" className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MfgField label="From factory / depot *" hint="Manufacturing FG stock source">
            <MfgSelect
              value={fromWarehouseId}
              onChange={(e) => setFromWarehouseId(e.target.value)}
              className="text-sm"
            >
              <option value="">Select source…</option>
              {sourceWarehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
              ))}
            </MfgSelect>
            {fromWh ? (
              <p className="text-2xs text-stone-500 mt-1 font-mono">GSTIN {fromWh.effectiveGstin ?? '—'}</p>
            ) : null}
          </MfgField>
          {!useDirectGodown ? (
            <MfgField
              label="To sales branch *"
              hint="Branch counter — stock location is created automatically if needed"
            >
              <MfgSelect
                value={toRetailBranchId}
                onChange={(e) => {
                  setToRetailBranchId(e.target.value);
                  setToWarehouseId('');
                }}
                className="text-sm"
              >
                <option value="">Select branch…</option>
                {retailBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </MfgSelect>
              {selectedBranch ? (
                <p className="text-2xs text-stone-500 mt-1">
                  {selectedBranch.warehouseId
                    ? 'Linked stock location ready'
                    : 'Stock location will be created on save'}
                </p>
              ) : null}
            </MfgField>
          ) : (
            <MfgField label="To godown (advanced) *">
              <MfgSelect
                value={toWarehouseId}
                onChange={(e) => setToWarehouseId(e.target.value)}
                className="text-sm"
              >
                <option value="">Select destination…</option>
                {warehouses.filter((w) => w.id !== fromWarehouseId).map((w) => (
                  <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                ))}
              </MfgSelect>
              {toWh ? (
                <p className="text-2xs text-stone-500 mt-1 font-mono">GSTIN {toWh.effectiveGstin ?? '—'}</p>
              ) : null}
            </MfgField>
          )}
          <MfgField label="Transfer date *">
            <MfgInput
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
              className="text-sm"
            />
          </MfgField>
        </div>

        <button
          type="button"
          className="text-xs text-stone-600 underline"
          onClick={() => {
            setUseDirectGodown((v) => !v);
            setToRetailBranchId('');
            setToWarehouseId('');
          }}
        >
          {useDirectGodown ? '← Send to sales branch instead' : 'Advanced: pick godown directly'}
        </button>

        {sameWarehouse ? (
          <p className="text-sm text-red-600 flex items-center gap-1">
            <AlertTriangle size={14} /> Source and destination must differ.
          </p>
        ) : null}

        {preview ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2">
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
              {DOC_LABEL[preview.documentType ?? ''] ?? preview.documentType}
            </span>
            <span className="text-2xs text-stone-500 font-mono">
              {preview.sourceGstin} → {preview.destGstin}
            </span>
            <span className="text-2xs text-stone-500">POS: {preview.placeOfSupply ?? '—'}</span>
            {preview.ewayBillRequired ? (
              <span className="text-2xs text-amber-800 flex items-center gap-1">
                <AlertTriangle size={12} /> E-way required
              </span>
            ) : null}
          </div>
        ) : null}
      </MfgCard>

      <MfgCard padding="sm" className="space-y-3">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="text-xs text-stone-500 hover:text-stone-800 flex items-center gap-1"
        >
          <ChevronDown size={13} className={cn(showMore && 'rotate-180')} />
          {showMore ? 'Hide transport & transit' : 'Transport · transit hub · notes'}
        </button>
        {showMore ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 border-t border-stone-100 pt-3">
            {transitHubs.length ? (
              <div className="sm:col-span-2 space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={useTransitHub}
                    onChange={(e) => setUseTransitHub(e.target.checked)}
                  />
                  Track via transit hub (dispatch → hub → receive)
                </label>
                {useTransitHub ? (
                  <MfgSelect
                    value={transitWarehouseId}
                    onChange={(e) => setTransitWarehouseId(e.target.value)}
                    className="text-sm"
                  >
                    <option value="">Auto (default hub)</option>
                    {transitHubs
                      .filter((h) => h.id !== fromWarehouseId && h.id !== toWarehouseId)
                      .map((h) => (
                        <option key={h.id} value={h.id}>{h.name} ({h.code})</option>
                      ))}
                  </MfgSelect>
                ) : null}
              </div>
            ) : null}
            <MfgField label="Fleet vehicle">
              <MfgSelect
                value={fleetVehicleId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFleetVehicleId(id);
                  const v = fleetVehicles.find((x) => x.id === id);
                  if (v) setVehicleNo(v.registrationNo);
                  else if (!id) setVehicleNo('');
                }}
                className="text-sm"
              >
                <option value="">— Manual / other —</option>
                {fleetVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNo}
                    {v.nickname ? ` · ${v.nickname}` : ''}
                  </option>
                ))}
              </MfgSelect>
              <p className="text-2xs text-stone-500 mt-1">
                {toRetailBranchId
                  ? 'Vehicles linked to this outlet. Manage on branch → Fleet vehicles.'
                  : 'Pick destination outlet first to filter fleet, or use manual number below.'}
              </p>
            </MfgField>
            <MfgField label="Vehicle no. (manual if not in fleet)">
              <MfgInput
                value={vehicleNo}
                onChange={(e) => {
                  setVehicleNo(e.target.value);
                  if (fleetVehicleId) setFleetVehicleId('');
                }}
                className="text-sm font-mono"
                disabled={Boolean(fleetVehicleId)}
              />
            </MfgField>
            <MfgField label="Transporter">
              <MfgInput value={transporterName} onChange={(e) => setTransporterName(e.target.value)} className="text-sm" />
            </MfgField>
            <MfgField label="LR / consignment">
              <MfgInput value={lrNo} onChange={(e) => setLrNo(e.target.value)} className="text-sm" />
            </MfgField>
            <MfgField label="E-way bill">
              <MfgInput className="font-mono text-sm" value={ewayBillNo} onChange={(e) => setEwayBillNo(e.target.value)} />
            </MfgField>
            <div className="sm:col-span-2 lg:col-span-3">
              <MfgField label="Notes">
                <textarea
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm min-h-14"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </MfgField>
            </div>
          </div>
        ) : null}
      </MfgCard>

      <MfgCard padding="sm">
        <div className="flex flex-wrap items-center gap-2 mb-3 pb-2 border-b border-stone-200">
          <span className="text-xs font-semibold text-stone-700 uppercase tracking-wide">Line items</span>
          <div className="flex flex-1 min-w-[200px] max-w-md items-center gap-2">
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
              disabled={!fromWarehouseId}
              autoComplete="off"
            />
            <HoneyBarcodeScanner onScan={onBarcodeScan} />
          </div>
          <div className="min-w-[200px] max-w-md flex-1">
            <MfgSelect
              value={quickAddId}
              onChange={(e) => {
                const id = e.target.value;
                setQuickAddId('');
                if (id) addFromCatalog(id, 1);
              }}
              className="text-sm"
              disabled={!fromWarehouseId}
            >
              <option value="">+ Add finished good…</option>
              {catalog.map((c) => (
                <option key={c.variantId} value={c.variantId}>{c.label}</option>
              ))}
            </MfgSelect>
          </div>
          <MfgBtn size="sm" variant="secondary" onClick={() => setLines((p) => [...p, newLine()])} disabled={!fromWarehouseId}>
            <Plus size={14} /> Row
          </MfgBtn>
        </div>

        {!fromWarehouseId ? (
          <p className="text-sm text-stone-500 py-4 text-center">Select source warehouse to load finished goods stock.</p>
        ) : stockQ.isLoading ? (
          <p className="text-sm text-stone-500 py-4 text-center">Loading finished goods…</p>
        ) : !catalog.length ? (
          <p className="text-sm text-amber-700 py-4 text-center">No finished goods stock at this warehouse.</p>
        ) : (
          <MfgResponsiveTable>
            <table className="w-full min-w-[900px] text-sm border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-left text-xs font-semibold uppercase tracking-wide text-stone-500 bg-stone-50">
                  <th className="py-2.5 px-2 w-8">#</th>
                  <th className="py-2.5 px-2 min-w-[180px]">Product / SKU</th>
                  <th className="py-2.5 px-2 min-w-[140px]">FG batch</th>
                  <th className="py-2.5 px-2 w-24">Expiry</th>
                  <th className="py-2.5 px-2 w-14 text-right">Stock</th>
                  <th className="py-2.5 px-2 w-20">Qty</th>
                  <th className="py-2.5 px-2 w-24">Rate</th>
                  <th className="py-2.5 px-2 w-12 text-center">GST</th>
                  <th className="py-2.5 px-2 w-24 text-right">Amount</th>
                  <th className="py-2.5 px-2 w-8" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, idx) => {
                  const qty = lineQty(line);
                  const over = line.variantId && qty > line.stockOnHand;
                  const total = line.variantId ? lineTotal(line) : 0;
                  return (
                    <tr
                      key={line.key}
                      className={cn(
                        'border-b border-stone-100 hover:bg-stone-50/50',
                        over && 'bg-red-50/80',
                      )}
                    >
                      <td className="py-2 px-2 text-stone-400 text-xs align-top">{idx + 1}</td>
                      <td className="py-2 px-2 align-top">
                        <div className="flex items-start gap-2">
                          <ProductThumb
                            url={line.variantId ? catalog.find((c) => c.variantId === line.variantId)?.imageUrl : null}
                            label={line.productName || 'Product'}
                          />
                          <div className="min-w-0 flex-1">
                            <MfgSelect
                              value={line.variantId}
                              onChange={(e) => onProductPick(line.key, e.target.value)}
                              className="text-sm w-full"
                            >
                              <option value="">— select finished good —</option>
                              {catalog.map((c) => (
                                <option key={c.variantId} value={c.variantId}>{c.label}</option>
                              ))}
                            </MfgSelect>
                            {line.sku ? (
                              <p className="mt-1 text-2xs text-stone-500 font-mono">HSN {line.hsnCode}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-2 align-top">
                        {(() => {
                          const lots = line.variantId
                            ? catalog.find((c) => c.variantId === line.variantId)?.outletLots ?? []
                            : [];
                          if (lots.length > 0) {
                            return (
                              <MfgSelect
                                value={line.productionBatchId ?? ''}
                                onChange={(e) => {
                                  const picked = lots.find((l) => l.productionBatchId === e.target.value);
                                  if (picked) applyLineBatch(line.key, picked);
                                  else
                                    updateLine(line.key, {
                                      productionBatchId: null,
                                      lotNo: '',
                                      expiryDate: '',
                                      stockOnHand:
                                        catalog.find((c) => c.variantId === line.variantId)?.stockOnHand ??
                                        line.stockOnHand,
                                    });
                                }}
                                className="text-xs w-full min-w-[130px]"
                              >
                                <option value="">Select batch…</option>
                                {lots.map((l) => (
                                  <option key={l.productionBatchId} value={l.productionBatchId}>
                                    {formatOutletLotLabel(l)}
                                  </option>
                                ))}
                              </MfgSelect>
                            );
                          }
                          return (
                            <MfgInput
                              value={line.lotNo}
                              onChange={(e) => updateLine(line.key, { lotNo: e.target.value })}
                              className="text-xs font-mono"
                              placeholder="Batch no."
                            />
                          );
                        })()}
                      </td>
                      <td className="py-2 px-2 align-top">
                        <MfgInput
                          type="date"
                          value={line.expiryDate}
                          onChange={(e) => updateLine(line.key, { expiryDate: e.target.value })}
                          className="text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-right text-xs text-stone-600 align-top pt-3">
                        {line.variantId ? `${line.stockOnHand} ${line.uom}` : '—'}
                      </td>
                      <td className="py-2 px-2 align-top">
                        <MfgInput
                          type="number"
                          min="0"
                          step="any"
                          value={line.qty}
                          onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                          className={cn('text-sm text-right', over && 'border-red-400')}
                        />
                      </td>
                      <td className="py-2 px-2 align-top">
                        <MfgInput
                          type="number"
                          min="0"
                          step="any"
                          value={line.unitCost ? String(line.unitCost) : ''}
                          onChange={(e) => updateLine(line.key, { unitCost: Number(e.target.value) || 0 })}
                          className="text-sm text-right"
                        />
                      </td>
                      <td className="py-2 px-2 text-center text-xs align-top pt-3 tabular-nums">
                        {line.gstPercent ? `${line.gstPercent}%` : '—'}
                      </td>
                      <td className="py-2 px-2 text-right font-medium tabular-nums align-top pt-3">
                        {line.variantId ? formatInr(total) : '—'}
                      </td>
                      <td className="py-2 px-2 align-top">
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="min-h-8 min-w-8 text-stone-400 hover:text-red-600"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </MfgResponsiveTable>
        )}
      </MfgCard>

      <MfgCard padding="sm" className="border-emerald-100 bg-emerald-50/30">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-2xs text-stone-500 uppercase">Taxable</p>
            <p className="text-lg font-bold text-stone-900 tabular-nums">{formatInr(displayTaxable)}</p>
          </div>
          {preview && (preview.igstTotal ?? 0) > 0 ? (
            <div>
              <p className="text-2xs text-stone-500 uppercase">IGST</p>
              <p className="text-lg font-bold tabular-nums">{formatInr(preview.igstTotal!)}</p>
            </div>
          ) : null}
          {preview && ((preview.cgstTotal ?? 0) > 0 || (preview.sgstTotal ?? 0) > 0) ? (
            <>
              <div>
                <p className="text-2xs text-stone-500 uppercase">CGST</p>
                <p className="text-lg font-bold tabular-nums">{formatInr(preview.cgstTotal ?? 0)}</p>
              </div>
              <div>
                <p className="text-2xs text-stone-500 uppercase">SGST</p>
                <p className="text-lg font-bold tabular-nums">{formatInr(preview.sgstTotal ?? 0)}</p>
              </div>
            </>
          ) : (
            <div>
              <p className="text-2xs text-stone-500 uppercase">Tax</p>
              <p className="text-lg font-bold tabular-nums">{formatInr(displayTax)}</p>
            </div>
          )}
          <div>
            <p className="text-2xs text-emerald-800 uppercase">Grand total</p>
            <p className="text-xl font-bold text-emerald-900 tabular-nums">{formatInr(displayGrand)}</p>
          </div>
        </div>
        {(preview?.complianceNotes ?? []).length ? (
          <ul className="mt-3 text-2xs text-stone-600 space-y-0.5 border-t border-emerald-100 pt-2">
            {preview!.complianceNotes!.map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        ) : null}
      </MfgCard>

      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur px-4 py-3 lg:pl-72">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-600">
            {validLines.length} item(s) · <strong>{formatInr(displayGrand)}</strong>
            {stockErrors.length ? (
              <span className="text-red-600 ml-2">· {stockErrors.length} over stock</span>
            ) : null}
          </p>
          <MfgBtn onClick={() => saveM.mutate()} disabled={!canSave || saveM.isPending}>
            {saveM.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Save draft'}
          </MfgBtn>
        </div>
      </div>
    </div>
  );
}
