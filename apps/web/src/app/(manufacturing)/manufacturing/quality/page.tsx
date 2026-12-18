'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Search } from 'lucide-react';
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
  MfgStatusChip,
  MfgEmpty,
  MfgSectionHeader,
  MfgTabs,
} from '@/components/manufacturing/manufacturing-ui';
import { HoneyBarcodeScanner } from '@/components/manufacturing/honey-barcode-scanner';
import { QcCompletedRegistry, type QcCompletedCan } from '@/components/manufacturing/qc-completed-registry';
import {
  HoneyQcCertificate,
  QC_CERTIFICATE_PRINT_STYLE,
  printQcCertificate,
  type QcCertificateData,
} from '@/components/manufacturing/honey-qc-certificate';

type HoneyCan = {
  id: string;
  canNo: string;
  barcode: string;
  grnId?: string | null;
  honeyTypeName: string | null;
  netWeightKg: number;
  moisturePct: number | null;
  sugarBrickValue: number | null;
  roomTempC: number | null;
  status: string;
  qcAt?: string | null;
};

const QC_TABS = [
  { id: 'first', label: 'Pending QC' },
  { id: 'complete', label: 'QC complete' },
  { id: 'update', label: 'Update readings' },
];

function normalizeScanCode(raw: string) {
  return raw.replace(/\s/g, '').trim();
}

function digitsOnly(raw: string) {
  return raw.replace(/\D/g, '');
}

function canMatchesScan(can: HoneyCan, code: string) {
  const norm = normalizeScanCode(code);
  const digits = digitsOnly(norm);
  const canBarcode = digitsOnly(can.barcode);
  if (digits && canBarcode && digits === canBarcode) return true;
  if (norm && can.barcode === norm) return true;
  if (norm && can.canNo.toLowerCase() === norm.toLowerCase()) return true;
  return false;
}

