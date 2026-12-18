'use client';

import { useState } from 'react';
import { usePrimaryFactoryWarehouses } from '@/features/manufacturing/warehouses/use-primary-factory-warehouses';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Droplets, Package, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { HoneyTank } from '@/components/manufacturing/honey-tank';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgField,
  MfgGuidedPanel,
  MfgInput,
  MfgPageHeader,
  MfgProgressBar,
  MfgSelect,
  MfgStatusChip,
  MfgResponsiveTable,
  MfgSectionHeader,
} from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';

const HONEY_KG_PER_LITER = 1.42;

type Tank = {
  id: string;
  name: string;
  tankCode: string;
  warehouseId?: string;
  warehouseName?: string | null;
  capacityLiters: number;
  currentHoneyKg: number;
  capacityKg: number;
  levelPercent: number;
  status: string;
  displayStatus?: string;
  displayLabel?: string;
  levelLabel?: string;
  canAcceptPour?: boolean;
  canPack?: boolean;
  canEmpty?: boolean;
  rawHoneyLabel?: string | null;
  rawHoneyNames?: string[];
  activeLot?: {
    id: string;
    lotNo: string;
    status?: string;
    avgCostPerKg?: number;
    rawHoneyLabel?: string | null;
    rawHoneyNames?: string[];
  } | null;
};

function wastagePreview(t: Tank) {
  const avg = t.activeLot?.avgCostPerKg ?? 0;
  const cost = Math.round(t.currentHoneyKg * avg * 100) / 100;
  return { kg: t.currentHoneyKg, cost, avg };
}

function TankActions({
  tank,
  layout,
  onEmpty,
}: {
  tank: Tank;
  layout: 'inline' | 'stacked';
  onEmpty: () => void;
}) {
  const router = useRouter();
  const stacked = layout === 'stacked';
  const packHref = tank.activeLot?.id
    ? `/manufacturing/packing?lot=${tank.activeLot.id}`
    : '/manufacturing/packing';

  if (!tank.canAcceptPour && !tank.canPack && !tank.canEmpty) {
    return <span className="text-xs text-stone-400">—</span>;
  }

  return (
    <div className={cn('flex gap-2', stacked ? 'flex-col mt-2' : 'flex-wrap items-center')}>
      {tank.canAcceptPour ? (
        <MfgBtn
          size="sm"
          className={cn(stacked && 'w-full')}
          onClick={() => router.push(`/manufacturing/processing?tank=${tank.id}`)}
        >
          <Droplets size={14} aria-hidden="true" />
          Fill cans
        </MfgBtn>
      ) : null}

      {tank.canPack ? (
        <MfgBtn
          size="sm"
          variant="secondary"
          className={cn(stacked && 'w-full')}
          onClick={() => router.push(packHref)}
        >
          <Package size={14} aria-hidden="true" />
          Pack honey
          <ArrowRight size={14} aria-hidden="true" />
        </MfgBtn>
      ) : null}

      {tank.canEmpty ? (
        <MfgBtn
          size="sm"
          variant="ghost"
          className={cn(
            'border border-amber-300/80 text-amber-950 hover:bg-amber-50',
            stacked && 'w-full',
          )}
          onClick={onEmpty}
        >
          Empty tank
          {tank.currentHoneyKg > 0 ? (
            <span className="text-2xs font-normal opacity-80">
              · {tank.currentHoneyKg} kg wastage
            </span>
          ) : (
            <span className="text-2xs font-normal opacity-80">· close lot</span>
          )}
        </MfgBtn>
      ) : null}
    </div>
  );
}

