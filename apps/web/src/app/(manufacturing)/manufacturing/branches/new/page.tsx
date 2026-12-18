'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, FileUp, ImagePlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import { PincodeAddressFields, type PincodeAddressValue } from '@/components/india/pincode-address-fields';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type PendingDoc = { file: File; label: string; kind: 'support' | 'other' };

function slugPreview(entityTag: string, name: string) {
  const outlet = name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8) || 'OUTLET';
  return `RB-${entityTag}-${outlet}`;
}

export default function NewRetailBranchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetLegalEntityId = searchParams.get('legalEntityId') ?? '';
  const scopeLockedEntityId = isMfgLegalEntityScopeLocked() ? getMfgLegalEntityId() ?? '' : '';
  const lockedLegalEntityId = presetLegalEntityId || scopeLockedEntityId;
  const [showAdvanced, setShowAdvanced] = useState(true);
  const [showWarehouse, setShowWarehouse] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [supportDocs, setSupportDocs] = useState<PendingDoc[]>([]);
  const [otherDocs, setOtherDocs] = useState<PendingDoc[]>([]);

  useEffect(() => {
    if (!lockedLegalEntityId) return;
    setForm((f) =>
      f.legalEntityId === lockedLegalEntityId ? f : { ...f, legalEntityId: lockedLegalEntityId },
    );
  }, [lockedLegalEntityId]);

  const [form, setForm] = useState({
    legalEntityId: lockedLegalEntityId,
    warehouseId: '',
    autoCreateWarehouse: true,
    code: '',
    name: '',
    branchType: 'DIRECT',
    contactPhone: '',
    contactEmail: '',
    contactPerson: '',
    address: '',
    branchLocation: '',
    invoiceName: '',
    gstin: '',
    foodLicenseNo: '',
    tradeLicenseNo: '',
    metrologyLicenseNo: '',
    labourLicenseNo: '',
    invoicePrefix: '',
    partnerName: '',
    investmentAmount: '',
    locationNote: '',
    notes: '',
  });

  const [pinAddr, setPinAddr] = useState<PincodeAddressValue>({
    pincode: '',
    city: '',
    district: '',
    state: '',
    stateCode: '',
  });

  const companiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: () => manufacturingApi.orgLegalEntities(),
  });
  const orgBranchesQ = useQuery({
    queryKey: ['mfg-org-branches'],
    queryFn: () => manufacturingApi.orgBranches(),
  });
  const warehousesQ = useQuery({
    queryKey: ['mfg-warehouses'],
    queryFn: () => manufacturingApi.warehouses(),
  });
  const retailBranchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches(),
  });
  const brandsQ = useQuery({
    queryKey: ['mfg-org-brands'],
    queryFn: () => manufacturingApi.orgBrands(),
  });

  const companies = (companiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    gstin: string | null;
    isPrimary: boolean;
    state: string | null;
  }>;

  const entityBranchIds = useMemo(() => {
    if (!form.legalEntityId) return new Set<string>();
    const rows = (orgBranchesQ.data?.branches ?? []) as Array<{ id: string; legalEntityId?: string | null }>;
    return new Set(rows.filter((b) => b.legalEntityId === form.legalEntityId).map((b) => b.id));
  }, [form.legalEntityId, orgBranchesQ.data]);

  const warehouses = (warehousesQ.data?.warehouses ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    branchId?: string | null;
  }>;

  const linkedWarehouseIds = useMemo(() => {
    const rows = (retailBranchesQ.data?.branches ?? []) as Array<{ warehouseId?: string }>;
    return new Set(rows.map((r) => r.warehouseId).filter(Boolean) as string[]);
  }, [retailBranchesQ.data]);

  const filteredWarehouses = useMemo(() => {
    const scoped = form.legalEntityId && entityBranchIds.size
      ? warehouses.filter((w) => !w.branchId || entityBranchIds.has(w.branchId))
      : warehouses;
    return scoped.filter((w) => !linkedWarehouseIds.has(w.id));
  }, [form.legalEntityId, entityBranchIds, warehouses, linkedWarehouseIds]);

  const selectedCompany = companies.find((c) => c.id === form.legalEntityId);
  const companyPickerLocked = Boolean(
    lockedLegalEntityId && companies.some((c) => c.id === lockedLegalEntityId),
  );
  const brands = (brandsQ.data?.brands ?? []) as Array<{ legalEntityId?: string | null }>;
  const companyHasBrand = form.legalEntityId
    ? brands.some((b) => b.legalEntityId === form.legalEntityId)
    : true;

  const codePreview = useMemo(() => {
    if (form.code.trim()) return form.code.trim().toUpperCase();
    if (!selectedCompany || !form.name.trim()) return '';
    const tag = selectedCompany.isPrimary
      ? 'HQ'
      : selectedCompany.gstin?.slice(7, 11) ?? selectedCompany.legalName.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase();
    return slugPreview(tag, form.name);
  }, [form.code, form.name, selectedCompany]);

  const saveM = useMutation({
    mutationFn: async () => {
      const created = await manufacturingApi.createRetailBranch({
        legalEntityId: form.legalEntityId,
        autoCreateWarehouse: form.autoCreateWarehouse,
        warehouseId: !form.autoCreateWarehouse && form.warehouseId ? form.warehouseId : undefined,
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        branchType: form.branchType,
        contactPhone: form.contactPhone.trim() || undefined,
        contactEmail: form.contactEmail.trim() || undefined,
        contactPerson: form.contactPerson.trim() || undefined,
        address: form.address.trim() || undefined,
        city: pinAddr.city.trim() || undefined,
        state: pinAddr.state.trim() || undefined,
        pincode: pinAddr.pincode.trim() || undefined,
        branchLocation: form.branchLocation.trim() || undefined,
        invoiceName: form.invoiceName.trim() || undefined,
        gstin: form.gstin.trim() || undefined,
        foodLicenseNo: form.foodLicenseNo.trim() || undefined,
        tradeLicenseNo: form.tradeLicenseNo.trim() || undefined,
        metrologyLicenseNo: form.metrologyLicenseNo.trim() || undefined,
        labourLicenseNo: form.labourLicenseNo.trim() || undefined,
        invoicePrefix: form.invoicePrefix.trim() || undefined,
        partnerName: form.branchType === 'CHANNEL_PARTNER' ? form.partnerName.trim() || undefined : undefined,
        investmentAmount: form.investmentAmount ? Number(form.investmentAmount) : undefined,
        locationNote: form.branchType === 'MOVING' ? form.locationNote.trim() || undefined : undefined,
        notes: form.notes.trim() || undefined,
      });

      const id = (created as { branch?: { id?: string } })?.branch?.id;
      if (!id) return created;

      if (logoFile) {
        await manufacturingApi.uploadBranchLogo(id, logoFile);
      }

      for (const doc of supportDocs) {
        await manufacturingApi.uploadBranchProfileDocument(id, doc.file, `Support — ${doc.file.name}`);
      }
      for (const doc of otherDocs) {
        await manufacturingApi.uploadBranchProfileDocument(id, doc.file, `Other — ${doc.file.name}`);
      }

      return created;
    },
    onSuccess: (data) => {
      toast.success('Retail branch created');
      const id = (data as { branch?: { id?: string } })?.branch?.id;
      router.push(id ? `/manufacturing/branches/${id}` : '/manufacturing/branches');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Create failed'),
  });

  const canSubmit = Boolean(form.legalEntityId && form.name.trim() && companyHasBrand);

  const addDoc = (kind: 'support' | 'other', file: File | null) => {
    if (!file) return;
    const label = kind === 'support' ? 'Support document' : 'Other document';
    if (kind === 'support') setSupportDocs((d) => [...d, { file, label, kind }]);
    else setOtherDocs((d) => [...d, { file, label, kind }]);
  };

  return (
    <div className="space-y-6 max-w-3xl pb-12">
      <div className="flex items-center gap-3">
        <Link
          href="/manufacturing/branches"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200"
        >
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="New retail branch"
          subtitle="Each outlet gets its own sales godown. Company is set when you open this page from a GST company."
        />
      </div>

      <MfgCard className="p-5 space-y-5">
        <MfgField label="Branch type *">
          <MfgSelect
            value={form.branchType}
            onChange={(e) => setForm((f) => ({ ...f, branchType: e.target.value }))}
          >
            <option value="DIRECT">Company direct (Style 1)</option>
            <option value="CHANNEL_PARTNER">Channel partner (Style 2)</option>
            <option value="MOVING">Moving brand / stall (Style 3)</option>
          </MfgSelect>
        </MfgField>

        <MfgField
          label="Company (GST entity) *"
          hint={
            companyPickerLocked
              ? 'Fixed for this child company — open New outlet from GST companies to switch'
              : 'Main company or child company — not plant/depot branch names'
          }
        >
          {companyPickerLocked && selectedCompany ? (
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900">
              <span className="font-semibold">{selectedCompany.legalName}</span>
              {selectedCompany.gstin ? (
                <span className="ml-2 font-mono text-stone-600 text-xs">{selectedCompany.gstin}</span>
              ) : null}
            </div>
          ) : (
            <MfgSelect
              value={form.legalEntityId}
              onChange={(e) => setForm((f) => ({ ...f, legalEntityId: e.target.value, warehouseId: '' }))}
            >
              <option value="">Select company…</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.isPrimary ? '★ ' : ''}
                  {c.legalName}
                  {c.gstin ? ` · ${c.gstin}` : ' · No GST'}
                </option>
              ))}
            </MfgSelect>
          )}
        </MfgField>

        {form.legalEntityId && !companyHasBrand ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            This company has no brand yet.{' '}
            <Link href="/manufacturing/setup/org#brands" className="font-semibold underline">
              Add a brand
            </Link>{' '}
            before creating a retail outlet (branch stock requests use brand-linked products only).
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <MfgField label="Display name *" hint="Counter / outlet name on bills">
            <MfgInput
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Balaji Store Tirupati"
            />
          </MfgField>
          <MfgField
            label="Retail code"
            hint={codePreview ? `Auto: ${codePreview} if left blank` : 'Auto-generated from company + name'}
          >
            <MfgInput
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder={codePreview || 'Auto'}
            />
          </MfgField>
        </div>

        <button
          type="button"
          className="flex w-full items-center justify-between rounded-xl border border-stone-200 px-4 py-3 text-left text-sm font-medium text-stone-800"
          onClick={() => setShowWarehouse((v) => !v)}
        >
          <span>Sales warehouse (optional)</span>
          <ChevronDown size={18} className={`transition ${showWarehouse ? 'rotate-180' : ''}`} />
        </button>

        {showWarehouse ? (
          <div className="space-y-3 rounded-xl border border-stone-100 bg-stone-50/80 p-4">
            <p className="text-xs text-stone-600">
              Small branches can skip godown — stock billing needs a warehouse later.
            </p>
            <label className="flex items-start gap-2 text-sm text-stone-700">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.autoCreateWarehouse}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    autoCreateWarehouse: e.target.checked,
                    warehouseId: e.target.checked ? '' : f.warehouseId,
                  }))
                }
              />
              <span>
                <span className="font-medium">Create dedicated sales warehouse</span>
                <span className="block text-xs text-stone-500 mt-0.5">
                  One godown per retail outlet when you need branch stock tracking.
                </span>
              </span>
            </label>
            {form.autoCreateWarehouse ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                Auto-create: <span className="font-medium">{form.name.trim() || 'Outlet'} Store</span>
              </p>
            ) : (
              <MfgField label="Link existing godown (optional)">
                <MfgSelect
                  value={form.warehouseId}
                  onChange={(e) => setForm((f) => ({ ...f, warehouseId: e.target.value }))}
                >
                  <option value="">No warehouse</option>
                  {filteredWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
            )}
          </div>
        ) : null}

        {form.branchType === 'CHANNEL_PARTNER' ? (
          <div className="grid gap-4 sm:grid-cols-2 border-t border-stone-100 pt-4">
            <MfgField label="Partner name">
              <MfgInput
                value={form.partnerName}
                onChange={(e) => setForm((f) => ({ ...f, partnerName: e.target.value }))}
              />
            </MfgField>
            <MfgField label="Investment (₹)">
              <MfgInput
                type="number"
                value={form.investmentAmount}
                onChange={(e) => setForm((f) => ({ ...f, investmentAmount: e.target.value }))}
              />
            </MfgField>
          </div>
        ) : null}

        {form.branchType === 'MOVING' ? (
          <MfgField label="Stall / event note">
            <MfgInput
              value={form.locationNote}
              onChange={(e) => setForm((f) => ({ ...f, locationNote: e.target.value }))}
              placeholder="Necklace Road event · 1 day"
            />
          </MfgField>
        ) : null}

        <button
          type="button"
          className="flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-left text-sm font-semibold text-emerald-900"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          <span>Advanced — address, licences, billing &amp; print</span>
          <ChevronDown size={18} className={`transition ${showAdvanced ? 'rotate-180' : ''}`} />
        </button>

        {showAdvanced ? (
          <div className="space-y-5 border-t border-stone-100 pt-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">Address &amp; location</p>
              <MfgField label="Branch address">
                <textarea
                  className="mt-1 w-full min-h-[72px] rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Door no, street, area"
                />
              </MfgField>
              <div className="mt-3">
                <PincodeAddressFields value={pinAddr} onChange={setPinAddr} mode="manufacturing" />
              </div>
              <div className="mt-3">
              <MfgField label="Branch location (maps link / landmark)">
                <MfgInput
                  value={form.branchLocation}
                  onChange={(e) => setForm((f) => ({ ...f, branchLocation: e.target.value }))}
                  placeholder="Google Maps URL or landmark near temple"
                />
              </MfgField>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">Contact</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <MfgField label="Contact person">
                  <MfgInput
                    value={form.contactPerson}
                    onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="Mobile">
                  <MfgInput
                    value={form.contactPhone}
                    onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                    placeholder="10-digit"
                  />
                </MfgField>
                <div className="sm:col-span-2">
                <MfgField label="Email">
                  <MfgInput
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
                  />
                </MfgField>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">Licences &amp; GST</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <MfgField label="FSSAI licence no.">
                  <MfgInput
                    value={form.foodLicenseNo}
                    onChange={(e) => setForm((f) => ({ ...f, foodLicenseNo: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="Trade licence no.">
                  <MfgInput
                    value={form.tradeLicenseNo}
                    onChange={(e) => setForm((f) => ({ ...f, tradeLicenseNo: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="GSTIN (optional)" hint="Leave blank if billing under company GST">
                  <MfgInput
                    value={form.gstin}
                    onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                    placeholder="37AAAAA0000A1Z5"
                  />
                </MfgField>
                <MfgField label="Metrology licence no.">
                  <MfgInput
                    value={form.metrologyLicenseNo}
                    onChange={(e) => setForm((f) => ({ ...f, metrologyLicenseNo: e.target.value }))}
                  />
                </MfgField>
                <div className="sm:col-span-2">
                <MfgField label="Labour licence no.">
                  <MfgInput
                    value={form.labourLicenseNo}
                    onChange={(e) => setForm((f) => ({ ...f, labourLicenseNo: e.target.value }))}
                  />
                </MfgField>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">Billing &amp; print</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <MfgField label="Invoice / bill name" hint="Defaults to display name">
                  <MfgInput
                    value={form.invoiceName}
                    onChange={(e) => setForm((f) => ({ ...f, invoiceName: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="Invoice prefix" hint="e.g. BAL-TPT for BAL-TPT-2026-00001">
                  <MfgInput
                    value={form.invoicePrefix}
                    onChange={(e) => setForm((f) => ({ ...f, invoicePrefix: e.target.value.toUpperCase() }))}
                    placeholder="BAL-TPT"
                  />
                </MfgField>
              </div>
              <div className="mt-3">
              <MfgField
                label="Branch logo (optional)"
                hint="If empty, company invoice logo from settings is used on prints"
              >
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-stone-300 px-4 py-3 text-sm text-stone-600 hover:bg-stone-50">
                  <ImagePlus size={18} />
                  {logoFile ? logoFile.name : 'Upload branch logo (PNG/JPG)'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </MfgField>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">Documents</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-stone-300 px-4 py-3 text-sm text-stone-600 hover:bg-stone-50">
                  <FileUp size={18} />
                  Add support document
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      addDoc('support', e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-stone-300 px-4 py-3 text-sm text-stone-600 hover:bg-stone-50">
                  <FileUp size={18} />
                  Add other document
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      addDoc('other', e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {(supportDocs.length > 0 || otherDocs.length > 0) && (
                <ul className="mt-2 space-y-1 text-xs text-stone-600">
                  {[...supportDocs, ...otherDocs].map((d, i) => (
                    <li key={`${d.kind}-${i}`}>
                      {d.kind === 'support' ? 'Support' : 'Other'}: {d.file.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <MfgField label="Internal notes">
              <textarea
                className="mt-1 w-full min-h-[64px] rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </MfgField>
          </div>
        ) : null}

        <MfgBtn className="w-full sm:w-auto" disabled={!canSubmit || saveM.isPending} onClick={() => saveM.mutate()}>
          {saveM.isPending ? 'Creating…' : 'Create branch'}
        </MfgBtn>
      </MfgCard>
    </div>
  );
}
