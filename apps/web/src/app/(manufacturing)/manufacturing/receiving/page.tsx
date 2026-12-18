'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Package, Plus, Printer, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgField,
  MfgGuidedPanel,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
  MfgSectionHeader,
  MfgExecutionStepper,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { HoneyCanSticker } from '@/components/manufacturing/honey-can-sticker';
import {
  MfgMobileActionBar,
  MfgMobileCard,
  MfgMobileStepBar,
  MfgStatTile,
} from '@/components/manufacturing/mfg-mobile';
import { ReceivingGrnHistory, type GrnRecord } from '@/components/manufacturing/receiving-grn-history';
import { HoneyCanWeighPanel } from '@/features/manufacturing/receiving/honey-can-weigh-panel';

type PoLine = {
  tenantProductVariantId: string;
  productName: string;
  quantityOrdered: number;
  rate: number;
  cansOrdered?: number | null;
  estKgPerCan?: number | null;
};

type PurchaseOrder = {
  id: string;
  poNo: string;
  status: string;
  poCategory?: string;
  supplierId?: string;
  supplierName?: string;
  warehouseId: string;
  totalAmount?: number;
  lines?: PoLine[];
};

type WeighLine = {
  tenantProductVariantId: string;
  productName: string;
  declaredQty: string;
  grossWeight: string;
  tareWeight: string;
  netWeight: string;
  acceptedQty: string;
  rejectedQty: string;
  rate: string;
  supplierLotNo: string;
};

type HoneyCanDraft = {
  key: string;
  variantId: string;
  productName: string;
  canIndex: number;
  previewBarcode: string;
  poEstKg: number;
  poRate: number;
  grossWeightKg: string;
  tareWeightKg: string;
  netWeightKg: string;
  ratePerKg: string;
  weighed: boolean;
};

type Grn = GrnRecord;

type ReceivedCan = {
  canNo: string;
  barcode: string;
  honeyTypeName: string | null;
  netWeightKg: number;
  lineAmount: number;
  receiveSticker?: {
    canNo: string;
    barcode: string;
    honeyType: string | null;
    netKg: number;
    farmer: string | null;
  };
};

function calcNet(gross: string, tare: string): string {
  if (!gross.trim() || !tare.trim()) return '';
  const g = Number(gross);
  const t = Number(tare);
  if (!Number.isFinite(g) || !Number.isFinite(t)) return '';
  const net = Math.max(0, g - t);
  return String(Math.round(net * 1000) / 1000);
}

function effectiveNetKg(c: HoneyCanDraft): number {
  if (canAutoNet(c.grossWeightKg, c.tareWeightKg)) {
    return Number(calcNet(c.grossWeightKg, c.tareWeightKg)) || 0;
  }
  return Number(c.netWeightKg) || 0;
}

function estKgPerCan(line: PoLine): number {
  if (line.estKgPerCan && line.estKgPerCan > 0) return line.estKgPerCan;
  if (line.cansOrdered && line.cansOrdered > 0) {
    return line.quantityOrdered / line.cansOrdered;
  }
  return 25;
}

function canAutoNet(gross: string, tare: string) {
  return Boolean(gross.trim() && tare.trim());
}