export default function ManufacturingTanksPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [emptyTarget, setEmptyTarget] = useState<Tank | null>(null);
  const [emptyReason, setEmptyReason] = useState('');
  const [form, setForm] = useState({
    warehouseId: '',
    name: '',
    tankCode: '',
    capacityLiters: '1000',
    capacityKg: '1420',
  });

  const tanksQ = useQuery({ queryKey: ['mfg-tanks'], queryFn: manufacturingApi.tanks });
  const { warehouses } = usePrimaryFactoryWarehouses();

  const tanks = (tanksQ.data?.tanks ?? []) as Tank[];

  const create = useMutation({
    mutationFn: () =>
      manufacturingApi.createTank({
        warehouseId: form.warehouseId,
        name: form.name.trim(),
        tankCode: form.tankCode.trim().toUpperCase(),
        capacityLiters: Number(form.capacityKg) / HONEY_KG_PER_LITER,
      }),
    onSuccess: () => {
      toast.success('Tank registered — use this Tank ID in processing');
      setShowForm(false);
      setForm({ warehouseId: '', name: '', tankCode: '', capacityLiters: '1000', capacityKg: '1420' });
      qc.invalidateQueries({ queryKey: ['mfg-tanks'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const emptyTank = useMutation({
    mutationFn: (tank: Tank) =>
      manufacturingApi.emptyTank(tank.id, {
        reason: emptyReason.trim() || undefined,
      }),
    onSuccess: (data) => {
      const w = (data as { wastage?: { wastageKg?: number; wastageCost?: number } })?.wastage;
      if (w?.wastageKg && w.wastageKg > 0) {
        toast.success(
          `Tank emptied — ${w.wastageKg} kg wastage (₹${(w.wastageCost ?? 0).toLocaleString('en-IN')}) added to true FG cost`,
        );
      } else {
        toast.success('Tank emptied — ready for next fill');
      }
      setEmptyTarget(null);
      setEmptyReason('');
      qc.invalidateQueries({ queryKey: ['mfg-tanks'] });
      qc.invalidateQueries({ queryKey: ['mfg-tank-lots'] });
      qc.invalidateQueries({ queryKey: ['mfg-packing-runs'] });
      qc.invalidateQueries({ queryKey: ['mfg-batches'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not empty tank'),
  });

  const preview = emptyTarget ? wastagePreview(emptyTarget) : null;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Masters"
        title="Processing tanks"
        subtitle="Register tanks → fill from cans → seal lot → pack → empty (wastage) → refill"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Tanks' },
        ]}
        action={
          <MfgBtn onClick={() => setShowForm(true)}>
            <Plus size={16} /> Register tank
          </MfgBtn>
        }
      />

      <MfgDocumentChain
        links={[
          { label: 'Tanks', active: true },
          { label: 'Can → tank', href: '/manufacturing/processing' },
          { label: 'Packing', href: '/manufacturing/packing' },
        ]}
      />

      <MfgGuidedPanel
        step={1}
        title="Fixed tank master"
        description="Each physical tank gets a unique Tank ID (e.g. TNK-01). Status: Empty → Filling → Sealed. After packing, Empty tank records leftover honey as wastage for true FG cost."
      />

      <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-stone-600">
          <span><MfgStatusChip status="EMPTY" /> Ready to fill</span>
          <span><MfgStatusChip status="FILLING" /> Pouring cans</span>
          <span><MfgStatusChip status="SEALED" /> Sealed — pack then empty</span>
          <span>Level: Low &lt;15% · Medium · High · Full &gt;90%</span>
        </div>
      </MfgCard>

      {showForm ? (
        <MfgCard className="space-y-4 max-w-lg border-emerald-200">
          <MfgSectionHeader title="Register new tank" hint="Tank ID is permanent — used in processing & reports" />
          <MfgField
            label="Factory godown"
            hint="Primary company factory only — branch stores are not plant tanks"
          >
            <MfgSelect value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}>
              <option value="">Select…</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Tank name (display)">
            <MfgInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Main reserve tank" />
          </MfgField>
          <MfgField label="Tank ID (unique code)">
            <MfgInput
              value={form.tankCode}
              onChange={(e) => setForm({ ...form, tankCode: e.target.value.toUpperCase() })}
              placeholder="TNK-01"
              className="font-mono uppercase"
            />
          </MfgField>
          <MfgField label="Capacity (kg honey)">
            <MfgInput
              type="number"
              value={form.capacityKg}
              onChange={(e) => setForm({ ...form, capacityKg: e.target.value })}
            />
            <p className="text-2xs text-stone-500 mt-1">
              Tank fill level tracked in kg · ≈ {Math.round(Number(form.capacityKg || 0) / HONEY_KG_PER_LITER)} L internal volume
            </p>
          </MfgField>
          <div className="flex gap-2">
            <MfgBtn onClick={() => create.mutate()} disabled={create.isPending || !form.tankCode || !form.name}>
              Save tank
            </MfgBtn>
            <MfgBtn variant="secondary" onClick={() => setShowForm(false)}>Cancel</MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      {tanks.length === 0 ? (
        <MfgCard className="text-center py-12 text-stone-500">
          <p className="font-medium text-stone-700">No tanks registered yet</p>
          <p className="text-sm mt-2">Click <strong>Register tank</strong> — then go to Can → tank to fill.</p>
        </MfgCard>
      ) : (
        <>
          <MfgCard padding="sm">
            <MfgResponsiveTable className="border-0 shadow-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-stone-500 border-b">
                  <th className="py-2 pr-3">Tank ID</th>
                  <th className="py-2 pr-3">Warehouse</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Raw honey</th>
                  <th className="py-2 pr-3">Level</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Lot</th>
                  <th className="py-2 min-w-48">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tanks.map((t) => (
                  <tr key={t.id} className="border-b border-stone-100 align-top">
                    <td className="py-3 pr-3 font-mono font-bold text-emerald-900">{t.tankCode}</td>
                    <td className="py-3 pr-3 text-xs text-stone-600">
                      {t.warehouseName ?? warehouses.find((w) => w.id === t.warehouseId)?.name ?? '—'}
                    </td>
                    <td className="py-3 pr-3">{t.name}</td>
                    <td className="py-3 pr-3 text-sm font-medium text-amber-950 max-w-40">
                      {t.rawHoneyLabel ?? (t.currentHoneyKg > 0 ? '—' : '—')}
                    </td>
                    <td className="py-3 pr-3 min-w-30">
                      <MfgProgressBar pct={t.levelPercent} label={t.levelLabel ?? `${t.levelPercent}%`} />
                      <p className="text-2xs text-stone-500 mt-0.5">
                        {t.currentHoneyKg} / {t.capacityKg} kg
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <MfgStatusChip status={t.displayStatus ?? t.status} />
                      <p className="text-2xs text-stone-500 mt-0.5 max-w-35">{t.displayLabel}</p>
                    </td>
                    <td className="py-3 pr-3 font-mono text-xs">
                      {t.activeLot?.lotNo ?? (t.currentHoneyKg > 0 && t.canAcceptPour ? 'Pending seal' : '—')}
                    </td>
                    <td className="py-3">
                      <TankActions
                        tank={t}
                        layout="inline"
                        onEmpty={() => setEmptyTarget(t)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </MfgResponsiveTable>
          </MfgCard>

          <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
            {tanks.map((t) => (
              <MfgCard key={t.id} className="overflow-hidden p-0">
                <div className="flex flex-col md:flex-row">
                  <div className="flex-1 min-w-0">
                    <HoneyTank
                      levelPercent={t.levelPercent}
                      tankName={`${t.tankCode} · ${t.name}`}
                      rawHoneyLabel={t.rawHoneyLabel}
                      capacityKg={t.capacityKg}
                      currentKg={t.currentHoneyKg}
                      readOnly
                      compact
                    />
                  </div>
                  <div className="p-4 space-y-2 border-t md:border-t-0 md:border-l border-stone-200 bg-white md:min-w-55">
                    <p className="font-mono text-lg font-bold text-emerald-900">{t.tankCode}</p>
                    <p className="text-sm text-stone-600">{t.name}</p>
                    {t.rawHoneyLabel ? (
                      <p className="text-sm font-semibold text-amber-900 leading-snug">
                        Raw honey: {t.rawHoneyLabel}
                      </p>
                    ) : t.currentHoneyKg > 0 ? (
                      <p className="text-xs text-stone-500">Raw honey name not recorded yet</p>
                    ) : null}
                    <MfgStatusChip status={t.displayStatus ?? t.status} />
                    <p className="text-xs text-stone-500">{t.displayLabel}</p>
                    {t.activeLot?.lotNo ? (
                      <p className="text-sm text-emerald-800">
                        Lot: <strong className="font-mono">{t.activeLot.lotNo}</strong>
                      </p>
                    ) : t.canAcceptPour && t.currentHoneyKg > 0 ? (
                      <p className="text-xs text-amber-700">Filling — seal to get lot #</p>
                    ) : null}
                    <MfgProgressBar pct={t.levelPercent} label={t.levelLabel ?? 'Fill level'} />
                    <TankActions
                      tank={t}
                      layout="stacked"
                      onEmpty={() => setEmptyTarget(t)}
                    />
                  </div>
                </div>
              </MfgCard>
            ))}
          </div>
        </>
      )}

      <MfgSheet
        open={Boolean(emptyTarget)}
        onClose={() => {
          if (!emptyTank.isPending) {
            setEmptyTarget(null);
            setEmptyReason('');
          }
        }}
        title={emptyTarget ? `Empty tank ${emptyTarget.tankCode}?` : undefined}
        description="Remaining honey becomes process wastage and is added to true FG unit cost."
        footer={
          emptyTarget ? (
            <div className="flex w-full gap-2">
              <MfgBtn
                variant="danger"
                className="flex-1"
                disabled={emptyTank.isPending}
                onClick={() => emptyTank.mutate(emptyTarget)}
              >
                {emptyTank.isPending ? 'Emptying…' : 'Confirm empty tank'}
              </MfgBtn>
              <MfgBtn
                variant="secondary"
                disabled={emptyTank.isPending}
                onClick={() => {
                  setEmptyTarget(null);
                  setEmptyReason('');
                }}
              >
                Cancel
              </MfgBtn>
            </div>
          ) : null
        }
      >
        {emptyTarget && preview ? (
          <div className="space-y-4 px-1">
            {emptyTarget.currentHoneyKg > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm space-y-2">
                <p>
                  <strong>{preview.kg} kg</strong> honey still in tank will be recorded as{' '}
                  <strong>wastage</strong>.
                </p>
                <p className="text-stone-700">
                  Est. cost: <strong>₹{preview.cost.toLocaleString('en-IN')}</strong>
                  {preview.avg > 0 ? ` @ ₹${preview.avg}/kg` : null}
                </p>
                {emptyTarget.activeLot?.lotNo ? (
                  <p className="text-xs text-amber-950">
                    Allocated across bottles packed from lot{' '}
                    <span className="font-mono font-semibold">{emptyTarget.activeLot.lotNo}</span>.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-stone-600">
                No honey left. Tank resets to <strong>Empty</strong>
                {emptyTarget.activeLot?.lotNo ? (
                  <> and lot <span className="font-mono">{emptyTarget.activeLot.lotNo}</span> closes.</>
                ) : (
                  '.'
                )}
              </p>
            )}
            <MfgField label="Note (optional)">
              <MfgInput
                value={emptyReason}
                onChange={(e) => setEmptyReason(e.target.value)}
                placeholder="e.g. End of batch — residue drained"
              />
            </MfgField>
          </div>
        ) : null}
      </MfgSheet>
    </div>
  );
}
