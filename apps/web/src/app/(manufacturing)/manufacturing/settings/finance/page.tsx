'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, Plus, Percent, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type FinanceConfig = {
  enableOverdueInterest: boolean;
  defaultAnnualRate: number;
  graceDaysAfterDue: number;
  minInterestAmount: number;
  creditNoteValidityDays: number;
};

type InterestSlab = {
  id: string;
  name: string;
  annualRate: number;
  graceDaysAfterDue: number;
  isDefault: boolean;
  isActive: boolean;
};

type FreeItemScheme = {
  id: string;
  name: string;
  buyTenantProductId?: string | null;
  buyVariantId?: string | null;
  freeGrantType: 'SAME_AS_BOUGHT' | 'OTHER_PRODUCT' | 'SPECIFIC_VARIANT';
  freeTenantProductId?: string | null;
  freeVariantId?: string | null;
  buyQty: number;
  freeQty: number;
  partnerKinds: string[];
  validFrom?: string | null;
  validTo?: string | null;
  isActive: boolean;
  notes?: string | null;
};

type SalesScheme = {
  id: string;
  name: string;
  schemeType: 'VALUE_TARGET' | 'QTY_TARGET';
  partnerKinds: string[];
  windowDays: number;
  targetValue?: number | null;
  targetQtyKg?: number | null;
  buyQty?: number | null;
  freeQty?: number | null;
  variantId?: string | null;
  freeVariantId?: string | null;
  rewardAmount?: number | null;
  validFrom?: string | null;
  validTo?: string | null;
  isActive: boolean;
  notes?: string | null;
};

const DEFAULT_CONFIG: FinanceConfig = {
  enableOverdueInterest: false,
  defaultAnnualRate: 18,
  graceDaysAfterDue: 0,
  minInterestAmount: 1,
  creditNoteValidityDays: 90,
};

const SCHEME_TYPES = [
  { id: 'VALUE_TARGET', label: 'Value target reward (₹)' },
  { id: 'QTY_TARGET', label: 'Quantity target (kg)' },
] as const;

const FREE_GRANT_TYPES = [
  { id: 'SAME_AS_BOUGHT', label: 'Same item as purchased (any variant)' },
  { id: 'OTHER_PRODUCT', label: 'Another product (pick SKU optional)' },
  { id: 'SPECIFIC_VARIANT', label: 'Specific free SKU' },
] as const;

function parseFinanceConfig(raw: unknown): FinanceConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enableOverdueInterest: o.enableOverdueInterest === true,
    defaultAnnualRate: Number(o.defaultAnnualRate) || DEFAULT_CONFIG.defaultAnnualRate,
    graceDaysAfterDue: Number(o.graceDaysAfterDue) || 0,
    minInterestAmount: Number(o.minInterestAmount) ?? DEFAULT_CONFIG.minInterestAmount,
    creditNoteValidityDays: Number(o.creditNoteValidityDays) || DEFAULT_CONFIG.creditNoteValidityDays,
  };
}

function freeItemSummary(
  s: FreeItemScheme,
  productOptions: Array<{ id: string; label: string }>,
  variantOptions: Array<{ id: string; label: string }>,
) {
  const buy =
    productOptions.find((p) => p.id === s.buyTenantProductId)?.label ??
    variantOptions.find((v) => v.id === s.buyVariantId)?.label ??
    'Product';
  const free =
    s.freeGrantType === 'SAME_AS_BOUGHT'
      ? 'same as bought'
      : s.freeGrantType === 'OTHER_PRODUCT'
        ? productOptions.find((p) => p.id === s.freeTenantProductId)?.label ?? 'other product'
        : variantOptions.find((v) => v.id === s.freeVariantId)?.label ?? 'SKU';
  const scope = s.buyTenantProductId ? 'all variants' : 'one SKU';
  return `Buy ${s.buyQty} (${buy}, ${scope}) → free ${s.freeQty} (${free})`;
}

