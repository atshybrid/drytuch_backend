'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { HoneyTank } from '@/components/manufacturing/honey-tank';
import { HoneyBarcodeScanner } from '@/components/manufacturing/honey-barcode-scanner';
import {
  HoneyTankLotSticker,
  TANK_LOT_PRINT_STYLE,
  printTankLotSticker,
  type TankLotStickerData,
} from '@/components/manufacturing/honey-tank-lot-sticker';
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
  MfgStatusChip,
  MfgProgressBar,
} from '@/components/manufacturing/manufacturing-ui';

type Can = {
  id: string;
  canNo: string;
  barcode: string;
  honeyTypeName: string | null;
  netWeightKg: number;
  ratePerKg: number | null;
  tenantBrandName?: string | null;
};

type TankLot = {
  lotNo: string;
  status?: string;
};

function fgOptionLabel(p: {
  name: string;
  code?: string;
  tenantBrandName?: string | null;
}) {
  const brand = p.tenantBrandName?.trim() || 'Plant / shared';
  const code = p.code ? ` (${p.code})` : '';
  return `${brand} — ${p.name}${code}`;
}

type Tank = {
  id: string;
  name: string;
  tankCode: string;
  warehouseName?: string | null;
  currentHoneyKg: number;
  capacityKg: number;
  remainingKg?: number;
  levelPercent: number;
  status: string;
  displayStatus?: string;
  displayLabel?: string;
  levelLabel?: string;
  canAcceptPour?: boolean;
  canPack?: boolean;
  activeLot?: TankLot & {
    linkedFinishedProductId?: string | null;
    linkedFinishedProductIds?: string[];
    sourceProductId?: string | null;
  } | null;
};

