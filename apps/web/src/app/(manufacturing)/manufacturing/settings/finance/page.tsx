'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, Pencil, Plus, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';
import { PaymentSlabsPanel } from '@/components/manufacturing/payment-slabs-panel';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgResponsiveTable,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type FinanceConfig = {
  enableOverdueInterest: boolean;
  enableCashDiscount: boolean;
  defaultAnnualRate: number;
  graceDaysAfterDue: number;
  minInterestAmount: number;
  creditNoteValidityDays: number;
};

type CashDiscountSlab = {
  id: string;
  name: string;
  maxDays: number;
  discountPercent: number;
  sortOrder: number;
  isActive: boolean;
};

type InterestSlabTier = {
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
  tiers?: InterestSlabTier[];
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
  enableCashDiscount: true,
  defaultAnnualRate: 18,
  graceDaysAfterDue: 0,
  minInterestAmount: 1,
  creditNoteValidityDays: 90,
};

const SCHEME_TYPES = [
  { id: 'VALUE_TARGET', label: 'Value target reward (₹)' },
  { id: 'QTY_TARGET', label: 'Quantity target (kg)' },
] as const;

/** User-facing: only 2 choices — backend still uses grant types. */
const FREE_ITEM_CHOICES = [
  {
    id: 'SAME_AS_BOUGHT' as const,
    label: 'Same item they bought',
    hint: 'Buy 500g → free 500g. Buy 1kg → free 1kg.',
  },
  {
    id: 'FIXED_FREE' as const,
    label: 'Fixed free item (always this SKU)',
    hint: 'Example: buy any honey pack → always free 250g jar.',
  },
] as const;

function parseFinanceConfig(raw: unknown): FinanceConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enableOverdueInterest: o.enableOverdueInterest === true,
    enableCashDiscount: o.enableCashDiscount !== false,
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
    return `Each paid bill ≥ ${formatInr(s.targetValue ?? 0)} taxable → ${formatInr(s.rewardAmount ?? 0)}`;
  }
  return `Each paid bill ≥ ${s.targetQtyKg ?? '?'} kg → ${formatInr(s.rewardAmount ?? 0)}`;
}

function toDateInput(v?: string | null) {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function FinanceTableShell({
  title,
  subtitle,
  count,
  accent,
  children,
}: {
  title: string;
  subtitle?: string;
  count: number;
  accent: 'emerald' | 'violet' | 'amber';
  children: ReactNode;
}) {
  const accentBar = {
    emerald: 'from-emerald-600 to-teal-600',
    violet: 'from-violet-600 to-purple-600',
    amber: 'from-amber-500 to-orange-500',
  }[accent];
  return (
    <div className="rounded-2xl border border-stone-200/90 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3 bg-gradient-to-r from-stone-50/90 to-white">
        <div>
          <p className="text-sm font-semibold text-stone-900">{title}</p>
          {subtitle ? <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p> : null}
        </div>
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-white bg-gradient-to-r',
            accentBar,
          )}
        >
          {count} {count === 1 ? 'row' : 'rows'}
        </span>
      </div>
      {children}
    </div>
  );
}

function FinanceRowActions({
  onEdit,
  onToggle,
  isActive,
  disabled,
}: {
  onEdit: () => void;
  onToggle: () => void;
  isActive: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        title="Edit"
        disabled={disabled}
        onClick={onEdit}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50 disabled:opacity-50"
      >
        <Pencil size={14} />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'rounded-lg px-2.5 py-1.5 text-xs font-semibold min-w-[4.5rem]',
          isActive
            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200/80'
            : 'bg-stone-100 text-stone-500 hover:bg-stone-200/80',
        )}
      >
        {isActive ? 'Active' : 'Off'}
      </button>
    </div>
  );
}

