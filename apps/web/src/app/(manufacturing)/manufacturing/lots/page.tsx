'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgCard,
  MfgDocumentChain,
  MfgKpiGrid,
  MfgPageHeader,
  MfgStatusChip,
  MfgBtn,
  MfgSectionHeader,
} from '@/components/manufacturing/manufacturing-ui';

type HoneyCan = {
  id: string;
  canNo: string;
  barcode?: string;
  honeyTypeName?: string | null;
  netWeightKg: number;
  status: string;
  processingStatus?: string | null;
  emptiedAt?: string | null;
};

type RawLot = {
  id: string;
  lotNo: string;
  quantityRemaining: number;
  product?: { name: string };
  status: string;
};

function canHoneyLabel(c: HoneyCan) {
  return c.honeyTypeName?.trim() || 'Raw honey';
}

function sumKg(cans: HoneyCan[]) {
  return Math.round(cans.reduce((s, c) => s + Number(c.netWeightKg || 0), 0) * 10) / 10;
}

function groupByHoney(cans: HoneyCan[]) {
  const map = new Map<string, { count: number; kg: number }>();
  for (const c of cans) {
    const key = canHoneyLabel(c);
    const row = map.get(key) ?? { count: 0, kg: 0 };
    row.count += 1;
    row.kg += Number(c.netWeightKg || 0);
    map.set(key, row);
  }
  return [...map.entries()]
    .map(([name, v]) => ({ name, count: v.count, kg: Math.round(v.kg * 10) / 10 }))
    .sort((a, b) => b.count - a.count);
}