function formatMoney(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function buildHoneyCanDrafts(lines: PoLine[], barcodes: string[]): HoneyCanDraft[] {
  const drafts: HoneyCanDraft[] = [];
  let barcodeIdx = 0;
  for (const line of lines) {
    const estKg = estKgPerCan(line);
    const count =
      line.cansOrdered ??
      Math.max(1, Math.round(line.quantityOrdered / estKg));
    for (let i = 1; i <= count; i++) {
      drafts.push({
        key: `${line.tenantProductVariantId}-${i}-${barcodeIdx}`,
        variantId: line.tenantProductVariantId,
        productName: line.productName,
        canIndex: i,
        previewBarcode: barcodes[barcodeIdx] ?? '8906201000000',
        poEstKg: estKg,
        poRate: line.rate,
        grossWeightKg: '',
        tareWeightKg: '',
        netWeightKg: '',
        ratePerKg: String(line.rate),
        weighed: false,
      });
      barcodeIdx += 1;
    }
  }
  return drafts;
}

function groupCansByProduct(cans: HoneyCanDraft[]) {
  const map = new Map<string, { productName: string; cans: HoneyCanDraft[] }>();
  for (const c of cans) {
    const g = map.get(c.variantId) ?? { productName: c.productName, cans: [] };
    g.cans.push(c);
    map.set(c.variantId, g);
  }
  return Array.from(map.values());
}

export default function ManufacturingReceivingPage() {
  const searchParams = useSearchParams();
  const poIdParam = searchParams.get('po');
  const qc = useQueryClient();
  const [wizardStep, setWizardStep] = useState(1);
  const [selectedPoId, setSelectedPoId] = useState(poIdParam ?? '');
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [packLines, setPackLines] = useState<WeighLine[]>([]);
  const [honeyCans, setHoneyCans] = useState<HoneyCanDraft[]>([]);
  const [currentCanIdx, setCurrentCanIdx] = useState(0);
  const [showCanSticker, setShowCanSticker] = useState(false);
  const [sessionTareKg, setSessionTareKg] = useState('');
  const [receiveResult, setReceiveResult] = useState<{
    grnNo: string;
    totalAmount: number;
    cans: ReceivedCan[];
    supplierName?: string;
  } | null>(null);

  const poQ = useQuery({ queryKey: ['mfg-po'], queryFn: manufacturingApi.purchaseOrders });
  const grnsQ = useQuery({ queryKey: ['mfg-grns'], queryFn: manufacturingApi.grns });

  const orders = (poQ.data?.purchaseOrders ?? []) as PurchaseOrder[];
  const grns = (grnsQ.data?.grns ?? []) as Grn[];

  const receivedPoIds = useMemo(
    () =>
      new Set(
        grns
          .filter((g) => g.purchaseOrderId && g.status !== 'CANCELLED')
          .map((g) => g.purchaseOrderId as string),
      ),
    [grns],
  );

  /** Open = approved and not yet received via GRN */
  const openPos = orders.filter(
    (o) => o.status === 'APPROVED' && !receivedPoIds.has(o.id),
  );
  const selectedPo = orders.find((o) => o.id === selectedPoId);
  const isHoneyPo = selectedPo?.poCategory === 'HONEY_PROCUREMENT';

  const expectedCanCount = useMemo(() => {
    if (!selectedPo?.lines?.length) return 0;
    return selectedPo.lines.reduce((sum, l) => {
      const est = l.estKgPerCan ?? 25;
      const n = l.cansOrdered ?? Math.max(1, Math.round(l.quantityOrdered / est));
      return sum + n;
    }, 0);
  }, [selectedPo]);

  const barcodePreviewQ = useQuery({
    queryKey: ['mfg-barcode-preview', expectedCanCount],
    queryFn: () => manufacturingApi.previewHoneyBarcodes(expectedCanCount || 1),
    enabled: isHoneyPo && expectedCanCount > 0,
  });

  const honeyGroups = useMemo(() => groupCansByProduct(honeyCans), [honeyCans]);

  const honeyTotals = useMemo(() => {
    let netKg = 0;
    let amount = 0;
    const done = honeyCans.filter((c) => c.weighed);
    for (const c of done) {
      const net = effectiveNetKg(c);
      const rate = Number(c.ratePerKg) || 0;
      netKg += net;
      amount += net * rate;
    }
    const poEstimate = selectedPo?.totalAmount ?? 0;
    return {
      netKg,
      amount,
      poEstimate,
      delta: amount - poEstimate,
      count: honeyCans.length,
      weighed: done.length,
    };
  }, [honeyCans, selectedPo?.totalAmount]);

  useEffect(() => {
    if (poIdParam) setSelectedPoId(poIdParam);
  }, [poIdParam]);

  useEffect(() => {
    if (!selectedPo?.lines?.length) return;
    if (selectedPo.poCategory === 'HONEY_PROCUREMENT') {
      const barcodes = (barcodePreviewQ.data?.barcodes ?? []) as string[];
      setHoneyCans(buildHoneyCanDrafts(selectedPo.lines, barcodes));
      setCurrentCanIdx(0);
      setShowCanSticker(false);
      setSessionTareKg('');
      setPackLines([]);
      return;
    }
    setPackLines(
      selectedPo.lines.map((l) => ({
        tenantProductVariantId: l.tenantProductVariantId,
        productName: l.productName,
        declaredQty: String(l.quantityOrdered),
        grossWeight: '',
        tareWeight: '',
        netWeight: String(l.quantityOrdered),
        acceptedQty: String(l.quantityOrdered),
        rejectedQty: '0',
        rate: String(l.rate),
        supplierLotNo: '',
      })),
    );
    setHoneyCans([]);
  }, [selectedPo, barcodePreviewQ.data]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['mfg-grns'] });
    qc.invalidateQueries({ queryKey: ['mfg-honey-cans'] });
    qc.invalidateQueries({ queryKey: ['mfg-honey-cans-quarantine'] });
    qc.invalidateQueries({ queryKey: ['mfg-lots-quarantine'] });
    qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
    qc.invalidateQueries({ queryKey: ['mfg-po'] });
  };

  const createHoneyGrn = useMutation({
    mutationFn: () => {
      if (!selectedPo) throw new Error('Select PO');
      return manufacturingApi.createHoneyGrn({
        purchaseOrderId: selectedPo.id,
        supplierId: selectedPo.supplierId,
        supplierName: selectedPo.supplierName,
        warehouseId: selectedPo.warehouseId,
        receivedDate,
        cans: honeyCans.map((c) => ({
          variantId: c.variantId,
          honeyTypeName: c.productName,
          grossWeightKg: c.grossWeightKg ? Number(c.grossWeightKg) : undefined,
          tareWeightKg: c.tareWeightKg ? Number(c.tareWeightKg) : undefined,
          netWeightKg: effectiveNetKg(c),
          ratePerKg: Number(c.ratePerKg),
        })),
      });
    },
    onSuccess: (data) => {
      const res = data as {
        grn?: { grnNo: string };
        cans?: ReceivedCan[];
        totalAmount?: number;
      };
      toast.success(`Honey GRN ${res.grn?.grnNo ?? ''} — ${res.cans?.length ?? 0} cans in quarantine`);
      setReceiveResult({
        grnNo: res.grn?.grnNo ?? '',
        totalAmount: res.totalAmount ?? 0,
        cans: res.cans ?? [],
        supplierName: selectedPo?.supplierName,
      });
      setWizardStep(4);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Receive failed'),
  });

  const createPackGrn = useMutation({
    mutationFn: () => {
      if (!selectedPo) throw new Error('Select PO');
      return manufacturingApi.createGrn({
        purchaseOrderId: selectedPo.id,
        supplierId: selectedPo.supplierId,
        supplierName: selectedPo.supplierName,
        warehouseId: selectedPo.warehouseId,
        receivedDate,
        lines: packLines.map((l) => ({
          tenantProductVariantId: l.tenantProductVariantId,
          productName: l.productName,
          declaredQty: Number(l.declaredQty || l.netWeight),
          grossWeight: l.grossWeight ? Number(l.grossWeight) : undefined,
          tareWeight: l.tareWeight ? Number(l.tareWeight) : undefined,
          netWeight: Number(l.netWeight || l.acceptedQty),
          acceptedQty: Number(l.acceptedQty || l.netWeight),
          rejectedQty: Number(l.rejectedQty || 0),
          rate: Number(l.rate),
          supplierLotNo: l.supplierLotNo || undefined,
        })),
      });
    },
    onSuccess: () => {
      toast.success('Packaging GRN created — post to quarantine');
      setWizardStep(4);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'GRN failed'),
  });

  const postGrn = useMutation({
    mutationFn: (id: string) => manufacturingApi.postGrn(id),
    onSuccess: () => {
      toast.success('GRN posted — moved to quarantine');
      invalidate();
      setWizardStep(5);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Post failed'),
  });

  const updatePackLine = (idx: number, patch: Partial<WeighLine>) => {
    setPackLines((prev) => {
      const next = [...prev];
      const row = { ...next[idx], ...patch };
      if (patch.grossWeight !== undefined || patch.tareWeight !== undefined) {
        const net = calcNet(row.grossWeight, row.tareWeight);
        if (net) {
          row.netWeight = net;
          if (!row.acceptedQty || row.acceptedQty === next[idx].netWeight) {
            row.acceptedQty = net;
          }
        }
      }
      next[idx] = row;
      return next;
    });
  };

  const updateHoneyCan = (key: string, patch: Partial<HoneyCanDraft>) => {
    if (patch.tareWeightKg?.trim()) setSessionTareKg(patch.tareWeightKg.trim());
    setHoneyCans((prev) =>
      prev.map((c) => {
        if (c.key !== key) return c;
        const row = { ...c, ...patch };
        if (patch.grossWeightKg !== undefined || patch.tareWeightKg !== undefined) {
          row.netWeightKg = calcNet(row.grossWeightKg, row.tareWeightKg);
        }
        return row;
      }),
    );
  };

  const applySessionTareToAllPending = () => {
    if (!sessionTareKg.trim()) return;
    setHoneyCans((prev) =>
      prev.map((c) => {
        if (c.weighed) return c;
        const row = { ...c, tareWeightKg: sessionTareKg };
        row.netWeightKg = calcNet(row.grossWeightKg, row.tareWeightKg);
        return row;
      }),
    );
    toast.success(`Tare ${sessionTareKg} kg applied to pending cans`);
  };

  useEffect(() => {
    const can = honeyCans[currentCanIdx];
    if (!can || can.weighed || can.tareWeightKg.trim() || !sessionTareKg.trim()) return;
    updateHoneyCan(can.key, { tareWeightKg: sessionTareKg });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when switching can index
  }, [currentCanIdx]);

  const addHoneyCan = (variantId: string, productName: string) => {
    const same = honeyCans.filter((c) => c.variantId === variantId);
    const est = same[0]?.poEstKg ?? 25;
    const rate = same[0]?.poRate ?? 0;
    const nextIdx = honeyCans.length;
    const barcodes = (barcodePreviewQ.data?.barcodes ?? []) as string[];
    setHoneyCans((prev) => [
      ...prev,
      {
        key: `${variantId}-extra-${Date.now()}`,
        variantId,
        productName,
        canIndex: same.length + 1,
        previewBarcode: barcodes[nextIdx] ?? '8906201000000',
        poEstKg: est,
        poRate: rate,
        grossWeightKg: '',
        tareWeightKg: '',
        netWeightKg: '',
        ratePerKg: String(rate),
        weighed: false,
      },
    ]);
    setCurrentCanIdx(honeyCans.length);
  };

  const removeHoneyCan = (key: string) => {
    setHoneyCans((prev) => {
      const next = prev.filter((c) => c.key !== key);
      setCurrentCanIdx((idx) => Math.min(idx, Math.max(0, next.length - 1)));
      return next;
    });
    setShowCanSticker(false);
  };

  const honeyCanValid = (c: HoneyCanDraft) =>
    effectiveNetKg(c) > 0 && Number(c.ratePerKg) >= 0;

  const weighedCount = honeyCans.filter((c) => c.weighed).length;
  const currentCan = honeyCans[currentCanIdx] ?? null;
  const allCansWeighed = honeyCans.length > 0 && honeyCans.every((c) => c.weighed);
  const canProceedHoney = allCansWeighed;

  const markCanWeighed = (key: string) => {
    setHoneyCans((prev) =>
      prev.map((c) => (c.key === key ? { ...c, weighed: true } : c)),
    );
  };

  const confirmCurrentCan = () => {
    if (!currentCan || !honeyCanValid(currentCan)) {
      toast.error('Enter gross, tare and rate — net honey must be > 0');
      return;
    }
    if (currentCan.tareWeightKg.trim()) setSessionTareKg(currentCan.tareWeightKg.trim());
    markCanWeighed(currentCan.key);
    setShowCanSticker(true);
  };

  const goToNextCan = () => {
    setShowCanSticker(false);
    const nextIdx = honeyCans.findIndex((c, i) => i > currentCanIdx && !c.weighed);
    if (nextIdx >= 0) {
      setCurrentCanIdx(nextIdx);
      return;
    }
    const firstPending = honeyCans.findIndex((c) => !c.weighed);
    if (firstPending >= 0) {
      setCurrentCanIdx(firstPending);
      return;
    }
    toast.success('All cans weighed — review and complete GRN');
  };

  const jumpToCan = (idx: number) => {
    setShowCanSticker(false);
    setCurrentCanIdx(idx);
  };

  const stepTitles = isHoneyPo
    ? ['Select PO', 'Weigh each can', 'Complete GRN', 'QC next']
    : ['Select PO', 'Weighment', 'Review GRN', 'Post quarantine', 'QC next'];

  const stepperSteps = stepTitles.map((label, i) => ({
    id: `step-${i + 1}`,
    label,
    desc: label,
  }));

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .honey-can-sticker, .honey-can-sticker * { visibility: visible !important; }
          .honey-can-sticker {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            border: none !important;
            box-shadow: none !important;
            padding: 12mm !important;
          }
        }
      `}</style>
      <MfgPageHeader
        eyebrow="Receiving"
        title="Gate entry · weighment · GRN"
        subtitle={
          isHoneyPo
            ? 'Raw honey: one can at a time → weigh → EAN sticker print → next can → complete GRN'
            : 'Packaging: select PO → line weighment → GRN → quarantine'
        }
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Receiving' },
        ]}
        action={
          <Link href="/manufacturing/receiving/receive">
            <MfgBtn variant="secondary">New receive (pilot)</MfgBtn>
          </Link>
        }
      />

      <MfgDocumentChain
        links={[
          { label: 'PO', href: '/manufacturing/purchase-orders' },
          { label: 'Receive', active: true },
          { label: 'QC', href: '/manufacturing/quality' },
        ]}
      />

      <div className="hidden lg:block">
        <MfgExecutionStepper steps={stepperSteps} activeIndex={wizardStep - 1} />
      </div>
      <div className="lg:hidden">
        <MfgMobileStepBar steps={stepTitles} current={wizardStep} />
      </div>

      {wizardStep === 1 ? (
        <MfgGuidedPanel
          step={1}
          title="Select open purchase order"
          description="Only approved POs not yet received. After receive, PO closes and won't appear again."
          footer={
            openPos.length === 0 ? (
              <Link href="/manufacturing/purchase-orders">
                <MfgBtn>Create & approve PO first</MfgBtn>
              </Link>
            ) : null
          }
        >
          <p className="text-xs text-stone-500 mb-3 lg:hidden">
            Tap a PO card below — mobile-first flow
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {openPos.map((o) => {
              const isHoney = o.poCategory === 'HONEY_PROCUREMENT';
              const selected = selectedPoId === o.id;
              const lineCount = o.lines?.length ?? 0;
              const estCans = isHoney
                ? (o.lines ?? []).reduce((s, l) => {
                    const est = l.estKgPerCan ?? 25;
                    return s + (l.cansOrdered ?? Math.max(1, Math.round(l.quantityOrdered / est)));
                  }, 0)
                : 0;
              return (
                <MfgMobileCard
                  key={o.id}
                  active={selected}
                  onClick={() => setSelectedPoId(o.id)}
                  className="p-4"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`rounded-xl p-2.5 ${isHoney ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}`}
                    >
                      {isHoney ? <Truck size={20} /> : <Package size={20} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono font-bold text-emerald-900">{o.poNo}</p>
                      <p className="text-sm text-stone-700 truncate">{o.supplierName}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <MfgStatTile
                          label="Type"
                          value={isHoney ? 'Honey' : 'Pack'}
                        />
                        <MfgStatTile
                          label={isHoney ? 'Cans' : 'Lines'}
                          value={isHoney ? estCans : lineCount}
                        />
                      </div>
                    </div>
                    {selected ? (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-1 rounded-full">
                        Selected
                      </span>
                    ) : null}
                  </div>
                </MfgMobileCard>
              );
            })}
          </div>

          <details className="mt-3 lg:hidden">
            <summary className="text-xs text-stone-500 cursor-pointer">Or use dropdown</summary>
            <div className="mt-2">
              <MfgField label="Purchase order">
                <MfgSelect value={selectedPoId} onChange={(e) => setSelectedPoId(e.target.value)}>
                <option value="">Select PO…</option>
                {openPos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.poNo} — {o.supplierName}
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
            </div>
          </details>

          <div className="hidden lg:block">
            <MfgField label="Purchase order">
              <MfgSelect value={selectedPoId} onChange={(e) => setSelectedPoId(e.target.value)}>
                <option value="">Select PO…</option>
                {openPos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.poNo} — {o.supplierName}
                    {o.poCategory === 'HONEY_PROCUREMENT' ? ' · Honey' : ' · Packaging'}
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
          </div>

          {selectedPo ? (
            <MfgMobileActionBar>
              <MfgBtn className="flex-1" onClick={() => setWizardStep(2)}>
                Continue — {isHoneyPo ? 'weigh cans' : 'weighment'}
              </MfgBtn>
            </MfgMobileActionBar>
          ) : null}
        </MfgGuidedPanel>
      ) : null}

      {wizardStep === 2 && selectedPo && isHoneyPo && currentCan ? (
        <div className="space-y-4">
          <MfgCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  Can {currentCanIdx + 1} of {honeyCans.length}
                </p>
                <h2 className="text-lg font-bold text-stone-900">{currentCan.productName}</h2>
                <p className="text-sm text-stone-500">
                  {selectedPo.poNo} · {selectedPo.supplierName} · PO expected {currentCan.poEstKg} kg/can @ ₹{currentCan.poRate}/kg
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-stone-500">Progress</p>
                <p className="text-lg font-bold text-emerald-800">{weighedCount}/{honeyCans.length} done</p>
              </div>
            </div>

            <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${(weighedCount / honeyCans.length) * 100}%` }}
              />
            </div>

            {!showCanSticker ? (
              <HoneyCanWeighPanel
                currentCan={currentCan}
                currentCanIdx={currentCanIdx}
                totalCans={honeyCans.length}
                weighedCount={weighedCount}
                sessionTareKg={sessionTareKg}
                onSessionTareChange={setSessionTareKg}
                onUpdate={(patch) => updateHoneyCan(currentCan.key, patch)}
                onConfirm={confirmCurrentCan}
                onPrev={() => setCurrentCanIdx((i) => Math.max(0, i - 1))}
                onNext={goToNextCan}
                onApplyTareToAllPending={applySessionTareToAllPending}
                formatMoney={formatMoney}
              />
            ) : (
              <div className="space-y-4">
                <MfgSectionHeader
                  title="Print can sticker"
                  hint="Attach sticker to this can before moving to the next"
                />
                <HoneyCanSticker
                  id="honey-can-sticker"
                  code={currentCan.previewBarcode}
                  className="rounded-xl border-2 border-dashed border-emerald-400 shadow-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <MfgBtn variant="secondary" onClick={() => window.print()}>
                    <Printer size={16} /> Print sticker
                  </MfgBtn>
                  <MfgBtn onClick={goToNextCan}>
                    {weighedCount >= honeyCans.length ? 'All done — review GRN' : 'Next can'} <ChevronRight size={16} />
                  </MfgBtn>
                  <MfgBtn variant="secondary" onClick={() => {
                    setHoneyCans((prev) =>
                      prev.map((c) => (c.key === currentCan.key ? { ...c, weighed: false } : c)),
                    );
                    setShowCanSticker(false);
                  }}>
                    Edit weighment
                  </MfgBtn>
                </div>
              </div>
            )}
          </MfgCard>

          <MfgCard padding="sm" className="space-y-3">
            <MfgSectionHeader
              title="Cans in this PO"
              hint="Tap a can to jump · green = weighed & sticker done"
              action={
                honeyGroups[0] ? (
                  <MfgBtn
                    size="sm"
                    variant="secondary"
                    onClick={() => addHoneyCan(honeyGroups[0].cans[0].variantId, honeyGroups[0].productName)}
                  >
                    <Plus size={14} /> Extra can
                  </MfgBtn>
                ) : null
              }
            />
            <div className="flex flex-wrap gap-2">
              {honeyCans.map((c, idx) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => jumpToCan(idx)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                    idx === currentCanIdx
                      ? 'border-emerald-700 bg-emerald-800 text-white'
                      : c.weighed
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-stone-200 bg-white text-stone-600 hover:border-emerald-200'
                  }`}
                >
                  {idx + 1}
                  {c.weighed ? ' ✓' : ''}
                  {effectiveNetKg(c) > 0 ? ` · ${effectiveNetKg(c)}kg` : ''}
                </button>
              ))}
            </div>
            {honeyCans.length > 1 ? (
              <button
                type="button"
                className="text-xs text-red-600 hover:underline"
                onClick={() => removeHoneyCan(currentCan.key)}
                disabled={honeyCans.length <= 1}
              >
                Remove current can
              </button>
            ) : null}
          </MfgCard>

          <MfgCard padding="sm" className="flex flex-wrap justify-between gap-3 bg-emerald-50/50 border-emerald-200">
            <div className="text-sm text-stone-700 space-y-1">
              <p>
                <strong>{honeyTotals.weighed}/{honeyTotals.count}</strong> cans weighed ·{' '}
                <strong>{honeyTotals.netKg.toLocaleString('en-IN')} kg</strong> actual net
              </p>
              {honeyTotals.poEstimate > 0 ? (
                <p className="text-xs text-stone-500">
                  PO estimate {formatMoney(honeyTotals.poEstimate)} — farmer ledger adjusts to actual on GRN
                </p>
              ) : null}
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-500">Actual payable</p>
              <p className="font-bold text-emerald-900">{formatMoney(honeyTotals.amount)}</p>
            </div>
          </MfgCard>

          <MfgField label="Received date">
            <MfgInput
              type="date"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
            />
          </MfgField>

          <div className="flex gap-2">
            <MfgBtn variant="secondary" onClick={() => setWizardStep(1)}>Back</MfgBtn>
            <MfgBtn onClick={() => setWizardStep(3)} disabled={!canProceedHoney}>
              Complete GRN ({weighedCount}/{honeyCans.length})
            </MfgBtn>
          </div>
        </div>
      ) : null}

      {wizardStep === 2 && selectedPo && !isHoneyPo ? (
        <MfgCard className="space-y-4">
          <h2 className="font-bold">Packaging weighment — {selectedPo.poNo}</h2>
          {packLines.map((line, idx) => (
            <MfgCard key={line.tenantProductVariantId} padding="sm" className="bg-stone-50/80">
              <p className="font-semibold">{line.productName}</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MfgField label="Declared qty">
                  <MfgInput type="number" value={line.declaredQty} onChange={(e) => updatePackLine(idx, { declaredQty: e.target.value })} />
                </MfgField>
                <MfgField label="Accepted qty">
                  <MfgInput type="number" value={line.acceptedQty} onChange={(e) => updatePackLine(idx, { acceptedQty: e.target.value })} />
                </MfgField>
                <MfgField label="Rate">
                  <MfgInput type="number" value={line.rate} onChange={(e) => updatePackLine(idx, { rate: e.target.value })} />
                </MfgField>
              </div>
            </MfgCard>
          ))}
          <MfgField label="Received date">
            <MfgInput type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
          </MfgField>
          <div className="flex gap-2">
            <MfgBtn variant="secondary" onClick={() => setWizardStep(1)}>Back</MfgBtn>
            <MfgBtn onClick={() => setWizardStep(3)}>Review GRN</MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      {wizardStep === 3 && isHoneyPo ? (
        <MfgCard className="space-y-4">
          <MfgSectionHeader
            title="Complete honey GRN"
            hint={`${honeyCans.length} cans weighed — submit to quarantine & farmer ledger`}
          />
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-3 py-2">Material</th>
                  <th className="px-3 py-2">Net kg</th>
                  <th className="px-3 py-2">Rate/kg</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {honeyCans.map((c, i) => {
                  const net = effectiveNetKg(c);
                  const lineAmt = net * Number(c.ratePerKg);
                  const estAmt = c.poEstKg * Number(c.ratePerKg);
                  return (
                  <tr key={c.key} className="border-b border-stone-100">
                    <td className="px-3 py-2">{c.productName} <span className="text-stone-400">· can {i + 1}</span></td>
                    <td className="px-3 py-2 tabular-nums">
                      {net}
                      {c.poEstKg > 0 && Math.abs(net - c.poEstKg) > 0.01 ? (
                        <span className="block text-2xs text-amber-700">est {c.poEstKg} kg</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{c.ratePerKg}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(lineAmt)}
                      {c.poEstKg > 0 && Math.abs(lineAmt - estAmt) > 0.01 ? (
                        <span className="block text-2xs text-stone-400">est {formatMoney(estAmt)}</span>
                      ) : null}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
              <tfoot>
                {honeyTotals.poEstimate > 0 ? (
                  <tr className="border-t border-stone-200 text-stone-500">
                    <td colSpan={3} className="px-3 py-2 text-right text-xs">PO estimated (already on ledger at approve)</td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums">{formatMoney(honeyTotals.poEstimate)}</td>
                  </tr>
                ) : null}
                <tr>
                  <td colSpan={3} className="px-3 py-3 text-right font-medium text-stone-600">
                    Actual payable to farmer (weighment)
                  </td>
                  <td className="px-3 py-3 text-right font-bold text-emerald-900">{formatMoney(honeyTotals.amount)}</td>
                </tr>
                {honeyTotals.poEstimate > 0 && Math.abs(honeyTotals.delta) > 0.01 ? (
                  <tr>
                    <td colSpan={3} className="px-3 pb-3 text-right text-xs text-amber-800">
                      Ledger adjustment on GRN (not double-counted)
                    </td>
                    <td className="px-3 pb-3 text-right text-xs font-semibold text-amber-900 tabular-nums">
                      {honeyTotals.delta >= 0 ? '+' : ''}{formatMoney(honeyTotals.delta)}
                    </td>
                  </tr>
                ) : null}
              </tfoot>
            </table>
          </MfgResponsiveTable>
          <div className="flex gap-2">
            <MfgBtn variant="secondary" onClick={() => setWizardStep(2)}>Back</MfgBtn>
            <MfgBtn onClick={() => createHoneyGrn.mutate()} disabled={createHoneyGrn.isPending || !canProceedHoney}>
              Complete GRN → quarantine
            </MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      {wizardStep === 3 && !isHoneyPo ? (
        <MfgGuidedPanel
          step={3}
          title="Create packaging GRN"
          description="Post packaging materials into inventory from this purchase order."
          footer={
            <div className="flex gap-2">
              <MfgBtn variant="secondary" onClick={() => setWizardStep(2)}>Back</MfgBtn>
              <MfgBtn onClick={() => createPackGrn.mutate()} disabled={createPackGrn.isPending}>Create GRN</MfgBtn>
            </div>
          }
        >
          <ul className="text-sm space-y-1">
            {packLines.map((l) => (
              <li key={l.tenantProductVariantId} className="flex justify-between">
                <span>{l.productName}</span>
                <span className="font-mono">Accept {l.acceptedQty}</span>
              </li>
            ))}
          </ul>
        </MfgGuidedPanel>
      ) : null}

      {wizardStep === 4 && isHoneyPo && receiveResult ? (
        <div className="space-y-4">
          <MfgCard className="border-emerald-200 bg-emerald-50/40 text-center py-6">
            <p className="font-bold text-emerald-900 text-lg">GRN {receiveResult.grnNo} received</p>
            <p className="text-sm text-emerald-800 mt-2">
              {receiveResult.cans.length} cans in quarantine · Farmer ledger set to actual weighment{' '}
              {formatMoney(receiveResult.totalAmount)}
              {selectedPo?.totalAmount ? (
                <span className="block text-xs text-emerald-700/80 mt-1">
                  (PO estimate {formatMoney(selectedPo.totalAmount)} was netted — not added twice)
                </span>
              ) : null}
            </p>
            <Link href="/manufacturing/ledger" className="text-xs text-emerald-700 underline mt-1 inline-block">
              View partner ledger
            </Link>
          </MfgCard>

          <MfgCard className="space-y-3">
            <MfgSectionHeader title="Receive stickers" hint="EAN-13 — reprint anytime from Recent GRNs below" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {receiveResult.cans.map((c) => (
                <div key={c.canNo} className="rounded-2xl border border-stone-200 bg-white p-3 space-y-2">
                  <HoneyCanSticker
                    code={c.barcode}
                    className="rounded-xl border-2 border-dashed border-emerald-300"
                  />
                  <div className="flex gap-2">
                    <MfgBtn
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => window.print()}
                    >
                      <Printer size={14} /> Reprint
                    </MfgBtn>
                  </div>
                  <p className="text-center text-2xs font-mono text-stone-500">{c.canNo}</p>
                </div>
              ))}
            </div>
          </MfgCard>

          <Link href="/manufacturing/quality">
            <MfgBtn size="lg">Next: QC by can number →</MfgBtn>
          </Link>
        </div>
      ) : null}

      {wizardStep === 4 && !isHoneyPo ? (
        <MfgGuidedPanel
          step={4}
          title="Post GRN → quarantine"
          description="Posting creates traceable lots in QUARANTINE."
          footer={
            <MfgBtn
              onClick={() => {
                const draft = grns.find((g) => g.status === 'DRAFT');
                if (draft) postGrn.mutate(draft.id);
              }}
              disabled={postGrn.isPending}
            >
              Post GRN now
            </MfgBtn>
          }
        />
      ) : null}

      {wizardStep === 5 && !isHoneyPo ? (
        <MfgCard className="border-emerald-200 bg-emerald-50/40 text-center py-8">
          <p className="font-bold text-emerald-800 text-lg">Material in quarantine</p>
          <Link href="/manufacturing/quality" className="mt-4 inline-block">
            <MfgBtn>Go to quality</MfgBtn>
          </Link>
        </MfgCard>
      ) : null}

      {grns.length > 0 ? (
        <ReceivingGrnHistory
          grns={grns}
          onPostGrn={(id) => postGrn.mutate(id)}
          postingId={postGrn.isPending ? 'pending' : null}
        />
      ) : null}
    </div>
  );
}
