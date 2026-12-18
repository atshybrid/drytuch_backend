'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type CashDiscountSlab = {
  id: string;
  planId?: string | null;
  name: string;
  maxDays: number;
  discountPercent: number;
  sortOrder: number;
  isActive: boolean;
};

type InterestTier = {
  id?: string;
  name: string;
  fromDays: number;
  toDays?: number | null;
  annualRatePercent: number;
  sortOrder?: number;
};

type InterestSlab = {
  id: string;
  name: string;
  annualRate: number;
  graceDaysAfterDue: number;
  gstApplicable?: boolean;
  gstRatePercent?: number;
  tiers?: InterestTier[];
  isDefault: boolean;
  isActive: boolean;
};

type PaymentSlabKind = 'discount' | 'interest';

const SCHEME_NAME_PRESETS = [
  'Standard dealers',
  'Premium distributors',
  'Top dealers',
  'Cash-only partners',
  'New dealers (trial)',
] as const;

const DISCOUNT_SLAB_PRESETS = [
  { name: 'Within 7 days · 3% discount', maxDays: 7, discountPercent: 3 },
  { name: 'Within 15 days · 2.5% discount', maxDays: 15, discountPercent: 2.5 },
  { name: 'Within 30 days · 1% discount', maxDays: 30, discountPercent: 1 },
  { name: 'Within 45 days · 0.75% discount', maxDays: 45, discountPercent: 0.75 },
  { name: 'Within 60 days · 0.5% discount', maxDays: 60, discountPercent: 0.5 },
] as const;

const INTEREST_SLAB_PRESETS = [
  { name: 'Day 31–60 · 18% interest', startAfterDiscount: 1, spanDays: 30, annualRatePercent: 18 },
  { name: 'Day 61–90 · 20% interest', startAfterDiscount: 31, spanDays: 30, annualRatePercent: 20 },
  { name: 'Day 91+ · 24% interest', startAfterDiscount: 61, spanDays: null, annualRatePercent: 24 },
] as const;

type UnifiedRow = {
  key: string;
  kind: PaymentSlabKind;
  name: string;
  timeline: string;
  rateLabel: string;
  isActive: boolean;
  sortKey: number;
  cashId?: string;
  interestSlabId?: string;
  tierIndex?: number;
};

function maxDiscountDays(slabs: CashDiscountSlab[]) {
  return slabs.filter((s) => s.isActive).reduce((m, s) => Math.max(m, s.maxDays), 0);
}

function billDayRangesOverlap(
  aFrom: number,
  aTo: number | null,
  bFrom: number,
  bTo: number | null,
) {
  const aEnd = aTo ?? Number.MAX_SAFE_INTEGER;
  const bEnd = bTo ?? Number.MAX_SAFE_INTEGER;
  return aFrom <= bEnd && bFrom <= aEnd;
}

function defaultInterestSlab(slabs: InterestSlab[]) {
  return slabs.find((s) => s.isDefault && s.isActive) ?? slabs.find((s) => s.isActive) ?? null;
}

function slabsForPlan(all: CashDiscountSlab[], plan: InterestSlab | null) {
  if (!plan) return all.filter((s) => !s.planId);
  return all.filter((s) => s.planId === plan.id || (!s.planId && plan.isDefault));
}

function buildUnifiedRows(
  cashSlabs: CashDiscountSlab[],
  interestSlab: InterestSlab | null,
  discountWindow: number,
): UnifiedRow[] {
  const rows: UnifiedRow[] = [];

  for (const s of cashSlabs) {
    rows.push({
      key: `discount:${s.id}`,
      kind: 'discount',
      name: s.name,
      timeline: `Within ${s.maxDays} days`,
      rateLabel: `${s.discountPercent}% off`,
      isActive: s.isActive,
      sortKey: s.maxDays,
      cashId: s.id,
    });
  }

  const tiers = (interestSlab?.tiers ?? []).filter(Boolean);
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const billFrom = discountWindow + t.fromDays;
    const billTo = t.toDays != null ? discountWindow + t.toDays : null;
    rows.push({
      key: `interest:${i}`,
      kind: 'interest',
      name: t.name,
      timeline:
        billTo != null ? `Bill day ${billFrom} – ${billTo}` : `Bill day ${billFrom}+`,
      rateLabel: `${t.annualRatePercent}% p.a.`,
      isActive: interestSlab!.isActive,
      sortKey: billFrom,
      interestSlabId: interestSlab!.id,
      tierIndex: i,
    });
  }

  return rows.sort((a, b) => a.sortKey - b.sortKey);
}