function schemeSummary(s: SalesScheme, _variantOptions: Array<{ id: string; label: string }>) {
  if (s.schemeType === 'VALUE_TARGET') {
    return `Taxable target ${formatInr(s.targetValue ?? 0)} · reward ${formatInr(s.rewardAmount ?? 0)}`;
  }
  return `Target ${s.targetQtyKg ?? '?'} kg · reward ${formatInr(s.rewardAmount ?? 0)}`;
}

export default function ManufacturingFinanceSettingsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'credit' | 'freeQty' | 'schemes'>('credit');
  const [config, setConfig] = useState<FinanceConfig>(DEFAULT_CONFIG);
  const [slabForm, setSlabForm] = useState({
    name: '',
    annualRate: '18',
    graceDaysAfterDue: '0',
    isDefault: false,
  });
  const [schemeForm, setSchemeForm] = useState({
    name: '',
    schemeType: 'VALUE_TARGET' as SalesScheme['schemeType'],
    windowDays: '30',
    targetValue: '',
    targetQtyKg: '',
    rewardAmount: '',
    partnerKinds: [] as string[],
    validFrom: '',
    validTo: '',
    notes: '',
  });
  const [freeForm, setFreeForm] = useState({
    name: '',
    buyTenantProductId: '',
    buyVariantId: '',
    freeGrantType: 'SAME_AS_BOUGHT' as FreeItemScheme['freeGrantType'],
    freeTenantProductId: '',
    freeVariantId: '',
    buyQty: '1',
    freeQty: '1',
    partnerKinds: [] as string[],
    validFrom: '',
    validTo: '',
    notes: '',
  });

  const settingsQ = useQuery({
    queryKey: ['mfg-finance-settings'],
    queryFn: manufacturingApi.financeSettings,
  });

  const schemesQ = useQuery({
    queryKey: ['mfg-sales-schemes'],
    queryFn: () => manufacturingApi.salesSchemes(),
  });

  const freeSchemesQ = useQuery({
    queryKey: ['mfg-free-item-schemes'],
    queryFn: () => manufacturingApi.freeItemSchemes(),
  });

  const invQ = useQuery({
    queryKey: ['mfg-inv-fg-schemes'],
    queryFn: () => manufacturingApi.inventory('FINISHED_GOOD'),
  });

  const productOptions = useMemo(() => {
    const items = (invQ.data?.items ?? []) as Array<{
      productId: string;
      code: string;
      name: string;
      variants: Array<{ variantId: string; variantName: string; sku: string | null }>;
    }>;
    return items.map((p) => ({
      id: p.productId,
      label: `${p.name} (${p.code}) · ${p.variants.length} variant(s)`,
      variants: p.variants,
    }));
  }, [invQ.data]);

  const variantOptions = useMemo(() => {
    return productOptions.flatMap((p) =>
      p.variants.map((v) => ({
        id: v.variantId,
        productId: p.id,
        label: `${p.label.split(' · ')[0]} — ${v.variantName} (${v.sku ?? ''})`,
      })),
    );
  }, [productOptions]);

  useEffect(() => {
    const data = settingsQ.data;
    if (!data) return;
    const raw =
      (data as { financeConfig?: unknown }).financeConfig ??
      (data as { settings?: unknown }).settings ??
      data;
    setConfig(parseFinanceConfig(raw));
  }, [settingsQ.data]);

  const slabs = (
    (settingsQ.data as { interestSlabs?: InterestSlab[] })?.interestSlabs ??
    (settingsQ.data as { slabs?: InterestSlab[] })?.slabs ??
    []
  ) as InterestSlab[];

  const schemes = (schemesQ.data?.schemes ?? []) as SalesScheme[];
  const freeSchemes = (freeSchemesQ.data?.schemes ?? []) as FreeItemScheme[];

  const saveSettings = useMutation({
    mutationFn: () => manufacturingApi.updateFinanceSettings(config),
    onSuccess: () => {
      toast.success('Finance settings saved');
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const createSlab = useMutation({
    mutationFn: () =>
      manufacturingApi.createInterestSlab({
        name: slabForm.name.trim(),
        annualRate: Number(slabForm.annualRate),
        graceDaysAfterDue: Number(slabForm.graceDaysAfterDue),
        isDefault: slabForm.isDefault,
      }),
    onSuccess: () => {
      toast.success('Interest slab created');
      setSlabForm({ name: '', annualRate: '18', graceDaysAfterDue: '0', isDefault: false });
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not create slab'),
  });

  const toggleSlab = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      manufacturingApi.updateInterestSlab(id, { isActive }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mfg-finance-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const createScheme = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        name: schemeForm.name.trim(),
        schemeType: schemeForm.schemeType,
        windowDays: Number(schemeForm.windowDays) || 30,
        partnerKinds: schemeForm.partnerKinds.length ? schemeForm.partnerKinds : undefined,
        validFrom: schemeForm.validFrom || undefined,
        validTo: schemeForm.validTo || undefined,
        notes: schemeForm.notes.trim() || undefined,
      };
      if (schemeForm.schemeType === 'VALUE_TARGET') {
        body.targetValue = Number(schemeForm.targetValue);
        body.rewardAmount = Number(schemeForm.rewardAmount);
      } else {
        body.targetQtyKg = Number(schemeForm.targetQtyKg);
        body.rewardAmount = Number(schemeForm.rewardAmount);
      }
      return manufacturingApi.createSalesScheme(body);
    },
    onSuccess: () => {
      toast.success('Sales scheme created');
      setSchemeForm({
        name: '',
        schemeType: 'VALUE_TARGET',
        windowDays: '30',
        targetValue: '',
        targetQtyKg: '',
        rewardAmount: '',
        partnerKinds: [],
        validFrom: '',
        validTo: '',
        notes: '',
      });
      qc.invalidateQueries({ queryKey: ['mfg-sales-schemes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not create scheme'),
  });

  const createFreeScheme = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        name: freeForm.name.trim(),
        buyTenantProductId: freeForm.buyTenantProductId || undefined,
        buyVariantId: freeForm.buyVariantId || undefined,
        freeGrantType: freeForm.freeGrantType,
        buyQty: Number(freeForm.buyQty) || 1,
        freeQty: Number(freeForm.freeQty) || 1,
        partnerKinds: freeForm.partnerKinds.length ? freeForm.partnerKinds : undefined,
        validFrom: freeForm.validFrom || undefined,
        validTo: freeForm.validTo || undefined,
        notes: freeForm.notes.trim() || undefined,
      };
      if (freeForm.freeGrantType === 'OTHER_PRODUCT') {
        body.freeTenantProductId = freeForm.freeTenantProductId;
        if (freeForm.freeVariantId) body.freeVariantId = freeForm.freeVariantId;
      }
      if (freeForm.freeGrantType === 'SPECIFIC_VARIANT') {
        body.freeVariantId = freeForm.freeVariantId;
      }
      return manufacturingApi.createFreeItemScheme(body);
    },
    onSuccess: () => {
      toast.success('Free qty scheme created');
      setFreeForm({
        name: '',
        buyTenantProductId: '',
        buyVariantId: '',
        freeGrantType: 'SAME_AS_BOUGHT',
        freeTenantProductId: '',
        freeVariantId: '',
        buyQty: '1',
        freeQty: '1',
        partnerKinds: [],
        validFrom: '',
        validTo: '',
        notes: '',
      });
      qc.invalidateQueries({ queryKey: ['mfg-free-item-schemes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not create scheme'),
  });

  const togglePartnerKind = (kind: string) => {
    setSchemeForm((prev) => ({
      ...prev,
      partnerKinds: prev.partnerKinds.includes(kind)
        ? prev.partnerKinds.filter((k) => k !== kind)
        : [...prev.partnerKinds, kind],
    }));
  };

  const toggleFreePartnerKind = (kind: string) => {
    setFreeForm((prev) => ({
      ...prev,
      partnerKinds: prev.partnerKinds.includes(kind)
        ? prev.partnerKinds.filter((k) => k !== kind)
        : [...prev.partnerKinds, kind],
    }));
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <MfgPageHeader
        eyebrow="Finance"
        title="Finance settings"
        subtitle="Credit & overdue interest · dealer sales schemes"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Finance settings' },
        ]}
      />

      <div className="flex gap-1 rounded-xl border border-stone-200 bg-stone-50/80 p-1 max-w-2xl">
        <button
          type="button"
          onClick={() => setActiveTab('credit')}
          className={cn(
            'flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'credit'
              ? 'bg-white text-emerald-900 shadow-sm'
              : 'text-stone-600 hover:text-stone-900',
          )}
        >
          Credit & overdue interest
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('freeQty')}
          className={cn(
            'flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'freeQty'
              ? 'bg-white text-emerald-900 shadow-sm'
              : 'text-stone-600 hover:text-stone-900',
          )}
        >
          Free qty schemes
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('schemes')}
          className={cn(
            'flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            activeTab === 'schemes'
              ? 'bg-white text-emerald-900 shadow-sm'
              : 'text-stone-600 hover:text-stone-900',
          )}
        >
          Reward schemes (₹)
        </button>
      </div>

      {activeTab === 'credit' ? (
      <>
      <MfgCard padding="sm" className="space-y-4">
        <div className="flex items-center gap-2">
          <Percent size={18} className="text-emerald-700" aria-hidden />
          <p className="text-sm font-semibold text-stone-900">Overdue interest</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            className="rounded border-stone-300"
            checked={config.enableOverdueInterest}
            onChange={(e) => setConfig((c) => ({ ...c, enableOverdueInterest: e.target.checked }))}
          />
          Enable overdue interest on open credit bills
        </label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MfgField label="Default annual rate (%)">
            <MfgInput
              type="number"
              min={0}
              step="0.01"
              value={String(config.defaultAnnualRate)}
              onChange={(e) => setConfig((c) => ({ ...c, defaultAnnualRate: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Grace days after due">
            <MfgInput
              type="number"
              min={0}
              value={String(config.graceDaysAfterDue)}
              onChange={(e) => setConfig((c) => ({ ...c, graceDaysAfterDue: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Min interest amount (₹)">
            <MfgInput
              type="number"
              min={0}
              step="0.01"
              value={String(config.minInterestAmount)}
              onChange={(e) => setConfig((c) => ({ ...c, minInterestAmount: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Scheme reward validity (days)">
            <MfgInput
              type="number"
              min={1}
              value={String(config.creditNoteValidityDays)}
              onChange={(e) =>
                setConfig((c) => ({ ...c, creditNoteValidityDays: Number(e.target.value) }))
              }
            />
          </MfgField>
        </div>
        <MfgBtn onClick={() => saveSettings.mutate()} disabled={saveSettings.isPending}>
          Save interest settings
        </MfgBtn>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-stone-900">Interest slabs</p>
            <p className="text-xs text-stone-500">Partner-specific rates · one default slab</p>
          </div>
        </div>

        {slabs.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-stone-200/80">
            <table className="w-full min-w-[520px] text-sm border-collapse">
              <thead className="bg-stone-50/95 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-2.5 px-3 text-left">Name</th>
                  <th className="py-2.5 px-3 text-right">Rate %</th>
                  <th className="py-2.5 px-3 text-right">Grace days</th>
                  <th className="py-2.5 px-3 text-left">Flags</th>
                  <th className="py-2.5 px-3 text-right">Active</th>
                </tr>
              </thead>
              <tbody>
                {slabs.map((s) => (
                  <tr key={s.id} className="border-t border-stone-100 hover:bg-stone-50/60">
                    <td className="py-2.5 px-3 font-medium text-stone-800">{s.name}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{s.annualRate}%</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{s.graceDaysAfterDue}</td>
                    <td className="py-2.5 px-3">
                      {s.isDefault ? <MfgStatusChip status="DEFAULT" /> : null}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        className={cn(
                          'rounded-lg px-2 py-1 text-xs font-medium',
                          s.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-500',
                        )}
                        onClick={() => toggleSlab.mutate({ id: s.id, isActive: !s.isActive })}
                        disabled={toggleSlab.isPending}
                      >
                        {s.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-stone-500">No interest slabs yet.</p>
        )}

        <div className="border-t border-stone-100 pt-4 space-y-3">
          <p className="text-xs font-semibold text-stone-700">Add slab</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MfgField label="Name">
              <MfgInput
                value={slabForm.name}
                onChange={(e) => setSlabForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Standard B2B"
              />
            </MfgField>
            <MfgField label="Annual rate (%)">
              <MfgInput
                type="number"
                min={0}
                value={slabForm.annualRate}
                onChange={(e) => setSlabForm((f) => ({ ...f, annualRate: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Grace days">
              <MfgInput
                type="number"
                min={0}
                value={slabForm.graceDaysAfterDue}
                onChange={(e) => setSlabForm((f) => ({ ...f, graceDaysAfterDue: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Default">
              <label className="flex min-h-[38px] items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="rounded border-stone-300"
                  checked={slabForm.isDefault}
                  onChange={(e) => setSlabForm((f) => ({ ...f, isDefault: e.target.checked }))}
                />
                Set as default
              </label>
            </MfgField>
          </div>
          <MfgBtn
            size="sm"
            onClick={() => createSlab.mutate()}
            disabled={!slabForm.name.trim() || createSlab.isPending}
          >
            <Plus size={14} /> Add slab
          </MfgBtn>
        </div>
      </MfgCard>
      </>
      ) : null}

      {activeTab === 'freeQty' ? (
      <MfgCard padding="sm" className="space-y-4">
        <div className="rounded-lg border border-violet-200 bg-violet-50/80 px-3 py-2 text-xs text-violet-950">
          <p className="font-semibold">Free item schemes (stock movement)</p>
          <p className="mt-1">
            Separate from ₹ reward schemes. Buy product applies to <strong>all variants</strong> of
            that item. Free line is added on bill at ₹0 — GST on paid qty only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Gift size={18} className="text-violet-700" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-stone-900">Buy X · get Y free</p>
            <p className="text-xs text-stone-500">Product-level · same or other free item</p>
          </div>
        </div>

        {freeSchemes.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-stone-200/80">
            <table className="w-full min-w-[560px] text-sm border-collapse">
              <thead className="bg-stone-50/95 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-2.5 px-3 text-left">Scheme</th>
                  <th className="py-2.5 px-3 text-left">Rule</th>
                  <th className="py-2.5 px-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {freeSchemes.map((s) => (
                  <tr key={s.id} className="border-t border-stone-100">
                    <td className="py-2.5 px-3 font-medium">{s.name}</td>
                    <td className="py-2.5 px-3 text-xs text-stone-600">
                      {freeItemSummary(s, productOptions, variantOptions)}
                    </td>
                    <td className="py-2.5 px-3">
                      <MfgStatusChip status={s.isActive ? 'AVAILABLE' : 'CANCELLED'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-stone-500">No free qty schemes yet.</p>
        )}

        <div className="border-t border-stone-100 pt-4 space-y-3">
          <p className="text-xs font-semibold text-stone-700">Create free qty scheme</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Name">
              <MfgInput
                value={freeForm.name}
                onChange={(e) => setFreeForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Rose petal promo"
              />
            </MfgField>
            <MfgField label="Buy product" hint="All variants of this product qualify">
              <MfgSelect
                value={freeForm.buyTenantProductId}
                onChange={(e) =>
                  setFreeForm((f) => ({
                    ...f,
                    buyTenantProductId: e.target.value,
                    buyVariantId: '',
                  }))
                }
              >
                <option value="">Select product…</option>
                {productOptions.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Or restrict to one SKU (optional)">
              <MfgSelect
                value={freeForm.buyVariantId}
                onChange={(e) => setFreeForm((f) => ({ ...f, buyVariantId: e.target.value }))}
              >
                <option value="">Any variant of product above</option>
                {variantOptions
                  .filter((v) => !freeForm.buyTenantProductId || v.productId === freeForm.buyTenantProductId)
                  .map((v) => (
                    <option key={v.id} value={v.id}>{v.label}</option>
                  ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Free item rule">
              <MfgSelect
                value={freeForm.freeGrantType}
                onChange={(e) =>
                  setFreeForm((f) => ({
                    ...f,
                    freeGrantType: e.target.value as FreeItemScheme['freeGrantType'],
                    freeTenantProductId: '',
                    freeVariantId: '',
                  }))
                }
              >
                {FREE_GRANT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </MfgSelect>
            </MfgField>
            {freeForm.freeGrantType === 'OTHER_PRODUCT' ? (
              <>
                <MfgField label="Free product">
                  <MfgSelect
                    value={freeForm.freeTenantProductId}
                    onChange={(e) =>
                      setFreeForm((f) => ({ ...f, freeTenantProductId: e.target.value, freeVariantId: '' }))
                    }
                  >
                    <option value="">Select product…</option>
                    {productOptions.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </MfgSelect>
                </MfgField>
                <MfgField label="Free SKU (optional)">
                  <MfgSelect
                    value={freeForm.freeVariantId}
                    onChange={(e) => setFreeForm((f) => ({ ...f, freeVariantId: e.target.value }))}
                  >
                    <option value="">Default variant</option>
                    {variantOptions
                      .filter((v) => v.productId === freeForm.freeTenantProductId)
                      .map((v) => (
                        <option key={v.id} value={v.id}>{v.label}</option>
                      ))}
                  </MfgSelect>
                </MfgField>
              </>
            ) : null}
            {freeForm.freeGrantType === 'SPECIFIC_VARIANT' ? (
              <MfgField label="Free SKU">
                <MfgSelect
                  value={freeForm.freeVariantId}
                  onChange={(e) => setFreeForm((f) => ({ ...f, freeVariantId: e.target.value }))}
                >
                  <option value="">Select SKU…</option>
                  {variantOptions.map((v) => (
                    <option key={v.id} value={v.id}>{v.label}</option>
                  ))}
                </MfgSelect>
              </MfgField>
            ) : null}
            <MfgField label="Buy quantity">
              <MfgInput
                type="number"
                min={1}
                value={freeForm.buyQty}
                onChange={(e) => setFreeForm((f) => ({ ...f, buyQty: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Free quantity">
              <MfgInput
                type="number"
                min={1}
                value={freeForm.freeQty}
                onChange={(e) => setFreeForm((f) => ({ ...f, freeQty: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Partner kinds">
              <div className="flex flex-wrap gap-2 min-h-[38px] items-center">
                {['DEALER', 'DISTRIBUTOR'].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => toggleFreePartnerKind(kind)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-medium',
                      freeForm.partnerKinds.includes(kind)
                        ? 'border-violet-700 bg-violet-50 text-violet-900'
                        : 'border-stone-200 text-stone-600',
                    )}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            </MfgField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Valid from">
              <MfgInput type="date" value={freeForm.validFrom} onChange={(e) => setFreeForm((f) => ({ ...f, validFrom: e.target.value }))} />
            </MfgField>
            <MfgField label="Valid to">
              <MfgInput type="date" value={freeForm.validTo} onChange={(e) => setFreeForm((f) => ({ ...f, validTo: e.target.value }))} />
            </MfgField>
          </div>
          <MfgBtn
            size="sm"
            onClick={() => createFreeScheme.mutate()}
            disabled={!freeForm.name.trim() || !freeForm.buyTenantProductId || createFreeScheme.isPending}
          >
            <Plus size={14} /> Create free qty scheme
          </MfgBtn>
        </div>
      </MfgCard>
      ) : null}

      {activeTab === 'schemes' ? (
      <MfgCard padding="sm" className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
          <p className="font-semibold">GST & income tax note</p>
          <p className="mt-1 text-amber-900/90">
            Scheme rewards are commercial benefits applied after invoice total. They do not reduce
            taxable value or output GST on the original or future invoices. Full reward amount is
            credited to the customer ledger (no ÷1.18 split).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tag size={18} className="text-emerald-700" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-stone-900">Commercial reward schemes</p>
            <p className="text-xs text-stone-500">Value / qty targets → ₹ ledger credit (not free stock)</p>
          </div>
        </div>

        {schemes.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-stone-200/80">
            <table className="w-full min-w-[560px] text-sm border-collapse">
              <thead className="bg-stone-50/95 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-2.5 px-3 text-left">Scheme</th>
                  <th className="py-2.5 px-3 text-left">Type</th>
                  <th className="py-2.5 px-3 text-left">Summary</th>
                  <th className="py-2.5 px-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {schemes.map((s) => (
                  <tr key={s.id} className="border-t border-stone-100 hover:bg-stone-50/60">
                    <td className="py-2.5 px-3 font-medium text-stone-800">{s.name}</td>
                    <td className="py-2.5 px-3">
                      <MfgStatusChip status={s.schemeType} />
                    </td>
                    <td className="py-2.5 px-3 text-xs text-stone-600">{schemeSummary(s, variantOptions)}</td>
                    <td className="py-2.5 px-3">
                      <MfgStatusChip status={s.isActive ? 'AVAILABLE' : 'CANCELLED'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-stone-500">No schemes configured.</p>
        )}

        <div className="border-t border-stone-100 pt-4 space-y-3">
          <p className="text-xs font-semibold text-stone-700">Create scheme</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Name">
              <MfgInput
                value={schemeForm.name}
                onChange={(e) => setSchemeForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Q4 volume bonus"
              />
            </MfgField>
            <MfgField label="Scheme type">
              <MfgSelect
                value={schemeForm.schemeType}
                onChange={(e) =>
                  setSchemeForm((f) => ({
                    ...f,
                    schemeType: e.target.value as SalesScheme['schemeType'],
                  }))
                }
              >
                {SCHEME_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Window (days)">
              <MfgInput
                type="number"
                min={1}
                value={schemeForm.windowDays}
                onChange={(e) => setSchemeForm((f) => ({ ...f, windowDays: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Partner kinds">
              <div className="flex flex-wrap gap-2 min-h-[38px] items-center">
                {['DEALER', 'DISTRIBUTOR'].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => togglePartnerKind(kind)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-medium',
                      schemeForm.partnerKinds.includes(kind)
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-stone-200 text-stone-600 hover:bg-stone-50',
                    )}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            </MfgField>
          </div>

          {schemeForm.schemeType === 'VALUE_TARGET' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <MfgField label="Target taxable value (₹)" hint="Ex-GST sales total in scheme window">
                <MfgInput
                  type="number"
                  min={0}
                  value={schemeForm.targetValue}
                  onChange={(e) => setSchemeForm((f) => ({ ...f, targetValue: e.target.value }))}
                />
              </MfgField>
              <MfgField label="Reward amount (₹)">
                <MfgInput
                  type="number"
                  min={0}
                  value={schemeForm.rewardAmount}
                  onChange={(e) => setSchemeForm((f) => ({ ...f, rewardAmount: e.target.value }))}
                />
              </MfgField>
            </div>
          ) : null}

          {schemeForm.schemeType === 'QTY_TARGET' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <MfgField label="Target qty (kg)">
                <MfgInput
                  type="number"
                  min={0}
                  value={schemeForm.targetQtyKg}
                  onChange={(e) => setSchemeForm((f) => ({ ...f, targetQtyKg: e.target.value }))}
                />
              </MfgField>
              <MfgField label="Reward amount (₹)">
                <MfgInput
                  type="number"
                  min={0}
                  value={schemeForm.rewardAmount}
                  onChange={(e) => setSchemeForm((f) => ({ ...f, rewardAmount: e.target.value }))}
                />
              </MfgField>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Valid from">
              <MfgInput
                type="date"
                value={schemeForm.validFrom}
                onChange={(e) => setSchemeForm((f) => ({ ...f, validFrom: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Valid to">
              <MfgInput
                type="date"
                value={schemeForm.validTo}
                onChange={(e) => setSchemeForm((f) => ({ ...f, validTo: e.target.value }))}
              />
            </MfgField>
          </div>
          <MfgField label="Notes">
            <MfgInput
              value={schemeForm.notes}
              onChange={(e) => setSchemeForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional internal notes"
            />
          </MfgField>
          <MfgBtn
            size="sm"
            onClick={() => createScheme.mutate()}
            disabled={!schemeForm.name.trim() || createScheme.isPending}
          >
            <Plus size={14} /> Create scheme
          </MfgBtn>
        </div>
      </MfgCard>
      ) : null}
    </div>
  );
}
