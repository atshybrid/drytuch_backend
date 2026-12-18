'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Tag, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import {
  LegalEntityForm,
  emptyLegalEntityForm,
  legalEntityFormToApiBody,
  legalEntityRowToForm,
  type LegalEntityFormValue,
} from '@/components/manufacturing/legal-entity-form';
import { MfgMultiEntityGuide } from '@/components/manufacturing/mfg-multi-entity-guide';
import {
  OrgCompaniesHub,
  OrgPlantBranchMappingTable,
  type OrgHubLegalEntityRow,
  type UnitFinanceRow,
} from '@/features/manufacturing/org/org-companies-hub';

type LegalEntityRow = OrgHubLegalEntityRow & {
  pan: string | null;
  address?: string | null;
  pincode?: string | null;
  stateCode: string | null;
  district?: string | null;
  isGstRegistered?: boolean;
};

type BusinessUnitRow = { id: string; name: string; code: string };

type OrgBranchRow = {
  id: string;
  name: string;
  code: string;
  state: string | null;
  stateCode: string | null;
  legalEntityId: string | null;
  businessUnitId: string;
  businessUnit: { id: string; name: string; code: string };
};

type BuForm = { name: string; code: string };

type BrandRow = {
  id: string;
  legalEntityId: string | null;
  code: string;
  name: string;
  description?: string | null;
  isPrimary: boolean;
};

type BrandForm = { legalEntityId: string; code: string; name: string; isPrimary: boolean };