export default function ManufacturingProcessingPage() {
  const searchParams = useSearchParams();
  const tankParam = searchParams.get('tank') ?? '';
  const qc = useQueryClient();

  const [step, setStep] = useState(1);
  const [tankId, setTankId] = useState(tankParam);
  const [selectedCanId, setSelectedCanId] = useState('');
  const [barcode, setBarcode] = useState('');
  const [honeyKg, setHoneyKg] = useState('');
  const [moisture, setMoisture] = useState('');
  const [sugarBrick, setSugarBrick] = useState('');
  const [roomTemp, setRoomTemp] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [sealSticker, setSealSticker] = useState<TankLotStickerData | null>(null);
  const [linkedFinishedProductIds, setLinkedFinishedProductIds] = useState<string[]>([]);
  const [brandFilterId, setBrandFilterId] = useState('');

  const tanksQ = useQuery({ queryKey: ['mfg-tanks'], queryFn: manufacturingApi.tanks });
  const fgProductsQ = useQuery({
    queryKey: ['mfg-fg-products'],
    queryFn: () => manufacturingApi.products({ kind: 'FINISHED_GOOD' }),
  });
  const cansQ = useQuery({
    queryKey: ['mfg-process-cans', linkedFinishedProductIds, step, tankId],
    queryFn: () => manufacturingApi.processableCans(linkedFinishedProductIds),
    enabled: step === 2 && !!tankId,
  });
  const emptiedQ = useQuery({ queryKey: ['mfg-emptied-cans'], queryFn: manufacturingApi.emptiedCans });

  const tanks = (tanksQ.data?.tanks ?? []) as Tank[];
  const pourTanks = tanks.filter((t) => t.canAcceptPour);
  const emptyTanks = pourTanks.filter((t) => (t.displayStatus ?? t.status) === 'EMPTY' || t.levelPercent < 0.5);
  const fillingTanks = pourTanks.filter((t) => !emptyTanks.includes(t));
  const sealedTanks = tanks.filter((t) => t.canPack);
  const cans = (cansQ.data?.cans ?? []) as Can[];
  const emptied = (emptiedQ.data?.cans ?? []) as Can[];
  const selectedTank = tanks.find((t) => t.id === tankId);
  const selectedCan = cans.find((c) => c.id === selectedCanId);
  const fgProducts = (fgProductsQ.data?.products ?? []) as Array<{
    id: string;
    name: string;
    code?: string;
    tenantBrandId?: string | null;
    tenantBrandName?: string | null;
  }>;

  const fgByBrand = useMemo(() => {
    const groups = new Map<string, typeof fgProducts>();
    for (const p of fgProducts) {
      const key = p.tenantBrandId ?? '__plant__';
      const list = groups.get(key) ?? [];
      list.push(p);
      groups.set(key, list);
    }
    return [...groups.entries()].sort((a, b) => {
      const labelA = a[0] === '__plant__' ? 'Plant / shared' : fgProducts.find((p) => p.tenantBrandId === a[0])?.tenantBrandName ?? '';
      const labelB = b[0] === '__plant__' ? 'Plant / shared' : fgProducts.find((p) => p.tenantBrandId === b[0])?.tenantBrandName ?? '';
      return labelA.localeCompare(labelB);
    });
  }, [fgProducts]);

  const fgOptions = useMemo(() => {
    if (!brandFilterId) return fgProducts;
    if (brandFilterId === '__plant__') return fgProducts.filter((p) => !p.tenantBrandId);
    return fgProducts.filter((p) => p.tenantBrandId === brandFilterId);
  }, [fgProducts, brandFilterId]);

  const totalQcCans = cansQ.data?.totalAvailable ?? 0;
  const matchedQcCans = cansQ.data?.matchedCount ?? cans.length;
  const matchMode = (cansQ.data as { matchMode?: string } | undefined)?.matchMode;
  const lotLockedFgIds = useMemo(() => {
    const lot = selectedTank?.activeLot;
    if (!lot) return [];
    if (lot.linkedFinishedProductIds?.length) return lot.linkedFinishedProductIds;
    if (lot.linkedFinishedProductId) return [lot.linkedFinishedProductId];
    return [];
  }, [selectedTank?.activeLot]);
  const fgLinkLocked = lotLockedFgIds.length > 0 && (selectedTank?.currentHoneyKg ?? 0) > 0;

  const toggleLinkedFg = (productId: string) => {
    setLinkedFinishedProductIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      return next;
    });
    setSelectedCanId('');
    setBarcode('');
    setHoneyKg('');
  };

  useEffect(() => {
    if (lotLockedFgIds.length) setLinkedFinishedProductIds(lotLockedFgIds);
  }, [lotLockedFgIds.join(',')]);

  const remainingKg = selectedTank
    ? selectedTank.remainingKg ?? Math.max(0, selectedTank.capacityKg - selectedTank.currentHoneyKg)
    : 0;
  const pourKg = Number(honeyKg) || 0;
  const wouldOverflow = selectedTank && pourKg > 0 && pourKg > remainingKg + 0.01;

  useEffect(() => {
    if (!tankParam || tankId) return;
    const match = tanks.find((t) => t.id === tankParam || t.tankCode === tankParam);
    if (match?.canAcceptPour) setTankId(match.id);
  }, [tankParam, tankId, tanks]);

  const pour = useMutation({
    mutationFn: () =>
      manufacturingApi.pourCan({
        tankId,
        canId: selectedCanId || undefined,
        barcode: barcode.trim() || undefined,
        honeyKg: honeyKg ? Number(honeyKg) : undefined,
        linkedFinishedProductIds:
          linkedFinishedProductIds.length > 0 ? linkedFinishedProductIds : undefined,
      }),
    onSuccess: () => {
      toast.success('Can poured to tank — can marked EMPTY');
      setSelectedCanId('');
      setBarcode('');
      setHoneyKg('');
      qc.invalidateQueries({ queryKey: ['mfg-tanks'] });
      qc.invalidateQueries({ queryKey: ['mfg-process-cans'] });
      qc.invalidateQueries({ queryKey: ['mfg-emptied-cans'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Pour failed'),
  });

  const finalize = useMutation({
    mutationFn: () =>
      manufacturingApi.finalizeTankLot({
        tankId,
        moisturePct: Number(moisture),
        sugarBrickValue: Number(sugarBrick),
        roomTempC: Number(roomTemp),
        expiryDate: expiryDate || undefined,
      }),
    onSuccess: (res) => {
      const data = res as {
        tankLot?: {
          lotNo: string;
          totalKgSealed: number;
          moisturePct: number;
          sugarBrickValue: number;
          roomTempC: number;
          expiryDate?: string | null;
          sealedAt?: string | null;
        };
        tank?: Tank;
      };
      const lot = data.tankLot;
      const tank = data.tank ?? selectedTank;
      toast.success(`Lot ${lot?.lotNo ?? ''} sealed — print tank sticker · ready for packing`);
      if (lot && tank) {
        setSealSticker({
          lotNo: lot.lotNo,
          tankCode: tank.tankCode,
          tankName: tank.name,
          totalKg: lot.totalKgSealed,
          expiryDate: lot.expiryDate,
          moisturePct: lot.moisturePct,
          sugarBrickValue: lot.sugarBrickValue,
          roomTempC: lot.roomTempC,
          sealedAt: lot.sealedAt,
        });
      }
      setStep(1);
      setTankId('');
      setMoisture('');
      setSugarBrick('');
      setRoomTemp('');
      setExpiryDate('');
      qc.invalidateQueries({ queryKey: ['mfg-tanks'] });
      qc.invalidateQueries({ queryKey: ['mfg-tank-lots'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Finalize failed'),
  });

  const pickCan = (code: string) => {
    const norm = code.replace(/\s/g, '');
    const match = cans.find(
      (c) => c.barcode === norm || c.canNo === norm || c.barcode.replace(/\D/g, '') === norm.replace(/\D/g, ''),
    );
    if (match) {
      if (match.netWeightKg > remainingKg + 0.01) {
        toast.error(`Can is ${match.netWeightKg} kg — tank has only ${remainingKg.toFixed(1)} kg space left`);
        return;
      }
      setSelectedCanId(match.id);
      setBarcode(match.barcode);
      setHoneyKg(String(match.netWeightKg));
      toast.success(`Can ${match.canNo} selected`);
    } else {
      toast.error('Can not in processable list');
    }
  };

  const handlePour = () => {
    if (wouldOverflow) {
      toast.error(`Max ${remainingKg.toFixed(1)} kg can fit — reduce pour amount`);
      return;
    }
    pour.mutate();
  };

  const fillsSummary = useMemo(
    () => ({ available: cans.length, emptied: emptied.length }),
    [cans.length, emptied.length],
  );

  const activeLotNo = selectedTank?.activeLot?.lotNo;
  const isFillingSession = step === 2 && selectedTank && selectedTank.currentHoneyKg > 0;

  return (
    <div className="space-y-6">
      <style>{TANK_LOT_PRINT_STYLE}</style>

      <MfgPageHeader
        eyebrow="Make"
        title="Can → tank processing"
        subtitle="Register tank (warehouse) → select empty tank → pour QC cans (max capacity kg) → seal lot + sticker → packing FG"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Processing' },
        ]}
      />

      <MfgDocumentChain
        links={[
          { label: 'Tanks', href: '/manufacturing/tanks' },
          { label: 'QC', href: '/manufacturing/quality' },
          { label: 'Processing', active: true },
          { label: 'Packing FG', href: '/manufacturing/packing' },
        ]}
      />

      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        {[
          { n: 1, label: 'Select tank' },
          { n: 2, label: 'Fill cans' },
          { n: 3, label: 'Seal lot (generate TL#)' },
        ].map(({ n, label }) => (
          <span
            key={label}
            className={`rounded-full px-3 py-1 ${step === n ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-500'}`}
          >
            {n}. {label}
          </span>
        ))}
      </div>

      {step === 1 ? (
        <MfgGuidedPanel
          step={2}
          title="Select empty / filling tank"
          description="Only Empty or Filling tanks accept cans. Sealed lots go to Packing & FG."
          footer={
            pourTanks.length === 0 ? (
              <Link href="/manufacturing/tanks">
                <MfgBtn>Register a tank first</MfgBtn>
              </Link>
            ) : null
          }
        >
          {emptyTanks.length > 0 ? (
            <div className="mb-4 space-y-2">
              <p className="text-xs font-bold uppercase text-emerald-800">Ready — empty tanks</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {emptyTanks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTankId(t.id)}
                    className={`rounded-xl border px-3 py-3 text-left text-sm mfg-transition ${
                      tankId === t.id
                        ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-600/20'
                        : 'border-stone-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <p className="font-mono font-bold text-emerald-900">{t.tankCode}</p>
                    <p className="text-xs text-stone-600">{t.name}</p>
                    {t.warehouseName ? <p className="text-2xs text-stone-500">{t.warehouseName}</p> : null}
                    <p className="text-xs text-emerald-700 mt-1">0 kg · {t.capacityKg} kg capacity</p>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {fillingTanks.length > 0 ? (
            <p className="text-xs font-bold uppercase text-stone-500 mb-2">Filling — continue pour</p>
          ) : null}

          <MfgField label="Tank ID">
            <MfgSelect value={tankId} onChange={(e) => setTankId(e.target.value)}>
              <option value="">Select registered tank…</option>
              {pourTanks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tankCode} — {t.name}
                  {t.warehouseName ? ` · ${t.warehouseName}` : ''}
                  · {t.levelLabel ?? `${t.levelPercent}%`}
                  · {t.displayStatus}
                </option>
              ))}
            </MfgSelect>
          </MfgField>

          {sealedTanks.length > 0 ? (
            <div className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 text-xs text-blue-900">
              <p className="font-semibold mb-1">Sealed — pack to FG (no more pours)</p>
              {sealedTanks.map((t) => (
                <p key={t.id}>
                  {t.tankCode}: {t.activeLot?.lotNo ?? 'lot'} ·{' '}
                  <Link href="/manufacturing/packing" className="underline">Packing →</Link>
                </p>
              ))}
            </div>
          ) : null}

          {selectedTank ? (
            <div className="mt-4 max-w-sm mx-auto space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-mono font-bold text-emerald-900">{selectedTank.tankCode}</span>
                <MfgStatusChip status={selectedTank.displayStatus ?? selectedTank.status} />
              </div>
              <p className="text-xs text-stone-500 text-center">
                {remainingKg.toLocaleString('en-IN')} kg free of {selectedTank.capacityKg} kg
              </p>
              <MfgProgressBar pct={selectedTank.levelPercent} label={selectedTank.levelLabel ?? 'Level'} />
              <HoneyTank
                levelPercent={selectedTank.levelPercent}
                tankName={selectedTank.name}
                capacityKg={selectedTank.capacityKg}
                currentKg={selectedTank.currentHoneyKg}
                readOnly
                compact
              />
            </div>
          ) : null}

          <MfgBtn className="mt-4" disabled={!tankId || !selectedTank?.canAcceptPour} onClick={() => setStep(2)}>
            Continue — pour cans into {selectedTank?.tankCode ?? 'tank'}
          </MfgBtn>
          <p className="text-xs text-stone-500 mt-2">
            <Link href="/manufacturing/tanks" className="text-emerald-700 underline">Manage tanks</Link>
          </p>
        </MfgGuidedPanel>
      ) : null}

      {step === 2 && selectedTank ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <MfgCard className="space-y-4">
            <MfgSectionHeader
              title="Pour can to tank"
              hint={
                linkedFinishedProductIds.length
                  ? `${cansQ.data?.matchedCount ?? matchedQcCans} matching cans · max ${remainingKg.toFixed(1)} kg more`
                  : `${totalQcCans} QC-passed cans available · select FG(s) or leave none for all brands`
              }
            />
            <MfgField label="Brand (filter FG & cans)" hint="Pick child brand or plant shared SKUs">
              <MfgSelect
                value={brandFilterId}
                onChange={(e) => {
                  setBrandFilterId(e.target.value);
                  if (!fgLinkLocked) setLinkedFinishedProductIds([]);
                  setSelectedCanId('');
                  setBarcode('');
                  setHoneyKg('');
                }}
                disabled={fgLinkLocked}
              >
                <option value="">All brands</option>
                {fgByBrand.map(([brandId, items]) => {
                  const label =
                    brandId === '__plant__'
                      ? 'Plant / shared (no brand)'
                      : items[0]?.tenantBrandName ?? 'Brand';
                  return (
                    <option key={brandId} value={brandId}>
                      {label}
                    </option>
                  );
                })}
              </MfgSelect>
            </MfgField>
            <MfgField
              label="Finished goods (multi-select, optional)"
              hint="Tick all Wild Honey SKUs (per brand) for this tank — or none for every brand on Packing"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-2xs text-stone-600">
                  {linkedFinishedProductIds.length
                    ? `${linkedFinishedProductIds.length} FG selected`
                    : 'None selected = shared tank (all brands)'}
                </span>
                {!fgLinkLocked ? (
                  <button
                    type="button"
                    className="text-2xs font-semibold text-emerald-800 underline"
                    onClick={() => setLinkedFinishedProductIds([])}
                  >
                    Clear all
                  </button>
                ) : null}
              </div>
              <div
                className="max-h-52 overflow-y-auto rounded-xl border border-stone-200 bg-white divide-y divide-stone-100"
                aria-disabled={fgLinkLocked}
              >
                {(brandFilterId ? fgOptions : fgProducts).map((p) => {
                  const checked = linkedFinishedProductIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex cursor-pointer items-start gap-2 px-3 py-2 text-sm hover:bg-stone-50 ${fgLinkLocked ? 'opacity-70 pointer-events-none' : ''}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        disabled={fgLinkLocked}
                        onChange={() => toggleLinkedFg(p.id)}
                      />
                      <span>{fgOptionLabel(p)}</span>
                    </label>
                  );
                })}
              </div>
            </MfgField>
            {linkedFinishedProductIds.length > 0 ? (
              <p className="text-2xs text-emerald-800 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2">
                Tank lot will pack:{' '}
                <strong>
                  {linkedFinishedProductIds
                    .map((id) => fgOptionLabel(fgProducts.find((p) => p.id === id) ?? { name: id }))
                    .join(' · ')}
                </strong>
                . QC cans must match <em>any</em> selected BOM. On Packing, only these FG recipes are offered
                {linkedFinishedProductIds.length > 1 ? ' (multi-brand Wild Honey)' : ''}.
                {fgLinkLocked ? ' Links locked for this fill session.' : null}
              </p>
            ) : (
              <p className="text-2xs text-stone-700 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2">
                <strong>No FG selected:</strong> fully shared tank — seal then on{' '}
                <Link href="/manufacturing/packing" className="font-semibold text-emerald-800 underline">Packing</Link>{' '}
                use <strong>Shared (multi-brand)</strong> for any brand label.
                <br />
                <strong>Wild Honey on several brands:</strong> tick each brand&apos;s FG row above (same name, different brand prefix).
              </p>
            )}
            {isFillingSession ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-950 space-y-1">
                <p className="font-bold">Filling in progress — {selectedTank.currentHoneyKg} kg in tank</p>
                <p>Lot number is generated only when you <strong>complete processing & seal</strong> (step 3).</p>
                {activeLotNo ? (
                  <p className="font-mono text-emerald-800">Already sealed lot: {activeLotNo}</p>
                ) : null}
              </div>
            ) : null}
            <div className="flex gap-2">
              <MfgInput
                className="flex-1 font-mono"
                placeholder="Scan EAN / can no"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && barcode && pickCan(barcode)}
              />
              <HoneyBarcodeScanner onScan={pickCan} />
            </div>
            <MfgField label="Or pick from list">
              <MfgSelect
                value={selectedCanId}
                disabled={cansQ.isLoading}
                onChange={(e) => {
                  setSelectedCanId(e.target.value);
                  const c = cans.find((x) => x.id === e.target.value);
                  if (c) {
                    setBarcode(c.barcode);
                    setHoneyKg(String(c.netWeightKg));
                  }
                }}
              >
                <option value="">
                  {cansQ.isLoading
                    ? 'Loading QC-passed cans…'
                    : cans.length === 0
                      ? 'No cans in pool — see note below'
                      : linkedFinishedProductIds.length
                        ? `Pick can (${matchedQcCans} matching)…`
                        : `Pick can (${totalQcCans} QC-passed)…`}
                </option>
                {cans
                  .filter((c) => c.netWeightKg <= remainingKg + 0.01)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.canNo} · {c.honeyTypeName ?? 'Honey'}
                      {c.tenantBrandName ? ` · ${c.tenantBrandName}` : ''} · {c.netWeightKg} kg
                    </option>
                  ))}
              </MfgSelect>
              {linkedFinishedProductIds.length > 0 && !cansQ.isLoading && cans.length === 0 ? (
                <p className="text-2xs text-amber-800 mt-1 rounded-lg bg-amber-50 border border-amber-100 px-2 py-1.5">
                  No cans match selected FG ({linkedFinishedProductIds.length}).
                  {totalQcCans > 0
                    ? ` ${totalQcCans} QC-passed in pool — check `
                    : ' No QC-passed cans — go to '}
                  <Link href="/manufacturing/quality" className="underline font-medium">Quality</Link>
                  {totalQcCans > 0 ? (
                    <>
                      {' '}or{' '}
                      <Link href="/manufacturing/boms" className="underline font-medium">BOM raw honey</Link> link.
                    </>
                  ) : (
                    ' to release cans first.'
                  )}
                </p>
              ) : null}
              {matchMode === 'no_bom_fallback' ? (
                <p className="text-2xs text-blue-800 mt-1">
                  No BOM for this FG — showing all QC-passed cans. Add BOM raw honey link for strict matching.
                </p>
              ) : null}
              {cans.some((c) => c.netWeightKg > remainingKg + 0.01) ? (
                <p className="text-2xs text-amber-700 mt-1">
                  Cans heavier than {remainingKg.toFixed(1)} kg hidden — tank full or pick another tank
                </p>
              ) : null}
            </MfgField>
            <MfgField label="Honey kg poured (default = can net)">
              <MfgInput type="number" step="0.01" value={honeyKg} onChange={(e) => setHoneyKg(e.target.value)} />
              {wouldOverflow ? (
                <p className="text-2xs text-red-600 mt-1 font-semibold">
                  Exceeds tank — max {remainingKg.toFixed(1)} kg remaining
                </p>
              ) : null}
            </MfgField>
            {selectedCan ? (
              <p className="text-sm text-stone-600">
                Cost: ₹{((Number(honeyKg) || 0) * (selectedCan.ratePerKg ?? 0)).toLocaleString('en-IN')} @ ₹
                {selectedCan.ratePerKg}/kg
              </p>
            ) : null}
            <MfgBtn
              onClick={handlePour}
              disabled={
                (!selectedCanId && !barcode) ||
                pour.isPending ||
                wouldOverflow ||
                pourKg <= 0
              }
            >
              Pour to tank · mark can EMPTY
            </MfgBtn>
            <div className="flex flex-col gap-2 sm:flex-row">
              <MfgBtn variant="secondary" onClick={() => setStep(1)}>Change tank</MfgBtn>
              <MfgBtn
                onClick={() => setStep(3)}
                disabled={selectedTank.currentHoneyKg <= 0}
                className="flex-1"
              >
                Complete processing → Seal tank lot
              </MfgBtn>
            </div>
          </MfgCard>

          <HoneyTank
            levelPercent={selectedTank.levelPercent}
            tankName={`${selectedTank.tankCode} · ${selectedTank.name}`}
            capacityKg={selectedTank.capacityKg}
            currentKg={selectedTank.currentHoneyKg}
            readOnly
          />
        </div>
      ) : null}

      {step === 3 && selectedTank ? (
        <MfgCard className="space-y-4 max-w-lg border-emerald-200">
          <MfgSectionHeader
            title="Complete processing — seal tank"
            hint="Lot number generated here · only sealed lots appear in Packing"
          />
          <div className="rounded-xl bg-stone-50 border border-stone-200 px-4 py-3 space-y-1">
            <p className="text-xs uppercase font-bold text-stone-500">Lot number</p>
            <p className="font-mono text-lg font-bold text-stone-400">
              {activeLotNo ?? 'Auto-generated on seal (e.g. TL-2026-0001)'}
            </p>
            <p className="text-sm text-stone-600">
              Tank <strong>{selectedTank.tankCode}</strong> · {selectedTank.currentHoneyKg} kg honey to seal
            </p>
          </div>
          <MfgField label="Expiry date">
            <MfgInput type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
          </MfgField>
          <div className="grid gap-3 sm:grid-cols-3">
            <MfgField label="Moisture %">
              <MfgInput type="number" step="0.1" value={moisture} onChange={(e) => setMoisture(e.target.value)} />
            </MfgField>
            <MfgField label="Sugar brick">
              <MfgInput type="number" step="0.1" value={sugarBrick} onChange={(e) => setSugarBrick(e.target.value)} />
            </MfgField>
            <MfgField label="Room °C">
              <MfgInput type="number" step="0.1" value={roomTemp} onChange={(e) => setRoomTemp(e.target.value)} />
            </MfgField>
          </div>
          <div className="flex gap-2">
            <MfgBtn variant="secondary" onClick={() => setStep(2)}>Back</MfgBtn>
            <MfgBtn
              onClick={() => finalize.mutate()}
              disabled={!moisture || !sugarBrick || !roomTemp || !expiryDate || finalize.isPending}
            >
              Seal complete · generate lot · print sticker
            </MfgBtn>
          </div>
          <p className="text-xs text-stone-500">
            After seal complete, this lot only will show in{' '}
            <Link href="/manufacturing/packing" className="text-emerald-700 underline font-semibold">
              Packing & FG
            </Link>
            .
          </p>
        </MfgCard>
      ) : null}

      {sealSticker ? (
        <MfgCard className="border-amber-300 bg-amber-50/40">
          <MfgSectionHeader title="Tank lot sticker" hint="Affix on tank · then go to packing" />
          <HoneyTankLotSticker id="honey-tank-lot-sticker" data={sealSticker} />
          <div className="flex flex-wrap gap-2 mt-3">
            <MfgBtn variant="secondary" size="sm" onClick={() => printTankLotSticker('honey-tank-lot-sticker')}>
              Print tank sticker
            </MfgBtn>
            <Link href="/manufacturing/packing">
              <MfgBtn size="sm">Packing & FG →</MfgBtn>
            </Link>
            <MfgBtn size="sm" variant="secondary" onClick={() => setSealSticker(null)}>Dismiss</MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      {emptied.length > 0 ? (
        <MfgCard padding="sm">
          <MfgSectionHeader title="Emptied cans (processed)" hint="Separate from raw QC list — cannot select again" />
          <p className="text-xs text-stone-500 font-mono">
            {emptied.slice(0, 8).map((c) => c.canNo).join(' · ')}
            {emptied.length > 8 ? ` · +${emptied.length - 8} more` : ''}
          </p>
        </MfgCard>
      ) : null}
    </div>
  );
}
