'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { INDIAN_STATES } from '@/lib/indian-states';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { BranchAttendanceSettingsPanel } from '@/features/manufacturing/branches/branch-attendance-settings-panel';

type Tab = 'general' | 'invoice' | 'ledgers' | 'documents' | 'premises' | 'attendance';

type ProfileDoc = { label: string; url: string };

export default function BranchSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const initialTab = (searchParams.get('tab') as Tab | null) ?? 'general';
  const [tab, setTab] = useState<Tab>(
    ['general', 'invoice', 'ledgers', 'documents', 'premises', 'attendance'].includes(initialTab)
      ? initialTab
      : 'general',
  );

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const treasuryBanksQ = useQuery({
    queryKey: ['mfg-treasury-banks'],
    queryFn: () => manufacturingApi.listTreasuryBankAccounts(),
  });
  const treasuryBankAccounts = (treasuryBanksQ.data?.accounts ?? []) as Array<{
    id: string;
    label: string;
    bankName: string;
    linkedRetailBranchIds?: string[];
  }>;
  const banksForThisBranch = treasuryBankAccounts.filter((acc) => {
    const linked = acc.linkedRetailBranchIds ?? [];
    return !linked.length || linked.includes(id);
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const branchType = String(branch?.branchType ?? 'DIRECT');
  const companyBranch = (branch?.companyBranch ?? {}) as Record<string, unknown>;
  const linkedWarehouse = (branch?.warehouse ?? null) as { id?: string; name?: string; code?: string } | null;

  const profile = (branch?.branchProfile ?? {}) as Record<string, unknown>;
  const branchManagers = (
    (branch?.staff ?? []) as Array<{
      staffRole: string;
      approvalStatus?: string;
      employee: { id: string; fullName: string; employeeCode: string };
    }>
  ).filter((s) => s.staffRole === 'MANAGER' && (s.approvalStatus ?? 'ACTIVE') === 'ACTIVE');

  const [form, setForm] = useState({
    name: '',
    status: 'ACTIVE',
    contactPhone: '',
    address: '',
    city: '',
    state: '',
    partnerName: '',
    partnerPan: '',
    commissionTdsPct: '10',
    investmentAmount: '',
    eventStartDate: '',
    eventEndDate: '',
    locationNote: '',
    notes: '',
    warehouseId: '',
    autoCreateWarehouse: false,
  });

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    invoiceName: '',
    gstin: '',
    foodLicenseNo: '',
    logoUrl: '',
    invoiceAddress: '',
    invoiceCity: '',
    invoiceState: '',
    invoicePincode: '',
    cashLedgerName: '',
    bankLedgerName: '',
    defaultCashAccount: 'CASH',
    defaultBankAccount: 'BANK',
    defaultTreasuryBankAccountId: '',
    thermalPrintEnabled: true,
    defaultHandoverManagerEmployeeId: '',
  });

  const [documents, setDocuments] = useState<ProfileDoc[]>([]);
  const [premisesForm, setPremisesForm] = useState({
    landOwnerName: '',
    landOwnerPhone: '',
    houseOwnerName: '',
    houseOwnerPhone: '',
    monthlyRentInr: '',
    rentAdvanceInr: '',
    rentAdvancePaidOn: '',
    rentAdvanceNote: '',
    leaseStart: '',
    leaseEnd: '',
  });
  const [newDocLabel, setNewDocLabel] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab') as Tab | null;
    if (t && ['general', 'invoice', 'ledgers', 'documents', 'premises', 'attendance'].includes(t)) {
      setTab(t);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!branch) return;
    setForm({
      name: String(branch.name ?? ''),
      status: String(branch.status ?? 'ACTIVE'),
      contactPhone: String(branch.contactPhone ?? ''),
      address: String(branch.address ?? ''),
      city: String(branch.city ?? ''),
      state: String(branch.state ?? ''),
      partnerName: String(branch.partnerName ?? ''),
      partnerPan: String(branch.partnerPan ?? ''),
      commissionTdsPct: String(branch.commissionTdsPct ?? 10),
      investmentAmount: branch.investmentAmount != null ? String(branch.investmentAmount) : '',
      eventStartDate: String(branch.eventStartDate ?? ''),
      eventEndDate: String(branch.eventEndDate ?? ''),
      locationNote: String(branch.locationNote ?? ''),
      notes: String(branch.notes ?? ''),
      warehouseId: linkedWarehouse?.id ? String(linkedWarehouse.id) : '',
      autoCreateWarehouse: false,
    });
    setProfileForm({
      displayName: String(profile.displayName ?? ''),
      invoiceName: String(profile.invoiceName ?? ''),
      gstin: String(profile.gstin ?? ''),
      foodLicenseNo: String(profile.foodLicenseNo ?? ''),
      logoUrl: String(profile.logoUrl ?? ''),
      invoiceAddress: String(profile.invoiceAddress ?? ''),
      invoiceCity: String(profile.invoiceCity ?? profile.invoiceCity ?? branch.city ?? ''),
      invoiceState: String(profile.invoiceState ?? branch.state ?? ''),
      invoicePincode: String(profile.invoicePincode ?? ''),
      cashLedgerName: String(profile.cashLedgerName ?? `${branch.name} Cash`),
      bankLedgerName: String(profile.bankLedgerName ?? `${branch.name} Bank`),
      defaultCashAccount: String(profile.defaultCashAccount ?? 'CASH'),
      defaultBankAccount: String(profile.defaultBankAccount ?? 'BANK'),
      defaultTreasuryBankAccountId: String(profile.defaultTreasuryBankAccountId ?? ''),
      thermalPrintEnabled: profile.thermalPrintEnabled !== false,
      defaultHandoverManagerEmployeeId: String(profile.defaultHandoverManagerEmployeeId ?? ''),
    });
    const docs = Array.isArray(profile.documents) ? profile.documents : [];
    setDocuments(
      docs.map((d) => {
        const row = d as Record<string, unknown>;
        return { label: String(row.label ?? ''), url: String(row.url ?? '') };
      }),
    );
    const prem = (profile.premises ?? {}) as Record<string, unknown>;
    const land = (prem.landOwner ?? {}) as Record<string, unknown>;
    const house = (prem.houseOwner ?? {}) as Record<string, unknown>;
    setPremisesForm({
      landOwnerName: String(land.name ?? ''),
      landOwnerPhone: String(land.phone ?? ''),
      houseOwnerName: String(house.name ?? ''),
      houseOwnerPhone: String(house.phone ?? ''),
      monthlyRentInr: prem.monthlyRentInr != null ? String(prem.monthlyRentInr) : '',
      rentAdvanceInr: prem.rentAdvanceInr != null ? String(prem.rentAdvanceInr) : '',
      rentAdvancePaidOn: String(prem.rentAdvancePaidOn ?? ''),
      rentAdvanceNote: String(prem.rentAdvanceNote ?? ''),
      leaseStart: String(prem.leaseStart ?? ''),
      leaseEnd: String(prem.leaseEnd ?? ''),
    });
  }, [branch, profile]);

  const saveGeneralM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateRetailBranch(id, {
        name: form.name.trim(),
        status: form.status,
        contactPhone: form.contactPhone.trim() || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        partnerName: branchType === 'CHANNEL_PARTNER' ? form.partnerName.trim() || undefined : undefined,
        partnerPan: branchType === 'CHANNEL_PARTNER' ? form.partnerPan.trim() || undefined : undefined,
        commissionTdsPct: branchType === 'CHANNEL_PARTNER' ? Number(form.commissionTdsPct) : undefined,
        investmentAmount: form.investmentAmount ? Number(form.investmentAmount) : undefined,
        eventStartDate: branchType === 'MOVING' ? form.eventStartDate || null : undefined,
        eventEndDate: branchType === 'MOVING' ? form.eventEndDate || null : undefined,
        locationNote: branchType === 'MOVING' ? form.locationNote.trim() || undefined : undefined,
        notes: form.notes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Branch updated');
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const buildPremisesPayload = () => {
    const monthly = premisesForm.monthlyRentInr.trim()
      ? Number(premisesForm.monthlyRentInr)
      : undefined;
    const advance = premisesForm.rentAdvanceInr.trim()
      ? Number(premisesForm.rentAdvanceInr)
      : undefined;
    const hasLand = premisesForm.landOwnerName.trim() || premisesForm.landOwnerPhone.trim();
    const hasHouse = premisesForm.houseOwnerName.trim() || premisesForm.houseOwnerPhone.trim();
    const hasRent =
      (monthly != null && Number.isFinite(monthly)) ||
      (advance != null && Number.isFinite(advance)) ||
      premisesForm.rentAdvancePaidOn.trim() ||
      premisesForm.rentAdvanceNote.trim() ||
      premisesForm.leaseStart.trim() ||
      premisesForm.leaseEnd.trim();
    if (!hasLand && !hasHouse && !hasRent) return undefined;
    return {
      landOwner: hasLand
        ? {
            name: premisesForm.landOwnerName.trim() || undefined,
            phone: premisesForm.landOwnerPhone.trim() || undefined,
          }
        : undefined,
      houseOwner: hasHouse
        ? {
            name: premisesForm.houseOwnerName.trim() || undefined,
            phone: premisesForm.houseOwnerPhone.trim() || undefined,
          }
        : undefined,
      monthlyRentInr: monthly != null && Number.isFinite(monthly) ? monthly : undefined,
      rentAdvanceInr: advance != null && Number.isFinite(advance) ? advance : undefined,
      rentAdvancePaidOn: premisesForm.rentAdvancePaidOn.trim() || undefined,
      rentAdvanceNote: premisesForm.rentAdvanceNote.trim() || undefined,
      leaseStart: premisesForm.leaseStart.trim() || undefined,
      leaseEnd: premisesForm.leaseEnd.trim() || undefined,
    };
  };

  const saveProfileM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchProfile(id, {
        ...profileForm,
        gstin: profileForm.gstin.trim().toUpperCase() || undefined,
        defaultTreasuryBankAccountId: profileForm.defaultTreasuryBankAccountId.trim() || undefined,
        defaultHandoverManagerEmployeeId:
          profileForm.defaultHandoverManagerEmployeeId.trim() || undefined,
        documents,
        premises: buildPremisesPayload(),
      }),
    onSuccess: () => {
      toast.success('Invoice & profile saved');
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Profile save failed'),
  });

  const saveAllM = useMutation({
    mutationFn: async () => {
      await saveGeneralM.mutateAsync();
      await saveProfileM.mutateAsync();
    },
    onSuccess: () => router.push(`/manufacturing/branches/${id}`),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const gstRequired = Boolean(
    profileForm.invoiceState &&
      companyBranch.state &&
      profileForm.invoiceState !== String(companyBranch.state),
  );

  if (q.isLoading) return <MfgLoadingPanel label="Loading…" />;

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'general', label: 'General' },
    { id: 'invoice', label: 'Invoice & GST' },
    { id: 'ledgers', label: 'Cash & bank' },
    { id: 'documents', label: 'Documents' },
    { id: 'premises', label: 'Place & rent' },
    { id: 'attendance', label: 'Attendance' },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">Branch settings</h2>
        <p className="text-sm text-stone-500 mt-1">Invoice, GST, logo, ledgers & documents</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === t.id ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <MfgCard className="p-4 space-y-4">
          <p className="text-sm text-stone-600">Basic branch identity and operating status.</p>
          <div className="rounded-lg border border-emerald-100 bg-emerald-50/80 px-3 py-2 text-sm text-stone-700">
            <p className="font-semibold text-emerald-950">Outlet sales godown (fixed)</p>
            <p className="mt-1 text-xs text-stone-600">
              Mobile billing and branch stock use <strong>this outlet godown only</strong> — not the plant factory or
              company depot. Stock reaches here via stock request approve (depot or factory) and receive.
            </p>
            {linkedWarehouse?.name ? (
              <p className="mt-2 text-xs font-medium text-emerald-900">
                {linkedWarehouse.name} ({linkedWarehouse.code}) — cannot change after create.
              </p>
            ) : (
              <p className="mt-2 text-xs font-medium text-amber-900">
                No godown yet. Save once with support — or recreate outlet with auto godown on the New branch form.
              </p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Internal name">
              <MfgInput value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </MfgField>
            <MfgField label="Status">
              <MfgSelect value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </MfgSelect>
            </MfgField>
            <MfgField label="Contact phone">
              <MfgInput value={form.contactPhone} onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))} />
            </MfgField>
            <MfgField label="City">
              <MfgInput value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
            </MfgField>
            <MfgField label="State (billing)">
              <MfgSelect value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}>
                <option value="">Select state…</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <div className="sm:col-span-2">
              <MfgField label="Address">
                <MfgInput value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
              </MfgField>
            </div>
          </div>
          {branchType === 'CHANNEL_PARTNER' && (
            <div className="grid gap-3 sm:grid-cols-2 border-t border-stone-100 pt-4">
              <MfgField label="Partner name">
                <MfgInput value={form.partnerName} onChange={(e) => setForm((f) => ({ ...f, partnerName: e.target.value }))} />
              </MfgField>
              <MfgField label="Partner PAN">
                <MfgInput value={form.partnerPan} onChange={(e) => setForm((f) => ({ ...f, partnerPan: e.target.value.toUpperCase() }))} />
              </MfgField>
            </div>
          )}
          {branchType === 'MOVING' && (
            <div className="grid gap-3 sm:grid-cols-2 border-t border-stone-100 pt-4">
              <MfgField label="Event start">
                <MfgInput type="date" value={form.eventStartDate} onChange={(e) => setForm((f) => ({ ...f, eventStartDate: e.target.value }))} />
              </MfgField>
              <MfgField label="Event end">
                <MfgInput type="date" value={form.eventEndDate} onChange={(e) => setForm((f) => ({ ...f, eventEndDate: e.target.value }))} />
              </MfgField>
            </div>
          )}
          <div className="border-t border-stone-100 pt-4 space-y-2">
            <p className="text-sm font-medium text-stone-800">Counter cash handover</p>
            <p className="text-xs text-stone-500">
              One branch manager per outlet. Billers submit handover to this manager (owner can always approve).
            </p>
            <MfgField label="Default handover approver">
              <MfgSelect
                value={profileForm.defaultHandoverManagerEmployeeId}
                onChange={(e) =>
                  setProfileForm((f) => ({ ...f, defaultHandoverManagerEmployeeId: e.target.value }))
                }
                disabled={!branchManagers.length}
              >
                <option value="">
                  {branchManagers.length ? 'Auto (sole manager)' : 'Assign a branch manager first'}
                </option>
                {branchManagers.map((s) => (
                  <option key={s.employee.id} value={s.employee.id}>
                    {s.employee.fullName} ({s.employee.employeeCode})
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
          </div>
          <MfgField label="Notes">
            <MfgInput value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          </MfgField>
        </MfgCard>
      )}

      {tab === 'invoice' && (
        <MfgCard className="p-4 space-y-4">
          <p className="text-sm text-stone-600">
            <strong>Outlet identity only</strong> — shown on 80mm counter receipt. Bill layout &amp; footers come from{' '}
            <span className="font-medium">Group print templates</span>. GSTIN defaults from the mapped legal entity
            unless you override here.
          </p>
          {gstRequired && !profileForm.gstin.trim() && (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Branch state ({profileForm.invoiceState}) differs from company ({String(companyBranch.state)}). GSTIN is required.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Display name (counter / app)">
              <MfgInput
                value={profileForm.displayName}
                onChange={(e) => setProfileForm((f) => ({ ...f, displayName: e.target.value }))}
                placeholder={form.name}
              />
            </MfgField>
            <MfgField label="Invoice legal name">
              <MfgInput
                value={profileForm.invoiceName}
                onChange={(e) => setProfileForm((f) => ({ ...f, invoiceName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="GSTIN">
              <MfgInput
                value={profileForm.gstin}
                onChange={(e) => setProfileForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                placeholder="22AAAAA0000A1Z5"
              />
            </MfgField>
            <MfgField label="Food licence (FSSAI)">
              <MfgInput
                value={profileForm.foodLicenseNo}
                onChange={(e) => setProfileForm((f) => ({ ...f, foodLicenseNo: e.target.value }))}
              />
            </MfgField>
            <div className="sm:col-span-2">
              <MfgField label="Branch logo (thermal invoice)">
                <div className="flex flex-wrap items-center gap-4">
                  {profileForm.logoUrl ? (
                    <img
                      src={profileForm.logoUrl}
                      alt="Branch logo"
                      className="h-16 w-16 rounded-lg border border-stone-200 object-contain bg-white"
                    />
                  ) : (
                    <div className="h-16 w-16 rounded-lg border border-dashed border-stone-300 bg-stone-50" />
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm hover:bg-stone-50">
                    <FileUp size={16} />
                    {uploadingLogo ? 'Uploading…' : 'Upload logo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingLogo}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingLogo(true);
                        try {
                          const { url } = await manufacturingApi.uploadBranchLogo(id, file);
                          setProfileForm((f) => ({ ...f, logoUrl: url }));
                          toast.success('Logo uploaded');
                          qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
                        } catch (err) {
                          toast.error(err instanceof ApiError ? err.message : 'Logo upload failed');
                        } finally {
                          setUploadingLogo(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
              </MfgField>
            </div>
            <div className="sm:col-span-2">
              <MfgField label="Invoice address">
                <MfgInput
                  value={profileForm.invoiceAddress}
                  onChange={(e) => setProfileForm((f) => ({ ...f, invoiceAddress: e.target.value }))}
                />
              </MfgField>
            </div>
            <MfgField label="Invoice city">
              <MfgInput value={profileForm.invoiceCity} onChange={(e) => setProfileForm((f) => ({ ...f, invoiceCity: e.target.value }))} />
            </MfgField>
            <MfgField label="Invoice state">
              <MfgSelect
                value={profileForm.invoiceState}
                onChange={(e) => setProfileForm((f) => ({ ...f, invoiceState: e.target.value }))}
              >
                <option value="">Select state…</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="PIN code">
              <MfgInput value={profileForm.invoicePincode} onChange={(e) => setProfileForm((f) => ({ ...f, invoicePincode: e.target.value }))} />
            </MfgField>
            <MfgField label="80mm thermal print">
              <MfgSelect
                value={profileForm.thermalPrintEnabled ? 'yes' : 'no'}
                onChange={(e) => setProfileForm((f) => ({ ...f, thermalPrintEnabled: e.target.value === 'yes' }))}
              >
                <option value="yes">Enabled after sale</option>
                <option value="no">Manual only</option>
              </MfgSelect>
            </MfgField>
          </div>
        </MfgCard>
      )}

      {tab === 'ledgers' && (
        <MfgCard className="p-4 space-y-4">
          <p className="text-sm text-stone-600">
            Names shown in reports; account type maps to treasury cash book (CASH / BANK / UPI). Pick the
            company bank used for UPI/card collections and cash deposits from this branch.
          </p>
          <MfgField label="Default company bank account">
            <MfgSelect
              value={profileForm.defaultTreasuryBankAccountId}
              onChange={(e) =>
                setProfileForm((f) => ({ ...f, defaultTreasuryBankAccountId: e.target.value }))
              }
            >
              <option value="">Use company default / linked account</option>
              {banksForThisBranch.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.label} — {acc.bankName}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          {!treasuryBankAccounts.length ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
              No company bank accounts yet. Add them under Accounts → Bank accounts.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <MfgField label="Cash ledger name">
              <MfgInput
                value={profileForm.cashLedgerName}
                onChange={(e) => setProfileForm((f) => ({ ...f, cashLedgerName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Cash account type">
              <MfgSelect
                value={profileForm.defaultCashAccount}
                onChange={(e) => setProfileForm((f) => ({ ...f, defaultCashAccount: e.target.value }))}
              >
                <option value="CASH">Cash drawer</option>
                <option value="UPI">UPI wallet</option>
                <option value="BANK">Bank</option>
              </MfgSelect>
            </MfgField>
            <MfgField label="Bank ledger name">
              <MfgInput
                value={profileForm.bankLedgerName}
                onChange={(e) => setProfileForm((f) => ({ ...f, bankLedgerName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Bank / UPI account type">
              <MfgSelect
                value={profileForm.defaultBankAccount}
                onChange={(e) => setProfileForm((f) => ({ ...f, defaultBankAccount: e.target.value }))}
              >
                <option value="BANK">Bank account</option>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
              </MfgSelect>
            </MfgField>
          </div>
        </MfgCard>
      )}

      {tab === 'documents' && (
        <MfgCard className="p-4 space-y-4">
          <p className="text-sm text-stone-600">Agreement, rent deed, FSSAI copy, GST certificate, etc.</p>
          <div className="space-y-2">
            {documents.map((d, i) => (
              <div key={i} className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
                <span className="flex-1 font-medium">{d.label}</span>
                <a
                  href={resolveUploadMediaUrl(d.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-700 underline"
                >
                  Open
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await manufacturingApi.removeBranchProfileDocument(id, i);
                      setDocuments((rows) => rows.filter((_, j) => j !== i));
                      toast.success('Document removed');
                      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : 'Remove failed');
                    }
                  }}
                >
                  <Trash2 size={14} className="text-stone-400" />
                </button>
              </div>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-12 items-end border-t border-stone-100 pt-4">
            <div className="sm:col-span-4">
              <MfgField label="Document label">
                <MfgInput
                  value={newDocLabel}
                  onChange={(e) => setNewDocLabel(e.target.value)}
                  placeholder="FSSAI / Rent deed"
                />
              </MfgField>
            </div>
            <div className="sm:col-span-8">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm hover:bg-stone-50">
                <FileUp size={16} />
                {uploadingDoc ? 'Uploading…' : 'Upload document (PDF / image)'}
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadingDoc}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const label = newDocLabel.trim() || file.name;
                    setUploadingDoc(true);
                    try {
                      const doc = await manufacturingApi.uploadBranchProfileDocument(id, file, label);
                      setDocuments((rows) => [...rows, { label: doc.label, url: doc.url }]);
                      setNewDocLabel('');
                      toast.success('Document uploaded');
                      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                    } finally {
                      setUploadingDoc(false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </MfgCard>
      )}

      {tab === 'premises' && (
        <MfgCard className="p-4 space-y-4">
          <p className="text-sm text-stone-600">
            Land / building owners and rent advance help accounts reconcile deposits and monthly rent across
            child companies. HQ sees gaps on{' '}
            <a href="/manufacturing/branches/compliance-desk" className="text-emerald-800 underline">
              Place & compliance desk
            </a>
            .
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <MfgField label="Land owner name">
              <MfgInput
                value={premisesForm.landOwnerName}
                onChange={(e) => setPremisesForm((f) => ({ ...f, landOwnerName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Land owner phone">
              <MfgInput
                value={premisesForm.landOwnerPhone}
                onChange={(e) => setPremisesForm((f) => ({ ...f, landOwnerPhone: e.target.value }))}
              />
            </MfgField>
            <MfgField label="House / shop owner name">
              <MfgInput
                value={premisesForm.houseOwnerName}
                onChange={(e) => setPremisesForm((f) => ({ ...f, houseOwnerName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="House owner phone">
              <MfgInput
                value={premisesForm.houseOwnerPhone}
                onChange={(e) => setPremisesForm((f) => ({ ...f, houseOwnerPhone: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Monthly rent (₹)">
              <MfgInput
                inputMode="decimal"
                value={premisesForm.monthlyRentInr}
                onChange={(e) => setPremisesForm((f) => ({ ...f, monthlyRentInr: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Rent advance / deposit (₹)">
              <MfgInput
                inputMode="decimal"
                value={premisesForm.rentAdvanceInr}
                onChange={(e) => setPremisesForm((f) => ({ ...f, rentAdvanceInr: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Advance paid on">
              <MfgInput
                type="date"
                value={premisesForm.rentAdvancePaidOn}
                onChange={(e) => setPremisesForm((f) => ({ ...f, rentAdvancePaidOn: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Lease start">
              <MfgInput
                type="date"
                value={premisesForm.leaseStart}
                onChange={(e) => setPremisesForm((f) => ({ ...f, leaseStart: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Lease end">
              <MfgInput
                type="date"
                value={premisesForm.leaseEnd}
                onChange={(e) => setPremisesForm((f) => ({ ...f, leaseEnd: e.target.value }))}
              />
            </MfgField>
          </div>
          <MfgField label="Advance / rent notes (for accounts)">
            <MfgInput
              value={premisesForm.rentAdvanceNote}
              onChange={(e) => setPremisesForm((f) => ({ ...f, rentAdvanceNote: e.target.value }))}
              placeholder="e.g. 11 months advance, refundable on exit"
            />
          </MfgField>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
            <p className="text-xs text-stone-500 w-full">After saving, post to branch expenses:</p>
            {premisesForm.monthlyRentInr.trim() && (
              <Link
                href={`/manufacturing/branches/${id}/expenses?prefill=rent`}
                className="rounded-lg bg-emerald-800 px-3 py-2 text-sm font-semibold text-white"
              >
                Record monthly rent
              </Link>
            )}
            {premisesForm.rentAdvanceInr.trim() && (
              <Link
                href={`/manufacturing/branches/${id}/expenses?prefill=advance`}
                className="rounded-lg border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900"
              >
                Record rent advance
              </Link>
            )}
          </div>
        </MfgCard>
      )}

      {tab === 'attendance' && (
        <BranchAttendanceSettingsPanel
          branchId={id}
          profile={profile}
          onSaved={() => qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] })}
        />
      )}

      <div className="flex flex-wrap gap-3">
        <MfgBtn
          onClick={() => saveAllM.mutate()}
          disabled={!form.name.trim() || saveAllM.isPending}
        >
          {saveAllM.isPending ? 'Saving…' : 'Save all & back'}
        </MfgBtn>
        <MfgBtn variant="secondary" onClick={() => router.push(`/manufacturing/branches/${id}`)}>
          Cancel
        </MfgBtn>
      </div>
    </div>
  );
}