export default function ManufacturingOrgSetupPage() {
  const qc = useQueryClient();

  const entitiesQ = useQuery({ queryKey: ['mfg-org-entities'], queryFn: manufacturingApi.orgLegalEntities });
  const unitsQ = useQuery({ queryKey: ['mfg-org-units'], queryFn: manufacturingApi.orgBusinessUnits });
  const branchesQ = useQuery({ queryKey: ['mfg-org-branches'], queryFn: manufacturingApi.orgBranches });
  const brandsQ = useQuery({
    queryKey: ['mfg-org-brands'],
    queryFn: () => manufacturingApi.orgBrands(),
    refetchOnWindowFocus: true,
  });
  const unitFinanceQ = useQuery({
    queryKey: ['mfg-org-unit-finance'],
    queryFn: () => manufacturingApi.orgUnitFinance(),
  });
  const testingGuideQ = useQuery({
    queryKey: ['mfg-org-testing-guide'],
    queryFn: () => manufacturingApi.orgTestingGuide(),
  });
  const testingGuide = testingGuideQ.data?.guide as {
    title?: string;
    faqTitle?: string;
    faq?: Array<{ id: string; question: string; answerEn: string; answerTe?: string }>;
    webFlows?: Array<{
      id: string;
      title: string;
      titleTe?: string;
      steps: Array<{
        order: number;
        label: string;
        href: string;
        detailEn: string;
        detailTe?: string;
      }>;
    }>;
    units?: Array<{ code: string; role: string; gstin: string; retail: string }>;
    steps?: Array<{ step: number; title: string; path: string; actions: string[] }>;
  } | undefined;

  const entities = (entitiesQ.data?.legalEntities ?? []) as LegalEntityRow[];
  const units = (unitsQ.data?.data ?? []) as BusinessUnitRow[];
  const branches = (branchesQ.data?.branches ?? []) as OrgBranchRow[];
  const brands = (brandsQ.data?.brands ?? []) as BrandRow[];
  const [entitySheet, setEntitySheet] = useState<'create' | 'edit' | null>(null);
  const [editEntity, setEditEntity] = useState<LegalEntityRow | null>(null);
  const [entityForm, setEntityForm] = useState<LegalEntityFormValue>(emptyLegalEntityForm());

  const [buSheet, setBuSheet] = useState<'create' | 'edit' | null>(null);
  const [editBu, setEditBu] = useState<BusinessUnitRow | null>(null);
  const [buForm, setBuForm] = useState<BuForm>({ name: '', code: '' });

  const [brandSheet, setBrandSheet] = useState<'create' | 'edit' | null>(null);
  const [editBrand, setEditBrand] = useState<BrandRow | null>(null);
  /** When set, GST company is fixed (opened from a company card — avoids saving to wrong entity). */
  const [brandEntityLock, setBrandEntityLock] = useState<string | null>(null);
  const [brandForm, setBrandForm] = useState<BrandForm>({
    legalEntityId: '',
    code: '',
    name: '',
    isPrimary: false,
  });

  const openCreateEntity = () => {
    setEditEntity(null);
    setEntityForm(emptyLegalEntityForm());
    setEntitySheet('create');
  };

  const openCreateChildCompany = () => {
    setEditEntity(null);
    setEntityForm({ ...emptyLegalEntityForm(), isPrimary: false });
    setEntitySheet('create');
  };

  const openEditEntity = (row: OrgHubLegalEntityRow) => {
    const full = entities.find((e) => e.id === row.id);
    if (!full) return;
    setEditEntity(full);
    setEntityForm(legalEntityRowToForm(full));
    setEntitySheet('edit');
  };

  const seedDemoM = useMutation({
    mutationFn: () => manufacturingApi.seedOrgDemoGroup(),
    onSuccess: (data) => {
      toast.success((data as { message?: string }).message ?? 'Demo group seeded');
      qc.invalidateQueries({ queryKey: ['mfg-org-entities'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-units'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-branches'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-unit-finance'] });
      qc.invalidateQueries({ queryKey: ['mfg-warehouses'] });
      qc.invalidateQueries({ queryKey: ['mfg-retail-branches'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Seed failed'),
  });

  const saveEntityM = useMutation({
    mutationFn: async () => {
      const body = legalEntityFormToApiBody(entityForm);
      if (entitySheet === 'create') return manufacturingApi.createOrgLegalEntity(body);
      if (!editEntity) throw new Error('No entity');
      return manufacturingApi.updateOrgLegalEntity(editEntity.id, body);
    },
    onSuccess: (data) => {
      const prov = (data as { provision?: { internalCustomer?: { code: string } } } | undefined)?.provision;
      if (entitySheet === 'create' && prov?.internalCustomer?.code) {
        toast.success(
          `Child company created — B2B customer ${prov.internalCustomer.code} ready for internal sales invoice`,
        );
      } else {
        toast.success(entitySheet === 'create' ? 'Legal entity created' : 'Legal entity updated');
      }
      qc.invalidateQueries({ queryKey: ['mfg-org-entities'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-brands'] });
      setEntitySheet(null);
      setEditEntity(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const completeChildSetupM = useMutation({
    mutationFn: (legalEntityId: string) => manufacturingApi.completeChildLegalEntitySetup(legalEntityId),
    onSuccess: () => {
      toast.success('Child company setup finished — brand, depot & B2B customer ready');
      qc.invalidateQueries({ queryKey: ['mfg-org-brands'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-branches'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-unit-finance'] });
      qc.invalidateQueries({ queryKey: ['mfg-warehouses'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Setup failed'),
  });

  const removeEntityM = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteOrgLegalEntity(id),
    onSuccess: (data) => {
      toast.success(`Removed ${(data as { legalName?: string }).legalName ?? 'company'}`);
      qc.invalidateQueries({ queryKey: ['mfg-org-entities'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-brands'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-branches'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-unit-finance'] });
      qc.invalidateQueries({ queryKey: ['mfg-warehouses'] });
      qc.invalidateQueries({ queryKey: ['mfg-legal-entities'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Remove failed'),
  });

  const confirmRemoveCompany = (row: OrgHubLegalEntityRow) => {
    const msg = row.isPrimary
      ? `Remove duplicate plant "${row.legalName}"? Keep the copy that has sales data. This cannot be undone.`
      : `Remove child company "${row.legalName}" and its auto-created brand/depot? Only allowed if there are no sales bills.`;
    if (!window.confirm(msg)) return;
    removeEntityM.mutate(row.id);
  };

  const openCreateBu = () => {
    setEditBu(null);
    setBuForm({ name: '', code: '' });
    setBuSheet('create');
  };

  const openEditBu = (row: BusinessUnitRow) => {
    setEditBu(row);
    setBuForm({ name: row.name, code: row.code });
    setBuSheet('edit');
  };

  const saveBuM = useMutation({
    mutationFn: async () => {
      const body = { name: buForm.name.trim(), code: buForm.code.trim().toUpperCase() };
      if (buSheet === 'create') return manufacturingApi.createOrgBusinessUnit(body);
      if (!editBu) throw new Error('No business unit');
      return manufacturingApi.updateOrgBusinessUnit(editBu.id, body);
    },
    onSuccess: () => {
      toast.success(buSheet === 'create' ? 'Business unit created' : 'Business unit updated');
      qc.invalidateQueries({ queryKey: ['mfg-org-units'] });
      setBuSheet(null);
      setEditBu(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const openCreateBrand = (legalEntityId?: string) => {
    setEditBrand(null);
    const entityId = legalEntityId ?? entities[0]?.id ?? '';
    const hasPrimaryForEntity = brands.some(
      (b) => b.legalEntityId === entityId && b.isPrimary,
    );
    setBrandEntityLock(legalEntityId ?? null);
    setBrandForm({
      legalEntityId: entityId,
      code: '',
      name: '',
      isPrimary: Boolean(entityId && !hasPrimaryForEntity),
    });
    setBrandSheet('create');
  };

  const openEditBrand = (row: BrandRow) => {
    setBrandEntityLock(null);
    setEditBrand(row);
    setBrandForm({
      legalEntityId: row.legalEntityId ?? '',
      code: row.code,
      name: row.name,
      isPrimary: row.isPrimary,
    });
    setBrandSheet('edit');
  };

  const saveBrandM = useMutation({
    mutationFn: async () => {
      if (brandSheet === 'create') {
        const legalEntityId = (brandEntityLock ?? brandForm.legalEntityId)?.trim();
        if (!legalEntityId) {
          throw new ApiError(400, 'Select which GST company this brand belongs to');
        }
        return manufacturingApi.createOrgBrand({
          name: brandForm.name.trim(),
          legalEntityId,
          ...(brandForm.code.trim() ? { code: brandForm.code.trim().toUpperCase() } : {}),
          isPrimary: brandForm.isPrimary,
        });
      }
      if (!editBrand) throw new Error('No brand');
      return manufacturingApi.updateOrgBrand(editBrand.id, {
        name: brandForm.name.trim(),
        code: brandForm.code.trim().toUpperCase(),
        isPrimary: brandForm.isPrimary,
      });
    },
    onSuccess: () => {
      const ent = entities.find((e) => e.id === (brandEntityLock ?? brandForm.legalEntityId));
      toast.success(
        brandSheet === 'create'
          ? `Brand created${ent ? ` for ${ent.legalName}` : ''}`
          : 'Brand updated',
      );
      qc.invalidateQueries({ queryKey: ['mfg-org-brands'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-unit-finance'] });
      setBrandSheet(null);
      setEditBrand(null);
      setBrandEntityLock(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const deleteBrandM = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteOrgBrand(id),
    onSuccess: () => {
      toast.success('Brand removed');
      qc.invalidateQueries({ queryKey: ['mfg-org-brands'] });
      qc.invalidateQueries({ queryKey: ['mfg-org-unit-finance'] });
      setBrandSheet(null);
      setEditBrand(null);
      setBrandEntityLock(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  const confirmDeleteBrand = (row: BrandRow) => {
    const msg = `Remove brand "${row.name}" (${row.code})? Outlets and stock requests will no longer list this brand.`;
    if (!window.confirm(msg)) return;
    deleteBrandM.mutate(row.id);
  };

  const mapBranchM = useMutation({
    mutationFn: ({ branchId, legalEntityId }: { branchId: string; legalEntityId: string | null }) =>
      manufacturingApi.updateOrgBranch(branchId, { legalEntityId }),
    onSuccess: () => {
      toast.success('Branch mapping saved');
      qc.invalidateQueries({ queryKey: ['mfg-org-branches'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  if (entitiesQ.isLoading || unitsQ.isLoading || branchesQ.isLoading || brandsQ.isLoading) {
    return <MfgLoadingPanel label="Loading organisation…" />;
  }

  const entityLabel = (id: string | null) => {
    if (!id) return '—';
    const e = entities.find((x) => x.id === id);
    return e ? `${e.legalName}${e.gstin ? ` (${e.gstin})` : ''}` : '—';
  };

  const unitFinanceUnits = (unitFinanceQ.data?.units ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-8 pb-10">
      <OrgCompaniesHub
        entities={entities}
        brands={brands}
        branches={branches}
        unitFinanceUnits={unitFinanceUnits as UnitFinanceRow[]}
        onEditCompany={openEditEntity}
        onAddChildCompany={openCreateChildCompany}
        onAddBrand={openCreateBrand}
        onEditBrand={openEditBrand}
        onDeleteBrand={confirmDeleteBrand}
        onCompleteChildSetup={(id) => completeChildSetupM.mutate(id)}
        completingChildSetup={completeChildSetupM.isPending}
        onRemoveCompany={confirmRemoveCompany}
        removingCompany={removeEntityM.isPending}
      />

      <p className="text-sm text-stone-600 px-1">
        Invoice print layout —{' '}
        <Link href="/manufacturing/settings/invoice" className="text-emerald-800 underline font-medium">
          Group print templates
        </Link>
        {' · '}
        <Link href="/manufacturing/setup" className="text-emerald-800 underline font-medium">
          Business profile
        </Link>
      </p>

      <details className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 group">
        <summary className="cursor-pointer font-semibold text-stone-900 list-none flex items-center justify-between">
          Advanced group setup
          <span className="text-xs font-normal text-stone-500">Business units · plant mapping · demo seed</span>
        </summary>
        <div className="mt-6 space-y-8 pt-2 border-t border-stone-200">
          <div className="flex flex-wrap gap-2">
            <MfgBtn variant="secondary" size="sm" onClick={openCreateEntity}>
              <Plus size={14} className="mr-1" /> Add any legal entity
            </MfgBtn>
            <MfgBtn variant="secondary" size="sm" disabled={seedDemoM.isPending} onClick={() => seedDemoM.mutate()}>
              <FlaskConical size={14} className="mr-1" /> Seed 3-unit demo
            </MfgBtn>
          </div>

          <MfgMultiEntityGuide
            faqTitle={testingGuide?.faqTitle}
            faq={testingGuide?.faq}
            webFlows={testingGuide?.webFlows}
          />

          <section className="space-y-3">
            <h3 className="font-semibold text-stone-900">Business units</h3>
            <div className="flex justify-end">
              <MfgBtn size="sm" onClick={openCreateBu}>
                <Plus size={14} className="mr-1" /> Add unit
              </MfgBtn>
            </div>
            {!units.length ? (
              <MfgCard className="p-4 text-sm text-stone-500">No business units.</MfgCard>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {units.map((u) => (
                  <MfgCard key={u.id} className="p-3 flex justify-between text-sm">
                    <span className="font-medium">{u.name} <span className="font-mono text-stone-400">{u.code}</span></span>
                    <button type="button" className="text-emerald-800" onClick={() => openEditBu(u)}>Edit</button>
                  </MfgCard>
                ))}
              </div>
            )}
          </section>

          <section id="brands" className="space-y-3 scroll-mt-6">
            <h3 className="font-semibold text-stone-900">All brands (group)</h3>
            <MfgBtn size="sm" onClick={() => openCreateBrand()}>
              <Tag size={14} className="mr-1" /> Add brand
            </MfgBtn>
            <div className="flex flex-wrap gap-2">
              {brands.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => openEditBrand(b)}
                  className="rounded-full border border-stone-200 px-3 py-1 text-sm"
                >
                  {b.name} · {entityLabel(b.legalEntityId)}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold text-stone-900">Plant / identity branch → GST company</h3>
            <p className="text-sm text-stone-600">Only needed for factory &amp; depot identity — not retail counters.</p>
            {!branches.length ? (
              <MfgCard className="p-4 text-sm text-stone-500">No branches.</MfgCard>
            ) : (
              <OrgPlantBranchMappingTable
                entities={entities}
                branches={branches}
                onMapBranch={(branchId, legalEntityId) => mapBranchM.mutate({ branchId, legalEntityId })}
                mappingBranch={mapBranchM.isPending}
              />
            )}
          </section>
        </div>
      </details>

      <MfgSheet
        open={entitySheet !== null}
        onClose={() => { setEntitySheet(null); setEditEntity(null); }}
        title={
          entitySheet === 'create'
            ? entityForm.isPrimary
              ? 'Add legal entity'
              : 'Add child trading company'
            : 'Edit GST company'
        }
      >
        <LegalEntityForm
          value={entityForm}
          onChange={setEntityForm}
          onSave={() => saveEntityM.mutate()}
          saving={saveEntityM.isPending}
        />
      </MfgSheet>

      <MfgSheet
        open={brandSheet !== null}
        onClose={() => {
          setBrandSheet(null);
          setEditBrand(null);
          setBrandEntityLock(null);
        }}
        title={
          brandSheet === 'create'
            ? brandEntityLock
              ? `Add brand · ${entityLabel(brandEntityLock)}`
              : 'Add brand'
            : 'Edit brand'
        }
      >
        <div className="space-y-4 p-4">
          {brandEntityLock ? (
            <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              This brand will be linked to <strong>{entityLabel(brandEntityLock)}</strong> only (child
              trading GST). Select that company card first if you meant a different unit.
            </p>
          ) : null}
          <label className="block text-sm">
            <span className="text-stone-600">Brand name *</span>
            <MfgInput
              className="mt-1"
              value={brandForm.name}
              onChange={(e) => setBrandForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Vedic Hivery"
              autoFocus
            />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">GST company *</span>
            <select
              className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
              value={brandEntityLock ?? brandForm.legalEntityId}
              disabled={brandSheet === 'edit' || Boolean(brandEntityLock)}
              onChange={(e) => setBrandForm((f) => ({ ...f, legalEntityId: e.target.value }))}
            >
              <option value="">— Select GST company —</option>
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.legalName}
                  {ent.isPrimary ? ' (Plant / HQ)' : ' (Child trading)'}
                </option>
              ))}
            </select>
            <p className="text-xs text-stone-500 mt-1">
              Brands without a GST company do not show under child units or on new outlet setup.
            </p>
          </label>
          {brandSheet === 'edit' ? (
            <label className="block text-sm">
              <span className="text-stone-600">Code</span>
              <MfgInput
                className="mt-1 font-mono uppercase"
                value={brandForm.code}
                onChange={(e) => setBrandForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              />
            </label>
          ) : (
            <p className="text-xs text-stone-500">Short code is auto-generated from the name.</p>
          )}
          {brandForm.legalEntityId ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={brandForm.isPrimary}
                onChange={(e) => setBrandForm((f) => ({ ...f, isPrimary: e.target.checked }))}
              />
              <span className="text-stone-600">Primary brand for this GST company</span>
            </label>
          ) : null}
          <MfgBtn
            className="w-full"
            onClick={() => saveBrandM.mutate()}
            disabled={
              saveBrandM.isPending ||
              deleteBrandM.isPending ||
              !brandForm.name.trim() ||
              !(brandEntityLock ?? brandForm.legalEntityId)
            }
          >
            {saveBrandM.isPending ? 'Saving…' : 'Save'}
          </MfgBtn>
          {brandSheet === 'edit' && editBrand ? (
            <MfgBtn
              type="button"
              variant="danger"
              className="w-full"
              disabled={saveBrandM.isPending || deleteBrandM.isPending}
              onClick={() => confirmDeleteBrand(editBrand)}
            >
              {deleteBrandM.isPending ? 'Removing…' : 'Remove brand'}
            </MfgBtn>
          ) : null}
        </div>
      </MfgSheet>

      <MfgSheet
        open={buSheet !== null}
        onClose={() => { setBuSheet(null); setEditBu(null); }}
        title={buSheet === 'create' ? 'Add business unit' : 'Edit business unit'}
      >
        <div className="space-y-4 p-4">
          <label className="block text-sm">
            <span className="text-stone-600">Name *</span>
            <MfgInput
              className="mt-1"
              value={buForm.name}
              onChange={(e) => setBuForm((f) => ({ ...f, name: e.target.value }))}
            />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Code *</span>
            <MfgInput
              className="mt-1 font-mono uppercase"
              value={buForm.code}
              onChange={(e) => setBuForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
          </label>
          <MfgBtn
            className="w-full"
            onClick={() => saveBuM.mutate()}
            disabled={saveBuM.isPending || !buForm.name.trim() || !buForm.code.trim()}
          >
            {saveBuM.isPending ? 'Saving…' : 'Save'}
          </MfgBtn>
        </div>
      </MfgSheet>
    </div>
  );
}