function FinanceFormPanel({
  title,
  editing,
  onCancel,
  children,
  accent,
}: {
  title: string;
  editing: boolean;
  onCancel?: () => void;
  children: ReactNode;
  accent: 'emerald' | 'violet' | 'amber';
}) {
  const border = {
    emerald: 'border-emerald-200/80 bg-emerald-50/30',
    violet: 'border-violet-200/80 bg-violet-50/20',
    amber: 'border-amber-200/80 bg-amber-50/30',
  }[accent];
  return (
    <div className={cn('rounded-2xl border p-4 space-y-3', border)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-900">
          {editing ? `Edit — ${title}` : `Create — ${title}`}
        </p>
        {editing && onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 hover:bg-white/80"
          >
            <X size={14} /> Cancel
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export default function ManufacturingFinanceSettingsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'credit' | 'freeQty' | 'schemes'>('credit');
  const [editingFreeId, setEditingFreeId] = useState<string | null>(null);
  const [editingSchemeId, setEditingSchemeId] = useState<string | null>(null);
  const [config, setConfig] = useState<FinanceConfig>(DEFAULT_CONFIG);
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
    /** empty = all variants of product; set = only this SKU counts toward buy qty */
    buyVariantId: '',
    /** SAME_AS_BOUGHT | FIXED_FREE (UI only; mapped on save) */
    freeChoice: 'SAME_AS_BOUGHT' as 'SAME_AS_BOUGHT' | 'FIXED_FREE',
    freeTenantProductId: '',
    freeVariantId: '',
    buyQty: '10',
    freeQty: '1',
    partnerKinds: ['DEALER', 'DISTRIBUTOR'] as string[],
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
    queryFn: () => manufacturingApi.inventory({ kind: 'FINISHED_GOOD' }),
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

  const selectedBuyProduct = useMemo(
    () => productOptions.find((p) => p.id === freeForm.buyTenantProductId),
    [productOptions, freeForm.buyTenantProductId],
  );

  const buyProductVariants = useMemo(
    () => variantOptions.filter((v) => v.productId === freeForm.buyTenantProductId),
    [variantOptions, freeForm.buyTenantProductId],
  );

  const freeSchemePreview = useMemo(() => {
    if (!freeForm.buyTenantProductId) return null;
    const productName = selectedBuyProduct?.label.split(' · ')[0] ?? 'product';
    const buyTarget =
      freeForm.buyVariantId
        ? buyProductVariants.find((v) => v.id === freeForm.buyVariantId)?.label ?? 'one SKU'
        : `any pack of ${productName}`;
    const buyN = Number(freeForm.buyQty) || 1;
    const freeN = Number(freeForm.freeQty) || 1;
    let freeWhat = 'same pack they purchased';
    if (freeForm.freeChoice === 'FIXED_FREE') {
      const freeSku = variantOptions.find((v) => v.id === freeForm.freeVariantId);
      const freeProd = productOptions.find((p) => p.id === freeForm.freeTenantProductId);
      freeWhat = freeSku?.label.split(' — ').pop() ?? freeProd?.label.split(' · ')[0] ?? 'selected free item';
    }
    const partners =
      freeForm.partnerKinds.length === 0
        ? 'all partners'
        : freeForm.partnerKinds.join(' / ');
    return `When ${partners} buy ${buyN} × ${buyTarget} → add ${freeN} × ${freeWhat} free on bill (₹0, GST on paid qty only).`;
  }, [freeForm, selectedBuyProduct, buyProductVariants, variantOptions, productOptions]);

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

  const cashDiscountSlabs = (
    (settingsQ.data as { cashDiscountSlabs?: CashDiscountSlab[] })?.cashDiscountSlabs ?? []
  ) as CashDiscountSlab[];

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

  const resetSchemeForm = () => {
    setEditingSchemeId(null);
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
  };

  const loadSchemeForEdit = (s: SalesScheme) => {
    setEditingSchemeId(s.id);
    setSchemeForm({
      name: s.name,
      schemeType: s.schemeType,
      windowDays: String(s.windowDays ?? 30),
      targetValue: s.targetValue != null ? String(s.targetValue) : '',
      targetQtyKg: s.targetQtyKg != null ? String(s.targetQtyKg) : '',
      rewardAmount: s.rewardAmount != null ? String(s.rewardAmount) : '',
      partnerKinds: s.partnerKinds ?? [],
      validFrom: toDateInput(s.validFrom),
      validTo: toDateInput(s.validTo),
      notes: s.notes ?? '',
    });
  };

  const saveScheme = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        name: schemeForm.name.trim(),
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
      if (editingSchemeId) {
        return manufacturingApi.updateSalesScheme(editingSchemeId, body);
      }
      body.schemeType = schemeForm.schemeType;
      return manufacturingApi.createSalesScheme(body);
    },
    onSuccess: () => {
      toast.success(editingSchemeId ? 'Reward scheme updated' : 'Reward scheme created');
      resetSchemeForm();
      qc.invalidateQueries({ queryKey: ['mfg-sales-schemes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not save scheme'),
  });

  const toggleRewardScheme = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      manufacturingApi.updateSalesScheme(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-sales-schemes'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const resetFreeForm = () => {
    setEditingFreeId(null);
    setFreeForm({
      name: '',
      buyTenantProductId: '',
      buyVariantId: '',
      freeChoice: 'SAME_AS_BOUGHT',
      freeTenantProductId: '',
      freeVariantId: '',
      buyQty: '10',
      freeQty: '1',
      partnerKinds: ['DEALER', 'DISTRIBUTOR'],
      validFrom: '',
      validTo: '',
      notes: '',
    });
  };

  const loadFreeForEdit = (s: FreeItemScheme) => {
    setEditingFreeId(s.id);
    setFreeForm({
      name: s.name,
      buyTenantProductId: s.buyTenantProductId ?? '',
      buyVariantId: s.buyVariantId ?? '',
      freeChoice: s.freeGrantType === 'SAME_AS_BOUGHT' ? 'SAME_AS_BOUGHT' : 'FIXED_FREE',
      freeTenantProductId: s.freeTenantProductId ?? '',
      freeVariantId: s.freeVariantId ?? '',
      buyQty: String(s.buyQty),
      freeQty: String(s.freeQty),
      partnerKinds: s.partnerKinds?.length ? s.partnerKinds : ['DEALER', 'DISTRIBUTOR'],
      validFrom: toDateInput(s.validFrom),
      validTo: toDateInput(s.validTo),
      notes: s.notes ?? '',
    });
  };

  const buildFreeSchemeBody = () => {
    const freeGrantType =
      freeForm.freeChoice === 'SAME_AS_BOUGHT' ? 'SAME_AS_BOUGHT' : 'SPECIFIC_VARIANT';
    const body: Record<string, unknown> = {
      name: freeForm.name.trim(),
      buyTenantProductId: freeForm.buyTenantProductId || undefined,
      buyVariantId: freeForm.buyVariantId || undefined,
      freeGrantType,
      buyQty: Number(freeForm.buyQty) || 1,
      freeQty: Number(freeForm.freeQty) || 1,
      partnerKinds: freeForm.partnerKinds.length ? freeForm.partnerKinds : undefined,
      validFrom: freeForm.validFrom || undefined,
      validTo: freeForm.validTo || undefined,
      notes: freeForm.notes.trim() || undefined,
    };
    if (freeForm.freeChoice === 'FIXED_FREE') {
      if (!freeForm.freeVariantId) throw new Error('Select which item is given free');
      body.freeVariantId = freeForm.freeVariantId;
      const freeVar = variantOptions.find((v) => v.id === freeForm.freeVariantId);
      if (freeVar) body.freeTenantProductId = freeVar.productId;
    }
    return body;
  };

  const saveFreeScheme = useMutation({
    mutationFn: () => {
      const body = buildFreeSchemeBody();
      if (editingFreeId) {
        return manufacturingApi.updateFreeItemScheme(editingFreeId, body);
      }
      return manufacturingApi.createFreeItemScheme(body);
    },
    onSuccess: () => {
      toast.success(editingFreeId ? 'Free qty scheme updated' : 'Free qty scheme created');
      resetFreeForm();
      qc.invalidateQueries({ queryKey: ['mfg-free-item-schemes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not save scheme'),
  });

  const toggleFreeScheme = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      manufacturingApi.updateFreeItemScheme(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-free-item-schemes'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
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
        subtitle="Payment slabs · dealer sales schemes"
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
          Payment plan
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
          Free qty schemes{freeSchemes.length ? ` (${freeSchemes.length})` : ''}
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
          Reward schemes (₹){schemes.length ? ` (${schemes.length})` : ''}
        </button>
      </div>

      {activeTab === 'credit' ? (
      <>
      <PaymentSlabsPanel
        cashDiscountSlabs={cashDiscountSlabs}
        interestSlabs={slabs}
      />

      <MfgCard padding="sm" className="space-y-3">
        <p className="text-sm font-semibold text-stone-900">Other settings</p>
        <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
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
          Save
        </MfgBtn>
      </MfgCard>
      </>
      ) : null}

      {activeTab === 'freeQty' ? (
      <MfgCard padding="sm" className="space-y-4">
        <div className="rounded-lg border border-violet-200 bg-violet-50/80 px-3 py-2 text-xs text-violet-950 space-y-1">
          <p className="font-semibold">Free qty on bill (stock) — not ₹ reward</p>
          <p>
            Bill lo paid items meeda GST. Free line ₹0 ga add avutundi. Reward schemes (₹) vere tab lo.
          </p>
          <p className="text-violet-800">
            <strong>Example:</strong> Buy 10 honey (any size) → 1 jar free. Or buy 10 × 500g → 1 × 500g free.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Gift size={18} className="text-violet-700" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-stone-900">Buy X · get Y free</p>
            <p className="text-xs text-stone-500">3 steps below — preview shows exact rule</p>
          </div>
        </div>

        <FinanceTableShell
          title="Active free qty schemes"
          subtitle="Stock movement on bill · ₹0 free lines"
          count={freeSchemes.length}
          accent="violet"
        >
          {freeSchemes.length > 0 ? (
            <MfgResponsiveTable className="border-0 shadow-none rounded-none">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-stone-100 bg-violet-50/40 text-xs font-semibold uppercase tracking-wide text-stone-500">
                    <th className="py-3 px-4 text-left">Scheme</th>
                    <th className="py-3 px-4 text-left">Rule</th>
                    <th className="py-3 px-4 text-left">Partners</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {freeSchemes.map((s) => (
                    <tr
                      key={s.id}
                      className={cn(
                        'hover:bg-violet-50/30 transition-colors',
                        editingFreeId === s.id && 'bg-violet-50/60',
                      )}
                    >
                      <td className="py-3 px-4 font-medium text-stone-900">{s.name}</td>
                      <td className="py-3 px-4 text-xs text-stone-600 max-w-md">
                        {freeItemSummary(s, productOptions, variantOptions)}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-500">
                        {s.partnerKinds?.length ? s.partnerKinds.join(', ') : 'All'}
                      </td>
                      <td className="py-3 px-4">
                        <FinanceRowActions
                          isActive={s.isActive}
                          disabled={toggleFreeScheme.isPending || saveFreeScheme.isPending}
                          onEdit={() => loadFreeForEdit(s)}
                          onToggle={() => toggleFreeScheme.mutate({ id: s.id, isActive: !s.isActive })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MfgResponsiveTable>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-stone-500">No free qty schemes yet.</p>
          )}
        </FinanceTableShell>

        <FinanceFormPanel
          title="free qty scheme"
          editing={Boolean(editingFreeId)}
          onCancel={resetFreeForm}
          accent="violet"
        >
          <MfgField label="Scheme name">
            <MfgInput
              value={freeForm.name}
              onChange={(e) => setFreeForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Rose petal promo"
            />
          </MfgField>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50/50 p-3 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Step 1 — What must they buy?</p>
            <MfgField label="Product" hint="Usually pick product; all pack sizes count together">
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
            {freeForm.buyTenantProductId && buyProductVariants.length > 1 ? (
              <MfgField
                label="Which packs count toward buy qty?"
                hint="Most schemes: all sizes. Use one SKU only if rule is pack-specific."
              >
                <MfgSelect
                  value={freeForm.buyVariantId}
                  onChange={(e) => setFreeForm((f) => ({ ...f, buyVariantId: e.target.value }))}
                >
                  <option value="">All packs of this product (250g + 500g + …)</option>
                  {buyProductVariants.map((v) => (
                    <option key={v.id} value={v.id}>Only: {v.label}</option>
                  ))}
                </MfgSelect>
              </MfgField>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <MfgField label="Buy quantity (paid)" hint="How many paid units trigger one free set">
                <MfgInput
                  type="number"
                  min={1}
                  value={freeForm.buyQty}
                  onChange={(e) => setFreeForm((f) => ({ ...f, buyQty: e.target.value }))}
                />
              </MfgField>
            </div>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50/50 p-3 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Step 2 — What is free?</p>
            <div className="space-y-2">
              {FREE_ITEM_CHOICES.map((choice) => (
                <label
                  key={choice.id}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors',
                    freeForm.freeChoice === choice.id
                      ? 'border-violet-400 bg-violet-50/60'
                      : 'border-stone-200 bg-white hover:border-stone-300',
                  )}
                >
                  <input
                    type="radio"
                    name="freeChoice"
                    className="mt-0.5"
                    checked={freeForm.freeChoice === choice.id}
                    onChange={() =>
                      setFreeForm((f) => ({
                        ...f,
                        freeChoice: choice.id,
                        freeTenantProductId: '',
                        freeVariantId: '',
                      }))
                    }
                  />
                  <span>
                    <span className="text-sm font-medium text-stone-900">{choice.label}</span>
                    <span className="block text-xs text-stone-500 mt-0.5">{choice.hint}</span>
                  </span>
                </label>
              ))}
            </div>
            {freeForm.freeChoice === 'FIXED_FREE' ? (
              <MfgField label="Free item (SKU)" hint="This exact pack is added free every time">
                <MfgSelect
                  value={freeForm.freeVariantId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const v = variantOptions.find((x) => x.id === id);
                    setFreeForm((f) => ({
                      ...f,
                      freeVariantId: id,
                      freeTenantProductId: v?.productId ?? '',
                    }));
                  }}
                >
                  <option value="">Select free SKU…</option>
                  {variantOptions.map((v) => (
                    <option key={v.id} value={v.id}>{v.label}</option>
                  ))}
                </MfgSelect>
              </MfgField>
            ) : null}
            <MfgField label="Free quantity" hint="How many free units per buy set">
              <MfgInput
                type="number"
                min={1}
                value={freeForm.freeQty}
                onChange={(e) => setFreeForm((f) => ({ ...f, freeQty: e.target.value }))}
              />
            </MfgField>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50/50 p-3 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Step 3 — Who & when</p>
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
            <div className="grid gap-3 sm:grid-cols-2">
              <MfgField label="Valid from (optional)">
                <MfgInput type="date" value={freeForm.validFrom} onChange={(e) => setFreeForm((f) => ({ ...f, validFrom: e.target.value }))} />
              </MfgField>
              <MfgField label="Valid to (optional)">
                <MfgInput type="date" value={freeForm.validTo} onChange={(e) => setFreeForm((f) => ({ ...f, validTo: e.target.value }))} />
              </MfgField>
            </div>
          </div>

          {freeSchemePreview ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 text-sm text-emerald-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 mb-1">Preview</p>
              {freeSchemePreview}
            </div>
          ) : null}
          <MfgBtn
            size="sm"
            onClick={() => saveFreeScheme.mutate()}
            disabled={
              !freeForm.name.trim() ||
              !freeForm.buyTenantProductId ||
              (freeForm.freeChoice === 'FIXED_FREE' && !freeForm.freeVariantId) ||
              saveFreeScheme.isPending
            }
          >
            {editingFreeId ? <Pencil size={14} /> : <Plus size={14} />}
            {editingFreeId ? 'Save changes' : 'Create free qty scheme'}
          </MfgBtn>
        </FinanceFormPanel>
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
            <p className="text-xs text-stone-500">Every qualifying paid bill earns ₹ reward (not once per window)</p>
          </div>
        </div>

        <FinanceTableShell
          title="Commercial reward schemes"
          subtitle="₹ reward per paid bill that meets target · GST unchanged"
          count={schemes.length}
          accent="amber"
        >
          {schemes.length > 0 ? (
            <MfgResponsiveTable className="border-0 shadow-none rounded-none">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-stone-100 bg-amber-50/50 text-xs font-semibold uppercase tracking-wide text-stone-500">
                    <th className="py-3 px-4 text-left">Scheme</th>
                    <th className="py-3 px-4 text-left">Type</th>
                    <th className="py-3 px-4 text-left">Summary</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {schemes.map((s) => (
                    <tr
                      key={s.id}
                      className={cn(
                        'hover:bg-amber-50/30 transition-colors',
                        editingSchemeId === s.id && 'bg-amber-50/60',
                      )}
                    >
                      <td className="py-3 px-4 font-medium text-stone-900">{s.name}</td>
                      <td className="py-3 px-4">
                        <MfgStatusChip status={s.schemeType} />
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600">{schemeSummary(s, variantOptions)}</td>
                      <td className="py-3 px-4">
                        <FinanceRowActions
                          isActive={s.isActive}
                          disabled={toggleRewardScheme.isPending || saveScheme.isPending}
                          onEdit={() => loadSchemeForEdit(s)}
                          onToggle={() => toggleRewardScheme.mutate({ id: s.id, isActive: !s.isActive })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MfgResponsiveTable>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-stone-500">No reward schemes yet.</p>
          )}
        </FinanceTableShell>

        <FinanceFormPanel
          title="reward scheme"
          editing={Boolean(editingSchemeId)}
          onCancel={resetSchemeForm}
          accent="amber"
        >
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
                disabled={Boolean(editingSchemeId)}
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
              <MfgField label="Min bill taxable value (₹)" hint="Each paid bill at or above this ex-GST value earns the reward">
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
              <MfgField label="Min bill qty (kg)" hint="Each paid bill at or above this qty earns the reward">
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
            onClick={() => saveScheme.mutate()}
            disabled={!schemeForm.name.trim() || saveScheme.isPending}
          >
            {editingSchemeId ? <Pencil size={14} /> : <Plus size={14} />}
            {editingSchemeId ? 'Save changes' : 'Create scheme'}
          </MfgBtn>
        </FinanceFormPanel>
      </MfgCard>
      ) : null}
    </div>
  );
}