function PresetChips({
  labels,
  onPick,
  active,
}: {
  labels: string[];
  onPick: (label: string) => void;
  active?: string;
}) {
  if (!labels.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {labels.map((label) => (
        <button
          key={label}
          type="button"
          onClick={() => onPick(label)}
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition',
            active === label
              ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
              : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function FinanceRowActions({
  isActive,
  disabled,
  onEdit,
  onToggle,
}: {
  isActive: boolean;
  disabled?: boolean;
  onEdit: () => void;
  onToggle: () => void;
}) {
  return (
    <div className="flex justify-end gap-1">
      <button
        type="button"
        disabled={disabled}
        onClick={onEdit}
        className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        aria-label="Edit"
      >
        <Pencil size={14} />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
          isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-500',
        )}
      >
        {isActive ? 'On' : 'Off'}
      </button>
    </div>
  );
}

export function PaymentSlabsPanel({
  cashDiscountSlabs,
  interestSlabs,
}: {
  cashDiscountSlabs: CashDiscountSlab[];
  interestSlabs: InterestSlab[];
}) {
  const qc = useQueryClient();
  const activePlans = useMemo(
    () => interestSlabs.filter((s) => s.isActive),
    [interestSlabs],
  );
  const defaultPlan = defaultInterestSlab(interestSlabs);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [newSchemeName, setNewSchemeName] = useState('');

  useEffect(() => {
    if (selectedPlanId && activePlans.some((p) => p.id === selectedPlanId)) return;
    setSelectedPlanId(defaultPlan?.id ?? activePlans[0]?.id ?? null);
  }, [selectedPlanId, defaultPlan?.id, activePlans]);

  const planSlab =
    activePlans.find((p) => p.id === selectedPlanId) ?? defaultPlan ?? activePlans[0] ?? null;
  const planCashSlabs = useMemo(
    () => slabsForPlan(cashDiscountSlabs, planSlab),
    [cashDiscountSlabs, planSlab],
  );
  const discountWindow = maxDiscountDays(planCashSlabs);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [form, setForm] = useState({
    kind: 'discount' as PaymentSlabKind,
    name: '',
    maxDays: '7',
    discountPercent: '3',
    startBillDay: '31',
    endBillDay: '',
    annualRatePercent: '18',
  });

  const settlementExampleQ = useQuery({
    queryKey: [
      'mfg-settlement-example',
      selectedPlanId,
      planCashSlabs.map((s) => `${s.id}-${s.maxDays}-${s.discountPercent}-${s.isActive}`).join(','),
    ],
    queryFn: () => manufacturingApi.settlementExample(100_000, selectedPlanId ?? undefined),
    enabled: Boolean(selectedPlanId || planCashSlabs.length),
  });
  const settlementRows = (settlementExampleQ.data?.rows ?? []) as Array<{
    label: string;
    discount?: number;
    interest?: number;
    net: number;
  }>;

  const unifiedRows = useMemo(
    () => buildUnifiedRows(planCashSlabs, planSlab, discountWindow),
    [planCashSlabs, planSlab, discountWindow],
  );

  const createScheme = useMutation({
    mutationFn: async (name: string) => {
      const isFirst = activePlans.length === 0;
      const res = await manufacturingApi.createInterestSlab({
        name: name.trim(),
        annualRate: 18,
        graceDaysAfterDue: 0,
        gstApplicable: true,
        gstRatePercent: 18,
        isDefault: isFirst,
        tiers: [],
      });
      const slab = (res as { slab?: InterestSlab }).slab;
      if (slab?.id) setSelectedPlanId(slab.id);
      await manufacturingApi.updateFinanceSettings({ enableOverdueInterest: true, enableCashDiscount: true });
      return slab;
    },
    onSuccess: () => {
      toast.success('Payment scheme created');
      setNewSchemeName('');
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not create scheme'),
  });

  const setDefaultScheme = useMutation({
    mutationFn: (planId: string) =>
      manufacturingApi.updateInterestSlab(planId, { isDefault: true }),
    onSuccess: () => {
      toast.success('Default scheme updated');
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const resetForm = () => {
    setEditingKey(null);
    setForm({
      kind: 'discount',
      name: '',
      maxDays: '7',
      discountPercent: '3',
      startBillDay: String(discountWindow > 0 ? discountWindow + 1 : 31),
      endBillDay: '',
      annualRatePercent: '18',
    });
  };

  const loadRow = (row: UnifiedRow) => {
    setEditingKey(row.key);
    if (row.kind === 'discount' && row.cashId) {
      const s = planCashSlabs.find((c) => c.id === row.cashId);
      if (!s) return;
      setForm({
        kind: 'discount',
        name: s.name,
        maxDays: String(s.maxDays),
        discountPercent: String(s.discountPercent),
        startBillDay: String(discountWindow + 1),
        endBillDay: '',
        annualRatePercent: '18',
      });
      return;
    }
    if (row.kind === 'interest' && planSlab && row.tierIndex != null) {
      const t = planSlab.tiers![row.tierIndex];
      setForm({
        kind: 'interest',
        name: t.name,
        maxDays: '7',
        discountPercent: '3',
        startBillDay: String(discountWindow + t.fromDays),
        endBillDay: t.toDays != null ? String(discountWindow + t.toDays) : '',
        annualRatePercent: String(t.annualRatePercent),
      });
    }
  };

  const syncFinanceFlags = async (patch: { discount?: boolean; interest?: boolean }) => {
    await manufacturingApi.updateFinanceSettings({
      ...(patch.discount != null ? { enableCashDiscount: patch.discount } : {}),
      ...(patch.interest != null ? { enableOverdueInterest: patch.interest } : {}),
    });
  };

  const saveSlab = useMutation({
    mutationFn: async () => {
      if (form.kind === 'discount') {
        if (!planSlab?.id) throw new Error('Select or create a payment scheme first');
        const maxDays = Number(form.maxDays);
        if (!Number.isFinite(maxDays) || maxDays < 1) {
          throw new Error('Pay within days must be at least 1');
        }
        const cashId = editingKey?.startsWith('discount:')
          ? editingKey.replace('discount:', '')
          : null;
        const duplicateDiscount = planCashSlabs.find(
          (s) => s.maxDays === maxDays && s.id !== cashId,
        );
        if (duplicateDiscount) {
          throw new Error(
            `Bill day ${maxDays} already has a cash discount slab in this scheme`,
          );
        }
        const body = {
          name: form.name.trim() || `Within ${maxDays} days · ${form.discountPercent}% discount`,
          planId: planSlab.id,
          maxDays,
          discountPercent: Number(form.discountPercent),
          sortOrder: maxDays,
        };
        if (cashId) {
          await manufacturingApi.updateCashDiscountSlab(cashId, body);
        } else {
          await manufacturingApi.createCashDiscountSlab(body);
        }
        await syncFinanceFlags({ discount: true });
        return;
      }

      const startBill = Number(form.startBillDay);
      const endBill = form.endBillDay.trim() ? Number(form.endBillDay) : null;
      if (!planSlab?.id) throw new Error('Select or create a payment scheme first');
      const window = maxDiscountDays(planCashSlabs);
      if (startBill <= window) {
        throw new Error(
          `Interest must start after day ${window} (last cash discount slab). Use bill day ${window + 1} or later.`,
        );
      }
      const fromDays = startBill - window;
      const toDays = endBill != null ? endBill - window : null;
      if (endBill != null && endBill < startBill) {
        throw new Error('To bill day cannot be before from bill day');
      }

      const editIdx =
        editingKey?.startsWith('interest:') ? Number(editingKey.replace('interest:', '')) : -1;
      const existingTiers = planSlab?.tiers ?? [];
      for (let i = 0; i < existingTiers.length; i++) {
        if (i === editIdx) continue;
        const t = existingTiers[i];
        const existingFrom = window + t.fromDays;
        const existingTo = t.toDays != null ? window + t.toDays : null;
        if (billDayRangesOverlap(startBill, endBill, existingFrom, existingTo)) {
          throw new Error(
            `Bill days ${startBill}${endBill != null ? `–${endBill}` : '+'} overlap an existing interest slab`,
          );
        }
      }

      const tier: InterestTier = {
        name: form.name.trim() || `Day ${startBill}+ · ${form.annualRatePercent}% interest`,
        fromDays,
        toDays,
        annualRatePercent: Number(form.annualRatePercent),
      };

      let slab: InterestSlab | null = planSlab;
      if (!slab) {
        const created = await manufacturingApi.createInterestSlab({
          name: 'Payment plan',
          annualRate: Number(form.annualRatePercent),
          graceDaysAfterDue: 0,
          gstApplicable: true,
          gstRatePercent: 18,
          isDefault: activePlans.length === 0,
          tiers: [tier],
        });
        slab = (created as { slab?: InterestSlab }).slab ?? null;
        if (slab?.id) setSelectedPlanId(slab.id);
      } else {
        const tiers = [...(slab.tiers ?? [])];
        if (editIdx >= 0 && editIdx < tiers.length) {
          tiers[editIdx] = { ...tiers[editIdx], ...tier };
        } else {
          tiers.push(tier);
        }
        tiers.sort((a, b) => a.fromDays - b.fromDays);
        await manufacturingApi.updateInterestSlab(slab.id, {
          name: slab.name,
          annualRate: Number(form.annualRatePercent),
          graceDaysAfterDue: slab.graceDaysAfterDue,
          gstApplicable: slab.gstApplicable !== false,
          gstRatePercent: slab.gstRatePercent ?? 18,
          isDefault: slab.isDefault,
          tiers: tiers.map((t, i) => ({
            name: t.name,
            fromDays: t.fromDays,
            toDays: t.toDays ?? null,
            annualRatePercent: t.annualRatePercent,
            sortOrder: i + 1,
          })),
        });
      }
      await syncFinanceFlags({ interest: true, discount: planCashSlabs.some((s) => s.isActive) });
    },
    onSuccess: () => {
      toast.success(editingKey ? 'Slab updated' : 'Slab added');
      resetForm();
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
      qc.invalidateQueries({ queryKey: ['mfg-settlement-example'] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Save failed'),
  });

  const toggleRow = useMutation({
    mutationFn: async (row: UnifiedRow) => {
      if (row.kind === 'discount' && row.cashId) {
        await manufacturingApi.updateCashDiscountSlab(row.cashId, { isActive: !row.isActive });
      } else if (row.kind === 'interest' && row.interestSlabId) {
        await manufacturingApi.updateInterestSlab(row.interestSlabId, {
          isActive: !row.isActive,
        });
      }
      await syncFinanceFlags({
        discount: row.kind === 'discount' ? !row.isActive : undefined,
        interest: row.kind === 'interest' ? !row.isActive : undefined,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const onKindChange = (kind: PaymentSlabKind) => {
    setForm((f) => ({
      ...f,
      kind,
      name:
        kind === 'discount'
          ? `Within ${f.maxDays} days · ${f.discountPercent}% discount`
          : `Day ${f.startBillDay}+ · ${f.annualRatePercent}% interest`,
    }));
  };

  const slabNameSuggestions = useMemo(() => {
    const fromRows = unifiedRows.map((r) => r.name);
    const presets =
      form.kind === 'discount'
        ? DISCOUNT_SLAB_PRESETS.map((p) => p.name)
        : INTEREST_SLAB_PRESETS.map((p) => p.name);
    return [...new Set([...presets, ...fromRows])];
  }, [unifiedRows, form.kind]);

  const applyDiscountPreset = (preset: (typeof DISCOUNT_SLAB_PRESETS)[number]) => {
    setForm((f) => ({
      ...f,
      kind: 'discount',
      name: preset.name,
      maxDays: String(preset.maxDays),
      discountPercent: String(preset.discountPercent),
    }));
  };

  const applyInterestPreset = (preset: (typeof INTEREST_SLAB_PRESETS)[number]) => {
    const startBill = discountWindow + preset.startAfterDiscount;
    const endBill =
      preset.spanDays != null ? startBill + preset.spanDays - 1 : null;
    setForm((f) => ({
      ...f,
      kind: 'interest',
      name: preset.name,
      startBillDay: String(startBill),
      endBillDay: endBill != null ? String(endBill) : '',
      annualRatePercent: String(preset.annualRatePercent),
    }));
  };

  const pickSlabName = (name: string) => {
    const discountPreset = DISCOUNT_SLAB_PRESETS.find((p) => p.name === name);
    if (discountPreset) {
      applyDiscountPreset(discountPreset);
      return;
    }
    const interestPreset = INTEREST_SLAB_PRESETS.find((p) => p.name === name);
    if (interestPreset) {
      applyInterestPreset(interestPreset);
      return;
    }
    setForm((f) => ({ ...f, name }));
  };

  return (
    <MfgCard padding="sm" className="space-y-4">
      <div className="flex items-center gap-2">
        <Tag size={18} className="text-emerald-700" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-stone-900">Payment schemes</p>
          <p className="text-xs text-stone-500">
            One scheme per distributor group — cash discount + interest slabs together
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Select scheme</p>
        <div className="flex flex-wrap gap-2">
          {activePlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => {
                setSelectedPlanId(plan.id);
                resetForm();
              }}
              className={cn(
                'rounded-lg border px-3 py-2 text-sm font-medium transition',
                selectedPlanId === plan.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-stone-200 text-stone-600 hover:bg-stone-50',
              )}
            >
              {plan.name}
              {plan.isDefault ? ' · Default' : ''}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <div>
            <MfgField label="New scheme name">
              <MfgInput
                value={newSchemeName}
                onChange={(e) => setNewSchemeName(e.target.value)}
                placeholder="Type or pick a name"
                list="mfg-scheme-name-presets"
              />
              <datalist id="mfg-scheme-name-presets">
                {SCHEME_NAME_PRESETS.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </MfgField>
            <PresetChips
              labels={[...SCHEME_NAME_PRESETS]}
              active={newSchemeName}
              onPick={setNewSchemeName}
            />
          </div>
          <MfgBtn
            size="sm"
            variant="secondary"
            disabled={!newSchemeName.trim() || createScheme.isPending}
            onClick={() => createScheme.mutate(newSchemeName)}
          >
            <Plus size={14} /> Add scheme
          </MfgBtn>
          {planSlab && !planSlab.isDefault ? (
            <MfgBtn
              size="sm"
              variant="ghost"
              disabled={setDefaultScheme.isPending}
              onClick={() => setDefaultScheme.mutate(planSlab.id)}
            >
              Set as default
            </MfgBtn>
          ) : null}
        </div>
        <p className="text-[11px] text-stone-500">
          Assign scheme per partner under Partners → Payment plan. Default scheme applies when none selected.
        </p>
      </div>

      {!planSlab ? (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Create a payment scheme first, then add discount and interest slabs.
        </p>
      ) : null}

      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3 py-2.5 text-xs text-emerald-950 space-y-1">
        <p className="font-semibold">How it works</p>
        <p>
          Cash discount slabs apply first (smallest day window wins). After the last discount day, interest
          slabs charge daily on outstanding balance. Discount and interest never apply together.
        </p>
      </div>

      {settlementRows.length > 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-3 text-xs space-y-2">
          <p className="font-semibold text-stone-900">Preview · ₹1,00,000 due</p>
          <MfgResponsiveTable className="rounded-lg bg-white">
            <table className="w-full min-w-[400px] text-xs">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50 text-[10px] uppercase tracking-wide text-stone-500">
                  <th className="py-2 px-3 text-left">When paid</th>
                  <th className="py-2 px-3 text-right">Discount</th>
                  <th className="py-2 px-3 text-right">Interest</th>
                  <th className="py-2 px-3 text-right">Collect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {settlementRows.map((row) => (
                  <tr key={row.label}>
                    <td className="py-2 px-3 font-medium">{row.label}</td>
                    <td className="py-2 px-3 text-right tabular-nums text-emerald-700">
                      {row.discount ? `−${formatInr(row.discount)}` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-red-700">
                      {row.interest ? `+${formatInr(row.interest)}` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold">{formatInr(row.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </div>
      ) : null}

      <div className="rounded-2xl border border-stone-200/90 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3 bg-gradient-to-r from-stone-50/90 to-white">
          <div>
            <p className="text-sm font-semibold text-stone-900">
              Slabs · {planSlab?.name ?? '—'}
            </p>
            <p className="text-xs text-stone-500">Cash discount first, then interest — sorted by bill day</p>
          </div>
          <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white">
            {unifiedRows.length}
          </span>
        </div>
        {unifiedRows.length > 0 ? (
          <MfgResponsiveTable className="border-0 shadow-none rounded-none">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50/50 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <th className="py-3 px-4 text-left">Type</th>
                  <th className="py-3 px-4 text-left">Slab name</th>
                  <th className="py-3 px-4 text-left">Bill days</th>
                  <th className="py-3 px-4 text-right">Rate</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {unifiedRows.map((row) => (
                  <tr
                    key={row.key}
                    className={cn(
                      'hover:bg-stone-50/70',
                      editingKey === row.key && 'bg-emerald-50/40',
                    )}
                  >
                    <td className="py-3 px-4">
                      <span
                        className={cn(
                          'inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                          row.kind === 'discount'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-red-100 text-red-900',
                        )}
                      >
                        {row.kind === 'discount' ? 'Cash discount' : 'Interest'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-stone-900">{row.name}</td>
                    <td className="py-3 px-4 text-stone-600">{row.timeline}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">{row.rateLabel}</td>
                    <td className="py-3 px-4">
                      <FinanceRowActions
                        isActive={row.isActive}
                        disabled={saveSlab.isPending || toggleRow.isPending}
                        onEdit={() => loadRow(row)}
                        onToggle={() => toggleRow.mutate(row)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        ) : (
          <p className="px-4 py-10 text-center text-sm text-stone-500">
            No slabs yet — add a cash discount or interest slab below.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/50 p-4 space-y-3">
        <p className="text-sm font-semibold text-stone-800">
          {editingKey ? 'Edit slab' : 'Add slab'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MfgField label="Type">
            <MfgSelect
              value={form.kind}
              onChange={(e) => onKindChange(e.target.value as PaymentSlabKind)}
            >
              <option value="discount">Cash discount</option>
              <option value="interest">Interest (late pay)</option>
            </MfgSelect>
          </MfgField>
          <div className="sm:col-span-2">
            <MfgField label="Slab name" hint="Pick a preset or type your own — editable anytime">
              <MfgInput
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={
                  form.kind === 'discount'
                    ? 'Within 7 days · 3% discount'
                    : 'Day 31+ · 18% interest'
                }
                list="mfg-slab-name-presets"
              />
              <datalist id="mfg-slab-name-presets">
                {slabNameSuggestions.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </MfgField>
            {form.kind === 'discount' ? (
              <PresetChips
                labels={DISCOUNT_SLAB_PRESETS.map((p) => p.name)}
                active={form.name}
                onPick={(name) => {
                  const preset = DISCOUNT_SLAB_PRESETS.find((p) => p.name === name);
                  if (preset) applyDiscountPreset(preset);
                }}
              />
            ) : (
              <PresetChips
                labels={INTEREST_SLAB_PRESETS.map((p) => p.name)}
                active={form.name}
                onPick={(name) => {
                  const preset = INTEREST_SLAB_PRESETS.find((p) => p.name === name);
                  if (preset) applyInterestPreset(preset);
                }}
              />
            )}
            {unifiedRows.some((r) => r.name && !slabNameSuggestions.includes(r.name)) ? (
              <PresetChips
                labels={unifiedRows
                  .map((r) => r.name)
                  .filter((n) => !DISCOUNT_SLAB_PRESETS.some((p) => p.name === n) && !INTEREST_SLAB_PRESETS.some((p) => p.name === n))}
                active={form.name}
                onPick={pickSlabName}
              />
            ) : null}
          </div>
          {form.kind === 'discount' ? (
            <>
              <MfgField label="Pay within (bill days)">
                <MfgInput
                  type="number"
                  min={1}
                  value={form.maxDays}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      maxDays: e.target.value,
                      name: f.name || `Within ${e.target.value} days · ${f.discountPercent}% discount`,
                    }))
                  }
                />
              </MfgField>
              <MfgField label="Discount (%)">
                <MfgInput
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.discountPercent}
                  onChange={(e) => setForm((f) => ({ ...f, discountPercent: e.target.value }))}
                />
              </MfgField>
            </>
          ) : (
            <>
              <MfgField label="From bill day">
                <MfgInput
                  type="number"
                  min={discountWindow + 1}
                  value={form.startBillDay}
                  onChange={(e) => setForm((f) => ({ ...f, startBillDay: e.target.value }))}
                />
              </MfgField>
              <MfgField label="To bill day (empty = ∞)">
                <MfgInput
                  type="number"
                  min={Number(form.startBillDay) || discountWindow + 1}
                  value={form.endBillDay}
                  onChange={(e) => setForm((f) => ({ ...f, endBillDay: e.target.value }))}
                  placeholder="∞"
                />
              </MfgField>
              <MfgField label="Interest (% p.a.)">
                <MfgInput
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.annualRatePercent}
                  onChange={(e) => setForm((f) => ({ ...f, annualRatePercent: e.target.value }))}
                />
              </MfgField>
            </>
          )}
        </div>
        {form.kind === 'interest' && discountWindow > 0 ? (
          <p className="text-[11px] text-stone-500">
            Last discount ends day {discountWindow}. Interest must start day {discountWindow + 1} or later.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <MfgBtn size="sm" onClick={() => saveSlab.mutate()} disabled={saveSlab.isPending}>
            {editingKey ? <Pencil size={14} /> : <Plus size={14} />}
            {editingKey ? 'Save changes' : 'Add slab'}
          </MfgBtn>
          {editingKey ? (
            <MfgBtn size="sm" variant="secondary" onClick={resetForm}>
              <X size={14} /> Cancel
            </MfgBtn>
          ) : null}
        </div>
      </div>
    </MfgCard>
  );
}