function formatEmptiedAt(iso?: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function ManufacturingLotsPage() {
  const quarantineLotsQ = useQuery({
    queryKey: ['mfg-lots-quarantine'],
    queryFn: () => manufacturingApi.rawLots('QUARANTINE'),
  });
  const availableLotsQ = useQuery({
    queryKey: ['mfg-lots-available'],
    queryFn: () => manufacturingApi.rawLots('AVAILABLE'),
  });
  const qcCansQ = useQuery({
    queryKey: ['mfg-honey-cans-quarantine'],
    queryFn: () => manufacturingApi.honeyCans('QUARANTINE'),
  });
  const processableQ = useQuery({
    queryKey: ['mfg-processable-cans'],
    queryFn: () => manufacturingApi.processableCans(),
  });
  const emptiedQ = useQuery({
    queryKey: ['mfg-emptied-cans'],
    queryFn: () => manufacturingApi.emptiedCans(),
  });

  const quarantineLots = (quarantineLotsQ.data?.lots ?? []) as RawLot[];
  const availableLots = (availableLotsQ.data?.lots ?? []) as RawLot[];
  const qcCans = (qcCansQ.data?.cans ?? []) as HoneyCan[];
  const availableCans = (processableQ.data?.cans ?? []) as HoneyCan[];
  const emptiedCans = (emptiedQ.data?.cans ?? []) as HoneyCan[];
  const totalAvailableCans =
    typeof processableQ.data?.totalAvailable === 'number'
      ? processableQ.data.totalAvailable
      : availableCans.length;

  const availableByHoney = useMemo(() => groupByHoney(availableCans), [availableCans]);
  const emptiedByHoney = useMemo(() => groupByHoney(emptiedCans), [emptiedCans]);

  const kpis = [
    {
      label: 'Cans — QC pending',
      value: qcCans.length,
      hint: qcCans.length ? `${sumKg(qcCans)} kg waiting` : 'Receive → QC in Quality',
      tone: qcCans.length ? 'warn' : 'default',
    },
    {
      label: 'Cans — ready for tank',
      value: totalAvailableCans,
      hint: `${sumKg(availableCans)} kg · pour in Can → tank`,
      tone: totalAvailableCans > 0 ? 'ok' : 'default',
    },
    {
      label: 'Cans — used (poured)',
      value: emptiedCans.length,
      hint: `${sumKg(emptiedCans)} kg into tanks`,
      tone: 'default',
    },
    {
      label: 'Bulk lots — available',
      value: availableLots.length,
      hint: 'FIFO lots (non-can GRN) if used',
      tone: availableLots.length > 0 ? 'ok' : 'default',
    },
  ] as const;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Plant raw honey"
        title="Raw honey — cans & lots"
        subtitle="Honey is tracked per can after GRN. QC → available cans → pour into tank → seal lot. Counts below are live from your plant."
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Raw honey' },
        ]}
      />

      <MfgKpiGrid items={[...kpis]} />

      <MfgDocumentChain
        links={[
          { label: 'GRN / receive', href: '/manufacturing/receiving' },
          { label: 'Can QC', status: String(qcCans.length), href: '/manufacturing/quality' },
          { label: 'Available cans', status: String(totalAvailableCans) },
          { label: 'Can → tank', href: '/manufacturing/processing' },
          { label: 'Tanks', href: '/manufacturing/tanks' },
          { label: 'Used cans', status: String(emptiedCans.length) },
        ]}
      />

      <MfgCard>
        <MfgSectionHeader
          title={`Ready to pour — ${totalAvailableCans} can(s)`}
          hint="QC passed, not yet emptied into a processing tank"
          action={
            <Link href="/manufacturing/processing">
              <MfgBtn size="sm">Can → tank</MfgBtn>
            </Link>
          }
        />
        {availableByHoney.length > 0 ? (
          <div className="mb-4 flex flex-wrap gap-2">
            {availableByHoney.map((g) => (
              <span
                key={g.name}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900"
              >
                {g.name}: {g.count} can{g.count === 1 ? '' : 's'} · {g.kg} kg
              </span>
            ))}
          </div>
        ) : null}
        {totalAvailableCans === 0 ? (
          <p className="text-sm text-stone-500">
            No cans ready. Receive honey on a GRN, pass QC, then cans appear here.
          </p>
        ) : (
          <ul className="divide-y text-sm max-h-72 overflow-y-auto">
            {availableCans.slice(0, 40).map((c) => (
              <li key={c.id} className="flex justify-between items-center gap-3 py-2.5">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-emerald-900">{c.canNo}</span>
                  <span className="text-stone-600"> · {canHoneyLabel(c)}</span>
                  {c.barcode ? (
                    <span className="block text-2xs text-stone-400 truncate">{c.barcode}</span>
                  ) : null}
                </div>
                <span className="font-mono font-bold text-emerald-800 shrink-0">{c.netWeightKg} kg</span>
              </li>
            ))}
          </ul>
        )}
        {availableCans.length > 40 ? (
          <p className="mt-2 text-2xs text-stone-500">Showing 40 of {availableCans.length} — use Can → tank to pour.</p>
        ) : null}
      </MfgCard>

      <MfgCard>
        <MfgSectionHeader
          title={`Used in tanks — ${emptiedCans.length} can(s)`}
          hint="Already poured; honey is in processing tanks (see Tanks for type & lot)"
          action={
            <Link href="/manufacturing/tanks">
              <MfgBtn size="sm" variant="secondary">View tanks</MfgBtn>
            </Link>
          }
        />
        {emptiedByHoney.length > 0 ? (
          <div className="mb-4 flex flex-wrap gap-2">
            {emptiedByHoney.slice(0, 8).map((g) => (
              <span
                key={g.name}
                className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-800"
              >
                {g.name}: {g.count} used · {g.kg} kg
              </span>
            ))}
          </div>
        ) : null}
        {emptiedCans.length === 0 ? (
          <p className="text-sm text-stone-500">No cans poured yet.</p>
        ) : (
          <ul className="divide-y text-sm max-h-60 overflow-y-auto">
            {emptiedCans.slice(0, 25).map((c) => (
              <li key={c.id} className="flex justify-between items-center gap-3 py-2.5">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-stone-800">{c.canNo}</span>
                  <span className="text-stone-500"> · {canHoneyLabel(c)}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-stone-700">{c.netWeightKg} kg</span>
                  <p className="text-2xs text-stone-400">{formatEmptiedAt(c.emptiedAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </MfgCard>

      <MfgCard>
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="font-semibold text-amber-900">Cans waiting QC ({qcCans.length})</p>
            <p className="text-xs text-stone-500">Must pass quality before pour</p>
          </div>
          {qcCans.length > 0 ? (
            <Link href="/manufacturing/quality">
              <MfgBtn size="sm">Open QC</MfgBtn>
            </Link>
          ) : null}
        </div>
        {qcCans.length === 0 ? (
          <p className="text-sm text-stone-500">No cans in quarantine.</p>
        ) : (
          <ul className="divide-y text-sm">
            {qcCans.map((c) => (
              <li key={c.id} className="flex justify-between items-center py-2">
                <div>
                  <span className="font-mono font-semibold">{c.canNo}</span>
                  <span className="text-stone-500"> · {canHoneyLabel(c)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono">{c.netWeightKg} kg</span>
                  <MfgStatusChip status={c.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </MfgCard>

      <MfgCard className="border-dashed bg-stone-50/80">
        <MfgSectionHeader
          title="Bulk raw lots (optional)"
          hint="Classic lot rows from GRN — many plants use cans only; shown when stock is on lots"
        />
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-stone-500 mb-2">
              QC pending lots ({quarantineLots.length})
            </p>
            {quarantineLots.length === 0 ? (
              <p className="text-sm text-stone-500">No bulk lots in quarantine.</p>
            ) : (
              <ul className="divide-y text-sm">
                {quarantineLots.map((l) => (
                  <li key={l.id} className="flex justify-between py-2">
                    <span>
                      <span className="font-mono font-semibold">{l.lotNo}</span>
                      <span className="text-stone-500"> · {l.product?.name}</span>
                    </span>
                    <MfgStatusChip status={l.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-stone-500 mb-2">
              Available lots ({availableLots.length})
            </p>
            {availableLots.length === 0 ? (
              <p className="text-sm text-stone-500">No bulk lots — use can counts above.</p>
            ) : (
              <ul className="divide-y text-sm">
                {availableLots.map((l) => (
                  <li key={l.id} className="flex justify-between py-2">
                    <Link
                      href={`/manufacturing/trace?lot=${l.id}`}
                      className="font-mono font-semibold text-amber-800 hover:underline"
                    >
                      {l.lotNo}
                    </Link>
                    <span className="font-mono font-bold text-emerald-800">{l.quantityRemaining}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </MfgCard>
    </div>
  );
}
