'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePrimaryFactoryWarehouses } from '@/features/manufacturing/warehouses/use-primary-factory-warehouses';
import { Factory, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type WasteEntry = {
  id: string;
  source: 'MANUAL' | 'PRODUCTION';
  wasteType: string;
  quantity: number;
  unit?: string;
  unitCost: number | null;
  totalCost?: number | null;
  reason?: string | null;
  recordedAt: string;
  product?: { name: string; code?: string };
  tankCode?: string | null;
  lotNo?: string | null;
  status?: string | null;
};

type WasteSummary = {
  totalEntries?: number;
  manualCount?: number;
  productionCount?: number;
  totalKg?: number;
  totalCost?: number;
};

const WASTE_TYPES = ['PROCESS_LOSS', 'SCRAP', 'REWORK', 'SPOILAGE', 'EXPIRED'] as const;

export default function ManufacturingWastePage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    productId: '',
    warehouseId: '',
    wasteType: 'SCRAP',
    quantity: '',
    reason: '',
  });

  const wasteQ = useQuery({ queryKey: ['mfg-waste'], queryFn: manufacturingApi.waste });
  const { warehouses } = usePrimaryFactoryWarehouses();
  const productsQ = useQuery({
    queryKey: ['mfg-products-all'],
    queryFn: () => manufacturingApi.products(),
  });

  const entries = (wasteQ.data?.entries ?? []) as WasteEntry[];
  const summary = (wasteQ.data?.summary ?? {}) as WasteSummary;
  const products = (productsQ.data?.products ?? []) as Array<{ id: string; name: string }>;

  const record = useMutation({
    mutationFn: () =>
      manufacturingApi.recordWaste({
        productId: form.productId,
        warehouseId: form.warehouseId,
        wasteType: form.wasteType,
        quantity: Number(form.quantity),
        reason: form.reason || undefined,
      }),
    onSuccess: () => {
      toast.success('Waste recorded · stock reduced');
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ['mfg-waste'] });
      qc.invalidateQueries({ queryKey: ['mfg-inventory'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Waste management"
        title="Loss & scrap register"
        subtitle="Production tank wastage + manual scrap entries from shop floor"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'Waste' }]}
        action={
          <MfgBtn onClick={() => setShowForm(true)}>
            <Plus size={16} /> Record manual waste
          </MfgBtn>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Total entries</p>
          <p className="text-2xl font-bold text-stone-900">{summary.totalEntries ?? entries.length}</p>
        </MfgCard>
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/40">
          <p className="text-2xs uppercase text-stone-500">From production</p>
          <p className="text-2xl font-bold text-amber-900">{summary.productionCount ?? 0}</p>
          <p className="text-2xs text-stone-500">{summary.totalKg?.toFixed(1) ?? 0} kg tank wastage</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Manual entries</p>
          <p className="text-2xl font-bold text-stone-800">{summary.manualCount ?? 0}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Est. loss value</p>
          <p className="text-2xl font-bold text-red-800">{formatInr(summary.totalCost ?? 0)}</p>
        </MfgCard>
      </div>

      {showForm ? (
        <MfgCard className="space-y-4">
          <p className="text-sm font-semibold text-stone-900">Manual waste entry</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <MfgField label="Product">
              <MfgSelect
                value={form.productId}
                onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}
              >
                <option value="">— Select —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Warehouse">
              <MfgSelect
                value={form.warehouseId}
                onChange={(e) => setForm((f) => ({ ...f, warehouseId: e.target.value }))}
              >
                <option value="">— Select —</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Type">
              <MfgSelect
                value={form.wasteType}
                onChange={(e) => setForm((f) => ({ ...f, wasteType: e.target.value }))}
              >
                {WASTE_TYPES.map((t) => (
                  <option key={t} value={t}>{t.replace('_', ' ')}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Quantity">
              <MfgInput
                type="number"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </MfgField>
            <div className="sm:col-span-2">
            <MfgField label="Reason">
              <MfgInput
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              />
            </MfgField>
            </div>
          </div>
          <div className="flex gap-2">
            <MfgBtn onClick={() => record.mutate()} disabled={record.isPending}>
              {record.isPending ? 'Saving…' : 'Record'}
            </MfgBtn>
            <MfgBtn variant="ghost" onClick={() => setShowForm(false)}>Cancel</MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      <MfgCard>
        {wasteQ.isLoading ? (
          <p className="text-sm text-stone-500 py-8 text-center">Loading waste register…</p>
        ) : entries.length === 0 ? (
          <div className="py-10 text-center">
            <Trash2 className="mx-auto mb-3 text-stone-300" size={32} />
            <p className="text-sm font-medium text-stone-700">No waste entries yet</p>
            <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
              Tank leftover honey appears here when you use <strong>Empty tank</strong> on the Tanks page after packing.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-stone-100">
            {entries.map((e) => (
              <li key={`${e.source}-${e.id}`} className="flex flex-wrap justify-between gap-3 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-stone-900">{e.product?.name ?? 'Waste'}</p>
                    <MfgStatusChip status={e.source === 'PRODUCTION' ? 'PRODUCTION' : 'MANUAL'} />
                    <MfgStatusChip status={e.wasteType} />
                  </div>
                  <p className="text-xs text-stone-500 mt-1">
                    {new Date(e.recordedAt).toLocaleString('en-IN')}
                    {e.tankCode ? ` · Tank ${e.tankCode}` : ''}
                    {e.lotNo ? ` · Lot ${e.lotNo}` : ''}
                  </p>
                  {e.reason ? <p className="text-xs text-stone-600 mt-1">{e.reason}</p> : null}
                  {e.source === 'PRODUCTION' ? (
                    <p className="text-2xs text-amber-800 mt-1 flex items-center gap-1">
                      <Factory size={12} /> From tank empty / packing leftover
                    </p>
                  ) : null}
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold text-stone-900">
                    {e.quantity} {e.unit ?? ''}
                  </p>
                  {e.totalCost != null ? (
                    <p className="text-xs text-red-700 font-semibold">{formatInr(e.totalCost)}</p>
                  ) : e.unitCost != null ? (
                    <p className="text-2xs text-stone-500">@ {formatInr(e.unitCost)}/{e.unit ?? 'unit'}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </MfgCard>
    </div>
  );
}