export default function ManufacturingQualityPage() {
  const qcClient = useQueryClient();
  const [tab, setTab] = useState('first');
  const [poFilter, setPoFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [moisturePct, setMoisturePct] = useState('');
  const [sugarBrick, setSugarBrick] = useState('');
  const [roomTemp, setRoomTemp] = useState('');
  const [notes, setNotes] = useState('');
  const [qcSticker, setQcSticker] = useState<QcCertificateData | null>(null);

  const pendingQ = useQuery({
    queryKey: ['mfg-honey-cans-quarantine'],
    queryFn: () => manufacturingApi.honeyCans('QUARANTINE'),
  });

  const passedQ = useQuery({
    queryKey: ['mfg-honey-cans-available'],
    queryFn: () => manufacturingApi.honeyCans('AVAILABLE'),
  });

  const poQ = useQuery({ queryKey: ['mfg-po'], queryFn: manufacturingApi.purchaseOrders });
  const grnsQ = useQuery({ queryKey: ['mfg-grns'], queryFn: manufacturingApi.grns });

  const grnToPo = useMemo(() => {
    const grns = (grnsQ.data?.grns ?? []) as Array<{ id: string; purchaseOrderId?: string | null }>;
    const orders = (poQ.data?.purchaseOrders ?? []) as Array<{ id: string; poNo: string }>;
    const poMap = new Map(orders.map((o) => [o.id, o.poNo]));
    const map = new Map<string, string>();
    for (const g of grns) {
      if (g.purchaseOrderId) map.set(g.id, poMap.get(g.purchaseOrderId) ?? g.purchaseOrderId);
    }
    return map;
  }, [grnsQ.data, poQ.data]);

  const poOptions = useMemo(() => Array.from(new Set(grnToPo.values())).sort(), [grnToPo]);

  const pending = (pendingQ.data?.cans ?? []) as HoneyCan[];
  const passed = ((passedQ.data?.cans ?? []) as HoneyCan[]).filter((c) => c.qcAt);
  const isCompleteTab = tab === 'complete';
  const isUpdateMode = tab === 'update';
  const list = isCompleteTab ? [] : isUpdateMode ? passed : pending;

  const qcTabs = useMemo(
    () =>
      QC_TABS.map((t) => {
        if (t.id === 'complete') return { ...t, label: `QC complete (${passed.length})` };
        if (t.id === 'first') return { ...t, label: `Pending QC (${pending.length})` };
        return t;
      }),
    [passed.length, pending.length],
  );

  const filtered = useMemo(() => {
    const seen = new Set<string>();
    let rows = list.filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
    if (poFilter) {
      rows = rows.filter((c) => (c.grnId ? grnToPo.get(c.grnId) : '') === poFilter);
    }
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (c) =>
        c.canNo.toLowerCase().includes(q) ||
        c.barcode.toLowerCase().includes(q) ||
        (c.honeyTypeName ?? '').toLowerCase().includes(q),
    );
  }, [list, search, poFilter, grnToPo]);

  const selected = list.find((c) => c.id === selectedId);

  useEffect(() => {
    if (tab === 'complete') return;
    setMoisturePct('');
    setSugarBrick('');
    setRoomTemp('');
    setNotes('');
    setQcSticker(null);
  }, [tab]);

  const handleTabChange = useCallback((newTab: string) => {
    setTab(newTab);
    setSelectedId('');
    setSearch('');
    setPoFilter('');
  }, []);

  useEffect(() => {
    if (!selected || !isUpdateMode) return;
    setMoisturePct(selected.moisturePct != null ? String(selected.moisturePct) : '');
    setSugarBrick(selected.sugarBrickValue != null ? String(selected.sugarBrickValue) : '');
    setRoomTemp(selected.roomTempC != null ? String(selected.roomTempC) : '');
  }, [selected, isUpdateMode]);

  const handleBarcodeScan = useCallback(
    (code: string) => {
      const norm = normalizeScanCode(code);
      if (!norm) return;

      const match = list.find((c) => canMatchesScan(c, norm));
      if (!match) {
        toast.error(`No can in this list for: ${norm}`);
        setSearch(norm);
        setSelectedId('');
        return;
      }

      if (poFilter && match.grnId && grnToPo.get(match.grnId) !== poFilter) {
        setPoFilter('');
      }

      setSearch(match.barcode);
      setSelectedId(match.id);
      toast.success(`Can selected · ${match.canNo}`);
    },
    [list, poFilter, grnToPo],
  );

  const invalidate = () => {
    qcClient.invalidateQueries({ queryKey: ['mfg-honey-cans'] });
    qcClient.invalidateQueries({ queryKey: ['mfg-honey-cans-quarantine'] });
    qcClient.invalidateQueries({ queryKey: ['mfg-honey-cans-available'] });
    qcClient.invalidateQueries({ queryKey: ['mfg-dashboard'] });
  };

  const qcPass = useMutation({
    mutationFn: () =>
      manufacturingApi.qcHoneyCan({
        canId: selectedId,
        decision: 'PASS',
        moisturePct: Number(moisturePct),
        sugarBrickValue: Number(sugarBrick),
        roomTempC: Number(roomTemp),
        notes: notes.trim() || undefined,
      }),
    onSuccess: (res) => {
      const data = res as { qcSticker?: Record<string, unknown> };
      toast.success(`First QC done — ${selected?.canNo} released to stock`);
      if (data.qcSticker) {
        setQcSticker(stickerToCert(data.qcSticker));
      }
      setSelectedId('');
      setMoisturePct('');
      setSugarBrick('');
      setRoomTemp('');
      setNotes('');
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'QC failed'),
  });

  const qcUpdate = useMutation({
    mutationFn: () =>
      manufacturingApi.updateHoneyCanQc(selectedId, {
        moisturePct: Number(moisturePct),
        sugarBrickValue: Number(sugarBrick),
        roomTempC: Number(roomTemp),
        notes: notes.trim() || undefined,
      }),
    onSuccess: (res) => {
      const data = res as { qcSticker?: Record<string, unknown> };
      toast.success(`Readings updated — ${selected?.canNo} (no second stock post)`);
      if (data.qcSticker) {
        setQcSticker(stickerToCert(data.qcSticker));
      }
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const readingsReady = Boolean(moisturePct && sugarBrick && roomTemp);

  const handleEditFromRegistry = useCallback((canId: string) => {
    setTab('update');
    setSelectedId(canId);
    const match = passed.find((c) => c.id === canId);
    if (match) setSearch(match.barcode);
  }, [passed]);

  return (
    <div className="space-y-6">
      <style>{QC_CERTIFICATE_PRINT_STYLE}</style>
      <MfgPageHeader
        eyebrow="Quality"
        title="Honey can QC"
        subtitle="One barcode = one can = first QC once only · later changes are update-only (no duplicate stock in)"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Quality release' },
        ]}
      />

      <MfgDocumentChain
        links={[
          { label: 'Receive', href: '/manufacturing/receiving' },
          { label: 'QC', active: true },
          { label: 'Can → tank', href: '/manufacturing/processing' },
        ]}
      />

      <MfgGuidedPanel
        step={4}
        title="Per-can QC by barcode"
        description="Scan can EAN barcode on mobile (camera) or type / gun-scan · first QC once only · later = update readings only"
      />

      <MfgTabs tabs={qcTabs} active={tab} onChange={handleTabChange} />

      {isCompleteTab ? (
        <div className="space-y-4">
          <MfgSectionHeader
            title="QC complete registry"
            hint="Reprint certificate or barcode anytime · tap Edit to revise readings"
          />
          <QcCompletedRegistry
            cans={passed as QcCompletedCan[]}
            poLabel={(grnId) => (grnId ? grnToPo.get(grnId) : undefined)}
            onEdit={handleEditFromRegistry}
          />
        </div>
      ) : list.length === 0 ? (
        <MfgEmpty
          title={isUpdateMode ? 'No QC-passed cans' : 'No cans in quarantine'}
          description={
            isUpdateMode
              ? 'Complete first-time QC on received cans first.'
              : 'Receive honey cans per PO — each gets a unique barcode.'
          }
          action={
            <Link href="/manufacturing/receiving">
              <MfgBtn>Go to receiving</MfgBtn>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <MfgCard className="lg:col-span-2 space-y-3">
            <MfgSectionHeader
              title={isUpdateMode ? 'QC passed — update only' : 'Awaiting first QC'}
              hint={`${filtered.length} can(s)${poFilter ? ` · ${poFilter}` : ''}`}
            />
            {poOptions.length > 0 ? (
              <MfgField label="Filter by PO">
                <select
                  className="block w-full min-h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm"
                  value={poFilter}
                  onChange={(e) => setPoFilter(e.target.value)}
                >
                  <option value="">All POs</option>
                  {poOptions.map((po) => (
                    <option key={po} value={po}>{po}</option>
                  ))}
                </select>
              </MfgField>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <MfgInput
                  className="pl-9"
                  placeholder="EAN / can no — or scan"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && search.trim()) {
                      handleBarcodeScan(search.trim());
                    }
                  }}
                />
              </div>
              <HoneyBarcodeScanner onScan={handleBarcodeScan} disabled={list.length === 0} />
            </div>
            <p className="text-2xs text-stone-500">
              Mobile: tap <strong>Scan</strong> and point at can sticker · USB scanner: focus box and scan
            </p>
            <div className="max-h-96 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl">
              {filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left px-3 py-2.5 text-sm mfg-transition hover:bg-emerald-50 ${
                    selectedId === c.id ? 'bg-emerald-100 border-l-4 border-emerald-700' : ''
                  }`}
                >
                  <p className="font-mono font-bold text-emerald-900">{c.canNo}</p>
                  <p className="text-xs text-stone-500 font-mono">{c.barcode}</p>
                  {c.grnId && grnToPo.get(c.grnId) ? (
                    <p className="text-2xs text-emerald-700">{grnToPo.get(c.grnId)}</p>
                  ) : null}
                  <p className="text-xs text-stone-600">{c.honeyTypeName} · {c.netWeightKg} kg</p>
                  {isUpdateMode && c.moisturePct != null ? (
                    <p className="text-2xs text-stone-400 mt-0.5">
                      Mo {c.moisturePct}% · Brick {c.sugarBrickValue} · {c.roomTempC}°C
                    </p>
                  ) : null}
                </button>
              ))}
            </div>
          </MfgCard>

          <MfgCard className="lg:col-span-3 space-y-4">
            <MfgSectionHeader
              title={isUpdateMode ? 'Revise QC readings' : 'First-time QC readings'}
              hint={
                isUpdateMode
                  ? 'Updates certificate only — stock already received on first pass'
                  : 'One-time per barcode — releases can to available stock'
              }
            />

            {selected ? (
              <MfgCard padding="sm" className="bg-emerald-50/50 border-emerald-200">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="text-xs uppercase text-emerald-700 font-bold">Barcode / can</p>
                    <p className="font-bold font-mono text-xl text-emerald-900">{selected.canNo}</p>
                    <p className="text-xs font-mono text-stone-500">{selected.barcode}</p>
                    <p className="text-sm text-stone-600 mt-1">
                      {selected.honeyTypeName} · {selected.netWeightKg} kg
                    </p>
                    {selected.qcAt ? (
                      <p className="text-xs text-amber-700 mt-1">
                        QC passed {new Date(selected.qcAt).toLocaleString('en-IN')} — update only
                      </p>
                    ) : null}
                  </div>
                  <MfgStatusChip status={selected.status} />
                </div>
              </MfgCard>
            ) : (
              <div className="text-center py-6 space-y-3">
                <p className="text-sm text-stone-500">Select or scan a can</p>
                <HoneyBarcodeScanner onScan={handleBarcodeScan} disabled={list.length === 0} />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <MfgField label="Moisture %">
                <MfgInput
                  type="number"
                  step="0.1"
                  value={moisturePct}
                  onChange={(e) => setMoisturePct(e.target.value)}
                  disabled={!selectedId}
                />
              </MfgField>
              <MfgField label="Sugar brick value">
                <MfgInput
                  type="number"
                  step="0.1"
                  value={sugarBrick}
                  onChange={(e) => setSugarBrick(e.target.value)}
                  disabled={!selectedId}
                />
              </MfgField>
              <MfgField label="Room temp °C">
                <MfgInput
                  type="number"
                  step="0.1"
                  value={roomTemp}
                  onChange={(e) => setRoomTemp(e.target.value)}
                  disabled={!selectedId}
                />
              </MfgField>
            </div>

            <MfgField label="Notes (optional)">
              <MfgInput value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!selectedId} />
            </MfgField>

            {isUpdateMode ? (
              <MfgBtn
                size="lg"
                variant="secondary"
                disabled={!selectedId || !readingsReady || qcUpdate.isPending}
                onClick={() => qcUpdate.mutate()}
              >
                Save updated readings · reprint certificate
              </MfgBtn>
            ) : (
              <MfgBtn
                size="lg"
                disabled={!selectedId || !readingsReady || qcPass.isPending}
                onClick={() => qcPass.mutate()}
              >
                First QC pass · stock in · print certificate
              </MfgBtn>
            )}
          </MfgCard>
        </div>
      )}

      {qcSticker ? (
        <MfgCard className="border-emerald-300 bg-emerald-50/40">
          <MfgSectionHeader
            title="QC certificate sticker"
            hint={qcSticker.status ?? 'QC PASSED'}
          />
          <HoneyQcCertificate id="honey-qc-certificate" data={qcSticker} />
          <div className="flex flex-wrap gap-2 mt-3">
            <MfgBtn variant="secondary" size="sm" onClick={() => printQcCertificate('honey-qc-certificate')}>
              Print certificate
            </MfgBtn>
            <MfgBtn size="sm" onClick={() => setQcSticker(null)}>Dismiss</MfgBtn>
          </div>
        </MfgCard>
      ) : null}
    </div>
  );
}

function stickerToCert(raw: Record<string, unknown>): QcCertificateData {
  return {
    canNo: String(raw.canNo ?? ''),
    barcode: String(raw.barcode ?? ''),
    honeyType: raw.honeyType != null ? String(raw.honeyType) : null,
    netWeightKg: raw.netWeightKg != null ? Number(raw.netWeightKg) : undefined,
    moisturePct: raw.moisturePct != null ? Number(raw.moisturePct) : '—',
    sugarBrickValue: raw.sugarBrickValue != null ? Number(raw.sugarBrickValue) : '—',
    roomTempC: raw.roomTempC != null ? Number(raw.roomTempC) : '—',
    qcDate: raw.qcDate != null ? String(raw.qcDate) : undefined,
    updatedAt: raw.updatedAt != null ? String(raw.updatedAt) : undefined,
    status: raw.status != null ? String(raw.status) : 'QC PASSED',
  };
}
