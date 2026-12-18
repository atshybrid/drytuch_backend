'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Factory,
  Landmark,
  Pencil,
  Plus,
  Store,
  Tag,
  Wallet,
} from 'lucide-react';
import { formatInr } from '@/lib/utils';
import { setMfgFinanceEntityView } from '@/features/manufacturing/legal-entity/use-mfg-finance-legal-entity';
import { childTradeDeskPath } from '@/lib/mfg-auth';
import { MfgBtn, MfgCard, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';

export type OrgHubLegalEntityRow = {
  id: string;
  legalName: string;
  gstin: string | null;
  isPrimary: boolean;
  state: string | null;
  city: string | null;
};

type LegalEntityRow = OrgHubLegalEntityRow;

type BrandRow = {
  id: string;
  legalEntityId: string | null;
  code: string;
  name: string;
  isPrimary: boolean;
};

type OrgBranchRow = {
  id: string;
  name: string;
  code: string;
  legalEntityId: string | null;
  businessUnit?: { name: string };
};

export type UnitFinanceRow = {
  legalEntityId: string;
  legalName: string;
  gstin?: string | null;
  isPrimary?: boolean;
  finance?: Record<string, number>;
  retailBranches?: Array<{ id: string; code: string; name: string }>;
  warehouses?: Array<{ id: string; code: string; name: string; kind?: string }>;
};

type Props = {
  entities: LegalEntityRow[];
  brands: BrandRow[];
  branches: OrgBranchRow[];
  unitFinanceUnits: UnitFinanceRow[];
  onEditCompany: (row: LegalEntityRow) => void;
  onAddChildCompany: () => void;
  onAddBrand: (legalEntityId: string) => void;
  onEditBrand: (row: BrandRow) => void;
  onDeleteBrand?: (row: BrandRow) => void;
  onCompleteChildSetup?: (legalEntityId: string) => void;
  completingChildSetup?: boolean;
  onRemoveCompany?: (row: LegalEntityRow) => void;
  removingCompany?: boolean;
};

export function OrgCompaniesHub({
  entities,
  brands,
  branches,
  unitFinanceUnits,
  onEditCompany,
  onAddChildCompany,
  onAddBrand,
  onEditBrand,
  onDeleteBrand,
  onCompleteChildSetup,
  completingChildSetup,
  onRemoveCompany,
  removingCompany,
}: Props) {
  const router = useRouter();
  const primary = entities.find((e) => e.isPrimary);
  const children = entities.filter((e) => !e.isPrimary);

  const duplicateGstinIds = useMemo(() => {
    const byGstin = new Map<string, string[]>();
    for (const e of entities) {
      const g = (e.gstin ?? '').trim().toUpperCase();
      if (!g) continue;
      const list = byGstin.get(g) ?? [];
      list.push(e.id);
      byGstin.set(g, list);
    }
    const dup = new Set<string>();
    for (const ids of byGstin.values()) {
      if (ids.length > 1) ids.forEach((id) => dup.add(id));
    }
    return dup;
  }, [entities]);

  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    if (activeId && entities.some((e) => e.id === activeId)) return;
    if (primary) setActiveId(primary.id);
    else if (entities[0]) setActiveId(entities[0].id);
  }, [activeId, primary, entities]);

  const active = entities.find((e) => e.id === activeId);
  const activeFinance = unitFinanceUnits.find((u) => u.legalEntityId === activeId);

  const entityBrands = useMemo(
    () => brands.filter((b) => b.legalEntityId === activeId),
    [brands, activeId],
  );

  const entityDepotBranches = useMemo(
    () => branches.filter((b) => b.legalEntityId === activeId),
    [branches, activeId],
  );

  const outlets = activeFinance?.retailBranches ?? [];
  const depots = (activeFinance?.warehouses ?? []).filter((w) => w.kind === 'DEPOT' || !w.kind);

  const openFinance = (path: string) => {
    if (activeId) setMfgFinanceEntityView(activeId);
    router.push(path);
  };

  return (
    <div className="space-y-8 pb-10">
      <MfgPageHeader
        eyebrow="Masters & setup"
        title="GST companies"
        subtitle="Select one company — brands, outlets, depot & bank are scoped to that GST. Plant vs child trading is separate."
        breadcrumb={[
          { label: 'Setup', href: '/manufacturing/setup' },
          { label: 'GST companies' },
        ]}
      />

      <MfgCard className="p-4 text-sm text-stone-700 bg-emerald-50/50 border-emerald-200">
        <p className="font-semibold text-stone-900">Simple rule</p>
        <ul className="mt-2 space-y-1 list-disc pl-5">
          <li>
            <strong>Manufacturing plant</strong> — factory, FG stock, internal sales to children.
          </li>
          <li>
            <strong>Child trading company</strong> — own GSTIN, depot, bank, branches, P&amp;L (not mixed with plant).
          </li>
        </ul>
      </MfgCard>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">Select company</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {entities.map((ent) => {
            const fin = unitFinanceUnits.find((u) => u.legalEntityId === ent.id)?.finance;
            const selected = ent.id === activeId;
            return (
              <button
                key={ent.id}
                type="button"
                onClick={() => setActiveId(ent.id)}
                className={`text-left rounded-2xl border-2 p-4 mfg-transition ${
                  selected
                    ? 'border-emerald-600 bg-white shadow-sm ring-2 ring-emerald-600/20'
                    : 'border-stone-200 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-2xs font-bold uppercase px-2 py-0.5 rounded-full ${
                      ent.isPrimary ? 'bg-stone-800 text-white' : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {ent.isPrimary ? 'Plant / HQ' : 'Child trading'}
                  </span>
                  <button
                    type="button"
                    className="text-emerald-800 text-xs font-semibold"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditCompany(ent);
                    }}
                  >
                    <Pencil size={12} className="inline" /> Edit
                  </button>
                </div>
                <p className="mt-2 font-bold text-stone-900 leading-snug">{ent.legalName}</p>
                <p className="text-xs font-mono text-stone-500 mt-1">{ent.gstin ?? 'No GSTIN'}</p>
                {duplicateGstinIds.has(ent.id) ? (
                  <p className="text-2xs font-semibold text-amber-800 mt-1">Duplicate GSTIN — remove extra copy</p>
                ) : null}
                {fin ? (
                  <p className="text-xs text-stone-600 mt-2">
                    Sales {formatInr(fin.salesTotal ?? 0)} ·{' '}
                    {(unitFinanceUnits.find((u) => u.legalEntityId === ent.id)?.retailBranches ?? []).length} outlets
                  </p>
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onAddChildCompany}
            className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50/80 p-4 text-stone-600 hover:border-emerald-500 hover:text-emerald-900"
          >
            <Plus size={22} aria-hidden="true" />
            <span className="font-semibold text-sm">Add child trading company</span>
            <span className="text-xs text-center">New state GST + depot + bank auto-setup</span>
          </button>
        </div>
      </section>

      {active ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-stone-900">{active.legalName}</h2>
              <p className="text-sm text-stone-600">
                {[active.city, active.state].filter(Boolean).join(' · ') || 'Location not set'}
                {active.gstin ? ` · ${active.gstin}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!active.isPrimary ? (
                <MfgBtn
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => {
                    setMfgFinanceEntityView(active.id);
                    router.push(childTradeDeskPath(active.id));
                  }}
                >
                  <Store size={16} className="mr-1" /> Open trade desk
                </MfgBtn>
              ) : (
                <Link href="/manufacturing">
                  <MfgBtn variant="secondary" size="sm">
                    <Factory size={16} className="mr-1" /> Plant command center
                  </MfgBtn>
                </Link>
              )}
              {onRemoveCompany ? (
                <MfgBtn
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="text-red-800 hover:bg-red-50"
                  disabled={removingCompany}
                  onClick={() => onRemoveCompany(active)}
                >
                  Remove company
                </MfgBtn>
              ) : null}
            </div>
          </div>

          {activeFinance?.finance ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Sales', value: formatInr(activeFinance.finance.salesTotal ?? 0) },
                { label: 'Due', value: formatInr(activeFinance.finance.receivable ?? 0) },
                { label: 'Expenses', value: formatInr(activeFinance.finance.expenses ?? 0) },
                { label: 'Cash in', value: formatInr(activeFinance.finance.cashIn ?? 0) },
              ].map((k) => (
                <MfgCard key={k.label} padding="sm">
                  <p className="text-xs text-stone-500">{k.label}</p>
                  <p className="text-lg font-bold text-stone-900 tabular-nums">{k.value}</p>
                </MfgCard>
              ))}
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {!active.isPrimary ? (
              <button
                type="button"
                className="text-left"
                onClick={() => openFinance('/manufacturing/trade/child/finance')}
              >
                <MfgCard padding="sm" className="hover:border-emerald-300 h-full">
                  <Wallet size={18} className="text-emerald-800 mb-2" />
                  <p className="font-semibold">Finance overview</p>
                  <p className="text-xs text-stone-600">P&amp;L &amp; treasury for this GST only</p>
                </MfgCard>
              </button>
            ) : null}
            <button type="button" className="text-left" onClick={() => openFinance('/manufacturing/accounts/bank-accounts')}>
              <MfgCard padding="sm" className="hover:border-emerald-300 h-full">
                <Landmark size={18} className="text-emerald-800 mb-2" />
                <p className="font-semibold">Bank accounts</p>
                <p className="text-xs text-stone-600">Opens with this company pre-selected</p>
              </MfgCard>
            </button>
            <button type="button" className="text-left" onClick={() => openFinance('/manufacturing/accounts/company-cash')}>
              <MfgCard padding="sm" className="hover:border-emerald-300 h-full">
                <Building2 size={18} className="text-emerald-800 mb-2" />
                <p className="font-semibold">Company cash &amp; bank</p>
                <p className="text-xs text-stone-600">HQ ledger for this GST</p>
              </MfgCard>
            </button>
            {active.isPrimary ? (
              <Link href="/manufacturing/sales/internal/new" className="block">
                <MfgCard padding="sm" className="hover:border-emerald-300 h-full">
                  <ArrowRight size={18} className="text-emerald-800 mb-2" />
                  <p className="font-semibold">Internal sale to child</p>
                  <p className="text-xs text-stone-600">Factory invoice + credit</p>
                </MfgCard>
              </Link>
            ) : null}
          </div>

          <MfgCard className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-stone-900">Brands (required for outlets)</h3>
                <p className="text-sm text-stone-600">SKUs on branch stock requests filter by these brands.</p>
              </div>
              <MfgBtn size="sm" onClick={() => onAddBrand(active.id)}>
                <Tag size={14} className="mr-1" /> Add brand
              </MfgBtn>
            </div>
            {!entityBrands.length ? (
              <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                <p>
                  No brand / depot yet for this child GST. If Save showed a database migration error, the
                  company may exist already — use <strong>Complete setup</strong> (do not re-enter the same
                  GSTIN).
                </p>
                {!active.isPrimary && onCompleteChildSetup ? (
                  <MfgBtn
                    size="sm"
                    variant="secondary"
                    disabled={completingChildSetup}
                    onClick={() => onCompleteChildSetup(active.id)}
                  >
                    {completingChildSetup ? 'Finishing setup…' : 'Complete setup'}
                  </MfgBtn>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {entityBrands.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center rounded-full border border-stone-200 text-sm hover:border-emerald-600 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onEditBrand(b)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 hover:bg-stone-50"
                    >
                      <Tag size={14} className="text-emerald-700" />
                      {b.name}
                      <span className="text-xs font-mono text-stone-500">{b.code}</span>
                    </button>
                    {onDeleteBrand ? (
                      <button
                        type="button"
                        title="Remove brand"
                        aria-label={`Remove brand ${b.name}`}
                        className="border-l border-stone-200 px-2 py-1.5 text-stone-500 hover:bg-red-50 hover:text-red-700"
                        onClick={() => onDeleteBrand(b)}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
              </div>
            )}
          </MfgCard>

          <MfgCard className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-stone-900">Retail outlets</h3>
                <p className="text-sm text-stone-600">Counter sales &amp; branch stock — tied to this GST via brand.</p>
              </div>
              <Link href={`/manufacturing/branches/new${!active.isPrimary ? `?legalEntityId=${active.id}` : ''}`}>
                <MfgBtn size="sm">
                  <Plus size={14} className="mr-1" /> New outlet
                </MfgBtn>
              </Link>
            </div>
            {!outlets.length ? (
              <p className="text-sm text-stone-500">No outlets mapped to this company yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {outlets.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-medium">{o.name} <span className="text-stone-400 font-mono text-xs">{o.code}</span></span>
                    <Link href={`/manufacturing/branches/${o.id}/settings`} className="text-emerald-800 font-semibold text-xs">
                      Settings
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </MfgCard>

          {!active.isPrimary ? (
            <MfgCard className="p-4 space-y-3">
              <h3 className="font-bold text-stone-900">Company depot &amp; identity branches</h3>
              <p className="text-sm text-stone-600">
                Depot godown and state offices for stock — provisioned when child company was created.
              </p>
              {depots.length ? (
                <ul className="text-sm space-y-1">
                  {depots.map((w) => (
                    <li key={w.id} className="font-mono text-stone-700">
                      {w.code} — {w.name}
                    </li>
                  ))}
                </ul>
              ) : null}
              {entityDepotBranches.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-stone-500 border-b">
                        <th className="py-2 pr-3">Branch</th>
                        <th className="py-2">Business unit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entityDepotBranches.map((b) => (
                        <tr key={b.id} className="border-b border-stone-50">
                          <td className="py-2 pr-3">
                            {b.name}
                            <span className="text-xs text-stone-400 ml-1">{b.code}</span>
                          </td>
                          <td className="py-2">{b.businessUnit?.name ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-stone-500">No identity branches linked — check child provision in advanced setup.</p>
              )}
            </MfgCard>
          ) : null}
        </section>
      ) : null}

      {children.length > 0 ? (
        <p className="text-xs text-stone-500">
          {children.length} child trading {children.length === 1 ? 'company' : 'companies'} in group · Plant:{' '}
          {primary?.legalName ?? 'not set'}
        </p>
      ) : null}
    </div>
  );
}

/** Collapsed plant mapping table for advanced section */
export function OrgPlantBranchMappingTable({
  entities,
  branches,
  onMapBranch,
  mappingBranch,
}: {
  entities: LegalEntityRow[];
  branches: OrgBranchRow[];
  onMapBranch: (branchId: string, legalEntityId: string | null) => void;
  mappingBranch: boolean;
}) {
  return (
    <MfgCard className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-stone-500">
            <th className="px-4 py-3">Identity branch</th>
            <th className="px-4 py-3">Business unit</th>
            <th className="px-4 py-3">GST company</th>
          </tr>
        </thead>
        <tbody>
          {branches.map((b) => (
            <tr key={b.id} className="border-b border-stone-100 last:border-0">
              <td className="px-4 py-3">
                <p className="font-medium">{b.name}</p>
                <p className="text-xs font-mono text-stone-500">{b.code}</p>
              </td>
              <td className="px-4 py-3">{b.businessUnit?.name ?? '—'}</td>
              <td className="px-4 py-3">
                <select
                  className="w-full max-w-md rounded-lg border border-stone-200 px-3 py-2 text-sm"
                  value={b.legalEntityId ?? ''}
                  disabled={mappingBranch}
                  onChange={(e) => onMapBranch(b.id, e.target.value || null)}
                >
                  <option value="">Not mapped</option>
                  {entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.legalName}
                      {ent.gstin ? ` · ${ent.gstin}` : ''}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </MfgCard>
  );
}
