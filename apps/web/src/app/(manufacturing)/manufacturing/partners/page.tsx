'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Building2,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Shield,
  Store,
  Tractor,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { INDIAN_STATES } from '@/lib/indian-states';
import { getDistrictsForState } from '@/lib/indian-districts';
import { lookupPincodeMfg } from '@/lib/india/pincode';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgProgressBar,
  MfgSelect,
  MfgStatusChip,
  MfgResponsiveTable,
  MfgSectionHeader,
} from '@/components/manufacturing/manufacturing-ui';

type PartnerKind = 'supplier' | 'b2b_customer' | 'b2c_customer' | 'both';
type MainTab = 'suppliers' | 'customers';
type CustomerFilter = 'all' | 'b2b_customer' | 'b2c_customer' | 'over_credit';

type Partner = {
  id: string;
  code: string;
  displayName: string;
  legalName: string;
  mobile: string;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  partnerKind: PartnerKind;
  businessType: string;
  ledgerSide: 'payable' | 'receivable' | 'neutral';
  creditLimit: number;
  currentOutstanding: number;
  isOverCreditLimit: boolean;
  paymentTermsDays: number;
  isActive: boolean;
  customerStatus: string;
  isCustomer: boolean;
  isSupplier: boolean;
  trustPoints?: number;
  trustLevel?: string;
  billingAddress?: {
    addressLine1?: string;
    city?: string | null;
    district?: string | null;
    state?: string | null;
    pincode?: string | null;
  } | null;
  mfgFinance?: {
    interestSlabId?: string | null;
    interestEnabled?: boolean;
    dealerKind?: 'DEALER' | 'DISTRIBUTOR' | null;
  };
};

const KIND_LABEL: Record<PartnerKind, string> = {
  supplier: 'Supplier',
  b2b_customer: 'B2B',
  b2c_customer: 'B2C',
  both: 'Vendor + Customer',
};

const TRUST_STYLE: Record<string, { bg: string; text: string; ring: string }> = {
  Platinum: { bg: 'bg-violet-100', text: 'text-violet-900', ring: 'ring-violet-200' },
  Gold: { bg: 'bg-amber-100', text: 'text-amber-900', ring: 'ring-amber-200' },
  Silver: { bg: 'bg-slate-100', text: 'text-slate-800', ring: 'ring-slate-200' },
  Bronze: { bg: 'bg-orange-100', text: 'text-orange-900', ring: 'ring-orange-200' },
  Risk: { bg: 'bg-red-100', text: 'text-red-800', ring: 'ring-red-200' },
};

const EMPTY_FORM = {
  partnerKind: 'supplier' as PartnerKind,
  legalName: '',
  displayName: '',
  mobile: '',
  email: '',
  gstin: '',
  pan: '',
  creditLimit: '',
  paymentTermsDays: '0',
  advanceAmount: '',
  addressLine1: '',
  city: '',
  district: '',
  customDistrict: '',
  state: '',
  pincode: '',
  remarks: '',
  dealerKind: '' as '' | 'DEALER' | 'DISTRIBUTOR',
  interestSlabId: '',
  interestEnabled: true,
};

