'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatFgBatchNoDisplay } from '@/features/manufacturing/fg-batch-label';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgField,
  MfgGuidedPanel,
  MfgInlineError,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import {
  GenealogyTimeline,
  type GenealogyData,
} from '@/features/manufacturing/trace/genealogy-timeline';

type TraceMode = 'batch' | 'raw_lot' | 'tank_lot';

export default function ManufacturingTracePage() {
  const searchParams = useSearchParams();
  const lotParam = searchParams.get('lot');
  const batchParam = searchParams.get('batch');
  const tankParam = searchParams.get('tankLot');

  const [mode, setMode] = useState<TraceMode>(batchParam ? 'batch' : tankParam ? 'tank_lot' : 'raw_lot');
  const [rawLotId, setRawLotId] = useState(lotParam ?? '');
  const [batchId, setBatchId] = useState(batchParam ?? '');
  const [tankLotId, setTankLotId] = useState(tankParam ?? '');

  useEffect(() => {
    if (lotParam) {
      setRawLotId(lotParam);
      setMode('raw_lot');
    }
  }, [lotParam]);

  useEffect(() => {
    if (batchParam) {
      setBatchId(batchParam);
      setMode('batch');
    }
  }, [batchParam]);

  const lotsQ = useQuery({ queryKey: ['mfg-lots-all'], queryFn: () => manufacturingApi.rawLots() });
  const batchesQ = useQuery({
    queryKey: ['mfg-batches'],
    queryFn: () => manufacturingApi.productionBatches(),
  });
  const tankLotsQ = useQuery({
    queryKey: ['mfg-tank-lots-trace'],
    queryFn: () => manufacturingApi.tankLots(),
  });

  const genealogyQ = useQuery({
    queryKey: ['mfg-genealogy', mode, batchId, rawLotId, tankLotId],
    queryFn: () => {
      if (mode === 'batch') return manufacturingApi.batchGenealogy({ batchId });
      if (mode === 'tank_lot') return manufacturingApi.batchGenealogy({ tankLotId });
      return manufacturingApi.batchGenealogy({ rawLotId });
    },
    enabled:
      (mode === 'batch' && batchId.length > 10) ||
      (mode === 'raw_lot' && rawLotId.length > 10) ||
      (mode === 'tank_lot' && tankLotId.length > 10),
  });

  const lots = (lotsQ.data?.lots ?? []) as Array<{ id: string; lotNo: string; product?: { name: string } }>;
  const batches = (batchesQ.data?.batches ?? []) as Array<{
    id: string;
    batchNo: string;
    quantityProduced: number;
    product?: { name: string };
  }>;
  const tankLots = (tankLotsQ.data?.lots ?? []) as Array<{
    id: string;
    lotNo: string | null;
    status: string;
    qtyRemainingKg?: number;
    tank?: { name: string; tankCode: string };
  }>;

  const genealogy = genealogyQ.data as GenealogyData | undefined;
  const hasSelection =
    mode === 'batch'
      ? batchId.length > 10
      : mode === 'tank_lot'
        ? tankLotId.length > 10
        : rawLotId.length > 10;
  const isEmpty = hasSelection && !genealogyQ.isFetching && (genealogy?.steps?.length ?? 0) === 0;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Traceability"
        title="Batch genealogy"
        subtitle="Full chain: farmer GRN → honey can → tank → packing → FG batch → sales dispatch"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Genealogy' },
        ]}
      />

      <MfgDocumentChain
        links={[
          { label: 'Raw lots', href: '/manufacturing/lots' },
          { label: 'Can → tank', href: '/manufacturing/processing' },
          { label: 'Packing', href: '/manufacturing/packing' },
          { label: 'FG batches', href: '/manufacturing/batches' },
          { label: 'Genealogy', active: true },
        ]}
      />

      <MfgCard padding="sm" className="bg-stone-50/80 border-stone-200">
        <p className="text-xs text-stone-700 leading-relaxed">
          <strong>FG batch numbers</strong> use compact codes (e.g. A4H4N3A). Opening this page refreshes legacy
          batch labels automatically. Use <strong>tank lot</strong> if packing exists but FG batch list is still empty.
        </p>
      </MfgCard>

      <div className="flex flex-wrap gap-2">
        <MfgBtn
          variant={mode === 'batch' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setMode('batch')}
        >
          From FG batch (backward)
        </MfgBtn>
        <MfgBtn
          variant={mode === 'tank_lot' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setMode('tank_lot')}
        >
          From tank lot (TL)
        </MfgBtn>
        <MfgBtn
          variant={mode === 'raw_lot' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setMode('raw_lot')}
        >
          From raw lot (forward)
        </MfgBtn>
      </div>

      <MfgCard className="space-y-4">
        {mode === 'batch' ? (
          <MfgField
            label="Finished goods batch"
            hint={`${batches.length} batch(es) — legacy numbers are migrated on load`}
          >
            {batchesQ.isError ? (
              <MfgInlineError message="Could not load FG batches" onRetry={() => batchesQ.refetch()} />
            ) : (
              <MfgSelect value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">Select batch…</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {formatFgBatchNoDisplay(b.batchNo)} — {b.product?.name ?? 'FG'} ({b.quantityProduced} units)
                  </option>
                ))}
              </MfgSelect>
            )}
            {batches.length === 0 && !batchesQ.isLoading ? (
              <p className="mt-2 text-xs text-amber-800">
                No FG batches yet — complete a{' '}
                <Link href="/manufacturing/packing" className="underline">packing run</Link> or trace a{' '}
                <button type="button" className="underline font-semibold" onClick={() => setMode('tank_lot')}>
                  sealed tank lot
                </button>
                .
              </p>
            ) : null}
          </MfgField>
        ) : mode === 'tank_lot' ? (
          <MfgField label="Sealed / active tank lot" hint="TL-2026-#### from processing tanks">
            <MfgSelect value={tankLotId} onChange={(e) => setTankLotId(e.target.value)}>
              <option value="">Select tank lot…</option>
              {tankLots
                .filter((l) => l.lotNo)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotNo} — {l.tank?.tankCode ?? 'Tank'} {l.tank?.name ?? ''} (
                    {l.qtyRemainingKg ?? 0} kg · {l.status})
                  </option>
                ))}
            </MfgSelect>
          </MfgField>
        ) : (
          <MfgField label="Source raw lot" hint="Bulk GRN lot (optional — honey cans use tank path)">
            <MfgSelect value={rawLotId} onChange={(e) => setRawLotId(e.target.value)}>
              <option value="">Select lot…</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lotNo} — {l.product?.name}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
        )}

        {isEmpty ? (
          <MfgGuidedPanel
            step={1}
            title="No genealogy chain yet"
            description={
              mode === 'raw_lot'
                ? 'This lot has not been poured into a tank yet. Use Can → tank processing after QC pass.'
                : mode === 'tank_lot'
                  ? 'Pour cans into this tank and complete packing to link FG batches.'
                  : 'This batch has no linked honey or raw lot data yet.'
            }
            footer={
              <Link href="/manufacturing/processing">
                <MfgBtn size="sm">Open Can → tank</MfgBtn>
              </Link>
            }
          />
        ) : null}

        <GenealogyTimeline
          data={genealogy}
          loading={genealogyQ.isFetching && hasSelection}
          emptyMessage={
            hasSelection
              ? 'No steps found for this selection.'
              : 'Select a batch, tank lot, or raw lot above to view genealogy.'
          }
        />
      </MfgCard>
    </div>
  );
}