function TrustBadge({ level = 'Bronze', points = 0 }: { level?: string; points?: number }) {
  const style = TRUST_STYLE[level] ?? TRUST_STYLE.Bronze;
  return (
    <div className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs font-bold ring-1 ${style.bg} ${style.text} ${style.ring}`}>
      <Shield size={12} />
      <span>{level}</span>
      <span className="opacity-70">· {points} pts</span>
    </div>
  );
}

function partnerToForm(p: Partner) {
  const addr = p.billingAddress;
  const district = addr?.district ?? '';
  return {
    ...EMPTY_FORM,
    partnerKind: p.partnerKind,
    legalName: p.legalName,
    displayName: p.displayName,
    mobile: p.mobile,
    email: p.email ?? '',
    gstin: p.gstin ?? '',
    pan: p.pan ?? '',
    creditLimit: p.creditLimit ? String(p.creditLimit) : '',
    paymentTermsDays: String(p.paymentTermsDays ?? 0),
    addressLine1: addr?.addressLine1 ?? '',
    city: addr?.city ?? '',
    district,
    customDistrict: '',
    state: addr?.state ?? '',
    pincode: addr?.pincode ?? '',
    dealerKind: (p.mfgFinance?.dealerKind ?? '') as '' | 'DEALER' | 'DISTRIBUTOR',
    interestSlabId: p.mfgFinance?.interestSlabId ?? '',
    interestEnabled: p.mfgFinance?.interestEnabled !== false,
  };
}

export default function ManufacturingPartnersPage() {
  const qc = useQueryClient();
  const [mainTab, setMainTab] = useState<MainTab>('suppliers');
  const [customerFilter, setCustomerFilter] = useState<CustomerFilter>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [showInactive, setShowInactive] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [creditEdit, setCreditEdit] = useState<{ id: string; limit: string; terms: string } | null>(null);
  const [actionMenu, setActionMenu] = useState<string | null>(null);

  const listParams = useMemo(() => {
    const base = {
      group: mainTab,
      search: debouncedSearch.trim() || undefined,
      activeOnly: !showInactive,
    };
    if (mainTab === 'customers') {
      if (customerFilter === 'over_credit') return { ...base, overCredit: true };
      if (customerFilter !== 'all') return { ...base, kind: customerFilter };
    }
    return base;
  }, [mainTab, customerFilter, debouncedSearch, showInactive]);

  const partnersQ = useQuery({
    queryKey: ['mfg-partners', listParams],
    queryFn: () => manufacturingApi.partners(listParams),
  });

  const partners = (partnersQ.data?.partners ?? []) as Partner[];
  const summary = partnersQ.data?.summary ?? {};

  const codePreviewQ = useQuery({
    queryKey: ['mfg-partner-code', form.partnerKind, form.displayName],
    queryFn: () =>
      manufacturingApi.previewPartnerCode(form.partnerKind, form.displayName || form.legalName),
    enabled: sheetOpen && !editingId,
  });

  const districtsQ = useQuery({
    queryKey: ['mfg-partner-districts', form.state],
    queryFn: () => manufacturingApi.partnerDistricts(form.state),
    enabled: sheetOpen && !!form.state,
  });

  const slabsQ = useQuery({
    queryKey: ['mfg-interest-slabs'],
    queryFn: manufacturingApi.interestSlabs,
    enabled: sheetOpen,
  });
  const interestSlabs = (slabsQ.data?.slabs ?? []) as Array<{
    id: string;
    name: string;
    annualRate?: number;
    isDefault?: boolean;
  }>;

  const districtOptions = useMemo(() => {
    const fromApi = (districtsQ.data?.districts ?? []).map((d) => d.name);
    const fromStatic = getDistrictsForState(form.state);
    return [...new Set([...fromApi, ...fromStatic])].sort((a, b) => a.localeCompare(b));
  }, [districtsQ.data, form.state]);

  const resolvedDistrict =
    form.district === '__custom__' ? form.customDistrict.trim() : form.district.trim();

  const isSupplierKind = form.partnerKind === 'supplier' || form.partnerKind === 'both';
  const isCustomerKind =
    form.partnerKind === 'b2b_customer' ||
    form.partnerKind === 'b2c_customer' ||
    form.partnerKind === 'both';
  const isB2c = form.partnerKind === 'b2c_customer';
  const isEditing = !!editingId;

  const openCreate = (kind?: PartnerKind) => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, partnerKind: kind ?? (mainTab === 'customers' ? 'b2b_customer' : 'supplier') });
    setSheetOpen(true);
  };

  const openEdit = async (p: Partner) => {
    setActionMenu(null);
    try {
      const data = await manufacturingApi.getPartner(p.id);
      const full = (data.partner ?? p) as Partner;
      setEditingId(p.id);
      setForm(partnerToForm(full));
      setSheetOpen(true);
    } catch {
      setEditingId(p.id);
      setForm(partnerToForm(p));
      setSheetOpen(true);
    }
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['mfg-partners'] });
    qc.invalidateQueries({ queryKey: ['mfg-vendors'] });
  };

  const save = useMutation({
    mutationFn: async () => {
      const creditLimit = isCustomerKind && form.creditLimit ? Number(form.creditLimit) : 0;
      const paymentTermsDays = isCustomerKind ? Number(form.paymentTermsDays || 0) : 0;
      const payload = {
        partnerKind: form.partnerKind,
        legalName: form.legalName.trim(),
        displayName: form.displayName.trim() || form.legalName.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim() || undefined,
        gstin: form.gstin.trim() || undefined,
        pan: form.pan.trim() || undefined,
        paymentTermsDays,
        advanceAmount: !isEditing && isSupplierKind && form.advanceAmount ? Number(form.advanceAmount) : undefined,
        remarks: form.remarks.trim() || undefined,
        billingAddress: form.addressLine1.trim()
          ? {
              addressLine1: form.addressLine1.trim(),
              city: form.city.trim() || undefined,
              district: resolvedDistrict || undefined,
              state: form.state.trim() || undefined,
              pincode: form.pincode.trim() || undefined,
            }
          : undefined,
        mfgFinance: isCustomerKind
          ? {
              dealerKind: form.dealerKind || null,
              interestSlabId: form.interestSlabId || null,
              interestEnabled: form.interestEnabled,
            }
          : undefined,
      };
      if (isEditing) {
        const updated = await manufacturingApi.updatePartner(editingId!, payload);
        if (isCustomerKind) {
          await manufacturingApi.updatePartnerCredit(editingId!, {
            creditLimit,
            paymentTermsDays,
          });
        }
        return updated;
      }
      return manufacturingApi.createPartner({ ...payload, creditLimit });
    },
    onSuccess: (data) => {
      const ledger = (data as { ledgerBalance?: number })?.ledgerBalance;
      toast.success(
        isEditing
          ? 'Partner updated'
          : ledger && ledger < 0
            ? `Partner created · advance ${formatInr(Math.abs(ledger))} posted`
            : 'Partner created',
      );
      closeSheet();
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      manufacturingApi.updatePartner(id, {
        isActive: active,
        customerStatus: active ? 'ACTIVE' : 'INACTIVE',
      }),
    onSuccess: (_, { active }) => {
      toast.success(active ? 'Partner activated' : 'Partner deactivated');
      setActionMenu(null);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Status update failed'),
  });

  const gstLookup = useMutation({
    mutationFn: () => manufacturingApi.lookupPartnerGstin(form.gstin.trim()),
    onSuccess: (data) => {
      const d = data as {
        legalName?: string;
        tradeName?: string;
        address?: { line1?: string; city?: string; state?: string; district?: string; pincode?: string };
      };
      setForm((f) => ({
        ...f,
        legalName: d.legalName || f.legalName,
        displayName: d.tradeName || d.legalName || f.displayName,
        addressLine1: d.address?.line1 || f.addressLine1,
        city: d.address?.city || f.city,
        state: d.address?.state || f.state,
        district: d.address?.district || f.district,
        pincode: d.address?.pincode || f.pincode,
      }));
      toast.success('GSTIN verified');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'GSTIN lookup failed'),
  });

  const saveCredit = useMutation({
    mutationFn: () =>
      manufacturingApi.updatePartnerCredit(creditEdit!.id, {
        creditLimit: Number(creditEdit!.limit),
        paymentTermsDays: Number(creditEdit!.terms || 0),
      }),
    onSuccess: () => {
      toast.success('Credit limit updated');
      setCreditEdit(null);
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Credit update failed'),
  });

  const stats = useMemo(
    () => [
      { label: 'Total', value: summary.total ?? partners.length, icon: Building2 },
      { label: 'Suppliers', value: summary.suppliers ?? 0, icon: Tractor },
      { label: 'B2B', value: summary.b2bCustomers ?? 0, icon: Store },
      { label: 'B2C', value: summary.b2cCustomers ?? 0, icon: Store },
      { label: 'Over credit', value: summary.overCredit ?? 0, warn: true, icon: Shield },
    ],
    [summary, partners.length],
  );

  const customerFilters: Array<{ id: CustomerFilter; label: string }> = [
    { id: 'all', label: 'All customers' },
    { id: 'b2b_customer', label: 'B2B' },
    { id: 'b2c_customer', label: 'B2C retail' },
    { id: 'over_credit', label: 'Over credit' },
  ];

  return (
    <div className="space-y-5">
      <MfgPageHeader
        eyebrow="Masters & finance"
        title="Partners"
        subtitle="Suppliers · B2B/B2C customers · credit · trust score"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Partners' },
        ]}
        action={
          <MfgBtn onClick={() => openCreate()}>
            <Plus size={16} /> New partner
          </MfgBtn>
        }
      />

      <MfgDocumentChain
        links={[
          { label: 'Partners', active: true },
          { label: 'Partner ledger', href: '/manufacturing/ledger' },
          { label: 'GST', href: '/manufacturing/gst' },
        ]}
      />

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
        {stats.map((s) => (
          <MfgCard key={s.label} padding="sm" className={s.warn ? 'border-amber-200 bg-amber-50/40' : ''}>
            <p className="text-2xs uppercase text-stone-500">{s.label}</p>
            <p className={`text-xl font-bold ${s.warn ? 'text-amber-800' : 'text-emerald-900'}`}>{s.value}</p>
          </MfgCard>
        ))}
      </div>

      {/* Main tabs: Suppliers | Customers */}
      <MfgCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-0 border-b border-stone-200 bg-stone-50/80">
          {([
            { id: 'suppliers' as MainTab, label: 'Suppliers & Farmers', icon: Tractor },
            { id: 'customers' as MainTab, label: 'Customers (B2B / B2C)', icon: Store },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setMainTab(t.id); setCustomerFilter('all'); }}
              className={`flex items-center gap-2 px-5 py-3.5 text-sm font-semibold border-b-2 transition-colors ${
                mainTab === t.id
                  ? 'border-emerald-700 text-emerald-900 bg-white'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <t.icon size={16} />
              {t.label}
            </button>
          ))}
          <div className="flex-1" />
          <label className="flex items-center gap-2 px-4 py-2 text-xs text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-stone-300 text-emerald-700"
            />
            Show inactive
          </label>
        </div>

        {mainTab === 'customers' ? (
          <div className="flex flex-wrap gap-2 px-4 py-2 border-b border-stone-100 bg-white">
            {customerFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCustomerFilter(f.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  customerFilter === f.id ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 items-center p-3 border-b border-stone-100">
          <div className="relative flex-1 min-w-48">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <MfgInput
              className="pl-9"
              placeholder="Search name, mobile, GSTIN, code…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <MfgBtn variant="secondary" size="sm" onClick={() => partnersQ.refetch()}>
            Refresh
          </MfgBtn>
        </div>

        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-2xs uppercase tracking-wide text-stone-500 bg-stone-50/60">
                <th className="py-3 px-4 font-semibold">Partner</th>
                <th className="py-3 px-3 font-semibold">Type</th>
                {mainTab === 'customers' ? (
                  <th className="py-3 px-3 font-semibold">Trust</th>
                ) : (
                  <th className="py-3 px-3 font-semibold">GSTIN</th>
                )}
                <th className="py-3 px-3 font-semibold">
                  {mainTab === 'customers' ? 'Credit / Outstanding' : 'Payable balance'}
                </th>
                {mainTab === 'customers' ? <th className="py-3 px-3 font-semibold">Terms</th> : null}
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {partners.map((p) => {
                const creditPct =
                  p.creditLimit > 0 ? Math.min(100, Math.round((p.currentOutstanding / p.creditLimit) * 100)) : 0;
                const inactive = !p.isActive || p.customerStatus === 'INACTIVE';
                return (
                  <tr
                    key={p.id}
                    className={`group transition-colors hover:bg-emerald-50/30 ${inactive ? 'opacity-60' : ''}`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                          mainTab === 'suppliers' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                        }`}>
                          {p.code.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900 truncate">{p.displayName}</p>
                          <p className="font-mono text-2xs text-emerald-800 font-bold">{p.code}</p>
                          <p className="text-2xs text-stone-500">{p.mobile}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <MfgStatusChip status={KIND_LABEL[p.partnerKind]} />
                      <p className="text-2xs text-stone-500 mt-0.5 capitalize">{p.ledgerSide}</p>
                    </td>
                    {mainTab === 'customers' ? (
                      <td className="py-3 px-3">
                        {p.isCustomer ? (
                          <TrustBadge level={p.trustLevel} points={p.trustPoints} />
                        ) : (
                          <span className="text-stone-400 text-xs">—</span>
                        )}
                      </td>
                    ) : (
                      <td className="py-3 px-3 font-mono text-xs">{p.gstin ?? '—'}</td>
                    )}
                    <td className="py-3 px-3 min-w-36">
                      {mainTab === 'customers' && (p.creditLimit > 0 || p.currentOutstanding > 0) ? (
                        <Link
                          href={`/manufacturing/ledger?partner=${p.id}`}
                          className="block rounded-lg hover:bg-emerald-50/50 -m-1 p-1 transition-colors"
                          title="View ledger statement"
                        >
                          <MfgProgressBar
                            pct={creditPct}
                            label={`${formatInr(p.currentOutstanding)} / ${formatInr(p.creditLimit)}`}
                          />
                          {p.isOverCreditLimit ? (
                            <p className="text-2xs text-red-600 font-semibold mt-0.5">Over limit</p>
                          ) : null}
                        </Link>
                      ) : mainTab === 'suppliers' && p.currentOutstanding > 0 ? (
                        <Link
                          href={`/manufacturing/ledger?partner=${p.id}`}
                          className="text-xs font-semibold text-amber-800 hover:underline"
                        >
                          {formatInr(p.currentOutstanding)}
                        </Link>
                      ) : (
                        <span className="text-stone-400 text-xs">
                          {mainTab === 'customers' ? 'No credit' : '—'}
                        </span>
                      )}
                    </td>
                    {mainTab === 'customers' ? (
                      <td className="py-3 px-3 text-xs font-medium">{p.paymentTermsDays ? `${p.paymentTermsDays}d` : '—'}</td>
                    ) : null}
                    <td className="py-3 px-3">
                      {inactive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-2xs font-semibold text-stone-600">
                          <Ban size={10} /> Inactive
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-semibold text-emerald-800">
                          <CheckCircle2 size={10} /> Active
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <MfgBtn size="sm" variant="secondary" onClick={() => openEdit(p)}>
                          <Pencil size={12} />
                        </MfgBtn>
                        <Link href={`/manufacturing/ledger?partner=${p.id}`}>
                          <MfgBtn size="sm" variant="secondary" className="gap-1">
                            <Wallet size={12} />
                            Ledger
                          </MfgBtn>
                        </Link>
                        {p.isCustomer ? (
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setCreditEdit({
                                id: p.id,
                                limit: String(p.creditLimit),
                                terms: String(p.paymentTermsDays),
                              })
                            }
                          >
                            Credit
                          </MfgBtn>
                        ) : null}
                        <div className="relative">
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            onClick={() => setActionMenu(actionMenu === p.id ? null : p.id)}
                          >
                            <MoreHorizontal size={12} />
                          </MfgBtn>
                          {actionMenu === p.id ? (
                            <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
                              <Link
                                href={`/manufacturing/ledger?partner=${p.id}`}
                                className="block w-full px-3 py-2 text-left text-xs hover:bg-stone-50 text-emerald-800 font-medium"
                                onClick={() => setActionMenu(null)}
                              >
                                View ledger & statement
                              </Link>
                              <button
                                type="button"
                                className="w-full px-3 py-2 text-left text-xs hover:bg-stone-50"
                                onClick={() => openEdit(p)}
                              >
                                Edit details
                              </button>
                              <button
                                type="button"
                                className={`w-full px-3 py-2 text-left text-xs hover:bg-stone-50 ${
                                  inactive ? 'text-emerald-700' : 'text-red-600'
                                }`}
                                onClick={() =>
                                  toggleActive.mutate({ id: p.id, active: inactive })
                                }
                              >
                                {inactive ? 'Activate' : 'Deactivate'}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {partners.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-stone-500 text-sm">No partners in this list</p>
              <MfgBtn className="mt-3" size="sm" onClick={() => openCreate()}>
                <Plus size={14} /> Add {mainTab === 'suppliers' ? 'supplier' : 'customer'}
              </MfgBtn>
            </div>
          ) : null}
        </MfgResponsiveTable>
      </MfgCard>

      {creditEdit ? (
        <MfgCard className="space-y-3 border-amber-200 bg-amber-50/30 max-w-md">
          <MfgSectionHeader title="Update credit limit" hint="Owner permission required" />
          <MfgField label="Credit limit (₹)">
            <MfgInput value={creditEdit.limit} onChange={(e) => setCreditEdit({ ...creditEdit, limit: e.target.value })} />
          </MfgField>
          <MfgField label="Payment terms (days)">
            <MfgInput value={creditEdit.terms} onChange={(e) => setCreditEdit({ ...creditEdit, terms: e.target.value })} />
          </MfgField>
          <div className="flex gap-2">
            <MfgBtn size="sm" onClick={() => saveCredit.mutate()} disabled={saveCredit.isPending}>Save credit</MfgBtn>
            <MfgBtn size="sm" variant="secondary" onClick={() => setCreditEdit(null)}>Cancel</MfgBtn>
          </div>
        </MfgCard>
      ) : null}

      <MfgSheet
        open={sheetOpen}
        onClose={closeSheet}
        title={isEditing ? 'Edit partner' : 'New partner'}
        description={
          isEditing
            ? 'Update account details · deactivate from table actions'
            : form.partnerKind === 'supplier'
              ? 'Farmer / vendor · payable ledger'
              : 'Customer account · credit & trust tracked on payments'
        }
        className="sm:max-w-2xl"
        footer={
          <div className="flex gap-2 w-full">
            <MfgBtn
              className="flex-1"
              onClick={() => save.mutate()}
              disabled={save.isPending || !form.legalName || !form.mobile}
            >
              {isEditing ? 'Update partner' : 'Save partner'}
            </MfgBtn>
            <MfgBtn variant="secondary" onClick={closeSheet}>Cancel</MfgBtn>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 p-1">
          {!isEditing ? (
            <MfgField label="Account type">
              <MfgSelect
                value={form.partnerKind}
                onChange={(e) => {
                  const partnerKind = e.target.value as PartnerKind;
                  setForm((f) => ({
                    ...f,
                    partnerKind,
                    creditLimit: partnerKind === 'supplier' ? '' : f.creditLimit,
                    paymentTermsDays: partnerKind === 'supplier' ? '0' : f.paymentTermsDays,
                    advanceAmount:
                      partnerKind === 'b2b_customer' || partnerKind === 'b2c_customer' ? '' : f.advanceAmount,
                  }));
                }}
              >
                <option value="supplier">Supplier / Farmer (payable)</option>
                <option value="b2b_customer">B2B customer</option>
                <option value="b2c_customer">B2C retail customer</option>
                <option value="both">Both vendor & customer</option>
              </MfgSelect>
            </MfgField>
          ) : (
            <MfgField label="Account type">
              <MfgInput readOnly className="bg-stone-50" value={KIND_LABEL[form.partnerKind]} />
            </MfgField>
          )}
          {!isEditing ? (
            <MfgField label={isSupplierKind ? 'Vendor code (auto)' : 'Customer code (auto)'}>
              <MfgInput readOnly className="font-mono font-bold bg-stone-50 text-emerald-900" value={codePreviewQ.data?.code ?? '…'} />
            </MfgField>
          ) : null}
          <MfgField label={isB2c ? 'GSTIN (optional)' : form.partnerKind === 'b2b_customer' ? 'GSTIN' : 'GSTIN (optional)'}>
            <div className="flex gap-2">
              <MfgInput
                className="flex-1 font-mono uppercase"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="36AAAAA0000A1Z5"
              />
              <MfgBtn
                variant="secondary"
                size="sm"
                disabled={form.gstin.length < 15 || gstLookup.isPending}
                onClick={() => gstLookup.mutate()}
              >
                Verify
              </MfgBtn>
            </div>
          </MfgField>
          <MfgField label="Legal name">
            <MfgInput value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
          </MfgField>
          <MfgField label="Display name">
            <MfgInput value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          </MfgField>
          <MfgField label="Mobile">
            <MfgInput value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
          </MfgField>
          <MfgField label="Email">
            <MfgInput type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </MfgField>
          <MfgField label="PAN">
            <MfgInput className="uppercase font-mono" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} />
          </MfgField>
          {isCustomerKind ? (
            <>
              <MfgField label="Credit limit (₹)">
                <MfgInput type="number" min={0} value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} />
              </MfgField>
              <MfgField label="Payment terms (days)">
                <MfgInput type="number" min={0} value={form.paymentTermsDays} onChange={(e) => setForm({ ...form, paymentTermsDays: e.target.value })} />
              </MfgField>
              <MfgField label="Dealer / distributor">
                <MfgSelect
                  value={form.dealerKind}
                  onChange={(e) =>
                    setForm({ ...form, dealerKind: e.target.value as '' | 'DEALER' | 'DISTRIBUTOR' })
                  }
                >
                  <option value="">Not applicable</option>
                  <option value="DEALER">Dealer</option>
                  <option value="DISTRIBUTOR">Distributor</option>
                </MfgSelect>
              </MfgField>
              <MfgField label="Payment scheme">
                <MfgSelect
                  value={form.interestSlabId}
                  onChange={(e) => setForm({ ...form, interestSlabId: e.target.value })}
                >
                  <option value="">Default scheme</option>
                  {interestSlabs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.isDefault ? ' (default)' : ''}
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Late payment interest">
                <label className="flex items-center gap-2 text-sm text-stone-700">
                  <input
                    type="checkbox"
                    checked={form.interestEnabled}
                    onChange={(e) => setForm({ ...form, interestEnabled: e.target.checked })}
                    className="rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Apply interest from this scheme when paid late
                </label>
              </MfgField>
            </>
          ) : null}
          {!isEditing && isSupplierKind ? (
            <MfgField label="Advance amount (₹)">
              <MfgInput type="number" min={0} placeholder="0" value={form.advanceAmount} onChange={(e) => setForm({ ...form, advanceAmount: e.target.value })} />
            </MfgField>
          ) : null}
          <div className="sm:col-span-2">
            <MfgField label="Billing address">
              <textarea
                className="block w-full min-h-18 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                value={form.addressLine1}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
              />
            </MfgField>
          </div>
          <MfgField label="State">
            <MfgSelect
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value, district: '', customDistrict: '' })}
            >
              <option value="">Select state</option>
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="District">
            {districtOptions.length > 0 ? (
              <MfgSelect
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value, customDistrict: '' })}
                disabled={!form.state}
              >
                <option value="">Select district</option>
                {districtOptions.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
                <option value="__custom__">Other</option>
              </MfgSelect>
            ) : (
              <MfgInput
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                disabled={!form.state}
              />
            )}
          </MfgField>
          {form.district === '__custom__' ? (
            <MfgField label="District name">
              <MfgInput value={form.customDistrict} onChange={(e) => setForm({ ...form, customDistrict: e.target.value })} />
            </MfgField>
          ) : null}
          <MfgField label="City">
            <MfgInput value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </MfgField>
          <MfgField label="PIN">
            <MfgInput
              value={form.pincode}
              inputMode="numeric"
              onChange={(e) => {
                const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
                setForm({ ...form, pincode: pin });
              }}
              onBlur={async () => {
                if (form.pincode.length !== 6) return;
                try {
                  const loc = await lookupPincodeMfg(form.pincode);
                  setForm((f) => ({
                    ...f,
                    state: loc.state || f.state,
                    district: loc.district || f.district,
                    city: loc.city || f.city,
                  }));
                } catch {
                  // optional lookup
                }
              }}
              maxLength={6}
            />
          </MfgField>
        </div>
      </MfgSheet>
    </div>
  );
}
