'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type ScopeMode = 'ALL' | 'COMPANY' | 'BRANCHES';

type CatalogRow = {
  id: string;
  kind: 'MAINTENANCE' | 'HYGIENE';
  name: string;
  description?: string | null;
  intervalDays?: number | null;
  requiresAmount: boolean;
  requiresPhoto: boolean;
  sortOrder: number;
  active: boolean;
  allBranches: boolean;
  legalEntityId?: string | null;
  retailBranchIds: string[];
  scope?: ScopeMode;
};

const emptyForm = {
  kind: 'MAINTENANCE' as 'MAINTENANCE' | 'HYGIENE',
  name: '',
  description: '',
  intervalDays: '',
  requiresAmount: true,
  requiresPhoto: true,
  sortOrder: '0',
  scopeMode: 'ALL' as ScopeMode,
  legalEntityId: '',
  retailBranchIds: [] as string[],
};

function scopeLabel(
  row: CatalogRow,
  branches: Array<{ id: string; name: string; code: string }>,
  entities: Array<{ id: string; legalName: string }>,
) {
  if (row.legalEntityId) {
    const ent = entities.find((e) => e.id === row.legalEntityId);
    return ent ? `Company: ${ent.legalName}` : 'One GST company (all outlets)';
  }
  if (row.retailBranchIds.length) {
    const names = row.retailBranchIds
      .map((id) => branches.find((b) => b.id === id)?.code ?? id.slice(0, 6))
      .join(', ');
    return `${row.retailBranchIds.length} outlet(s): ${names}`;
  }
  return 'All branches';
}

export default function BranchOperationsSettingsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const catalogQ = useQuery({
    queryKey: ['branch-ops-catalog'],
    queryFn: async () => {
      const res = await manufacturingApi.branchOpsCatalogAdmin();
      return (res.items ?? []) as CatalogRow[];
    },
  });

  const branchesQ = useQuery({
    queryKey: ['retail-branches-list'],
    queryFn: async () => {
      const res = await manufacturingApi.retailBranches();
      return (res.branches ?? []) as Array<{ id: string; name: string; code: string }>;
    },
  });

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: async () => {
      const res = await manufacturingApi.orgLegalEntities();
      return (res.legalEntities ?? []) as Array<{ id: string; legalName: string; isPrimary?: boolean }>;
    },
  });

  const branches = branchesQ.data ?? [];
  const entities = entitiesQ.data ?? [];

  const scopePayload = useMemo(() => {
    if (form.scopeMode === 'COMPANY' && form.legalEntityId) {
      return { legalEntityId: form.legalEntityId, retailBranchIds: [] as string[] };
    }
    if (form.scopeMode === 'BRANCHES') {
      return { legalEntityId: null as string | null, retailBranchIds: form.retailBranchIds };
    }
    return { legalEntityId: null as string | null, retailBranchIds: [] as string[] };
  }, [form.scopeMode, form.legalEntityId, form.retailBranchIds]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const interval =
        form.intervalDays.trim() === '' ? undefined : Number(form.intervalDays);
      const body = {
        kind: form.kind,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        intervalDays: interval,
        requiresAmount: form.requiresAmount,
        requiresPhoto: form.requiresPhoto,
        sortOrder: Number(form.sortOrder) || 0,
        ...scopePayload,
      };
      if (editId) {
        return manufacturingApi.branchOpsUpdateCatalogItem(editId, {
          ...body,
          intervalDays: form.kind === 'HYGIENE' ? interval : interval ?? null,
        });
      }
      return manufacturingApi.branchOpsCreateCatalogItem(body);
    },
    onSuccess: async () => {
      toast.success(editId ? 'Updated' : 'Added');
      setOpen(false);
      setEditId(null);
      setForm(emptyForm);
      await qc.invalidateQueries({ queryKey: ['branch-ops-catalog'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save'),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      manufacturingApi.branchOpsUpdateCatalogItem(id, { active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['branch-ops-catalog'] }),
  });

  const rows = catalogQ.data ?? [];

  const openEdit = (r: CatalogRow) => {
    let scopeMode: ScopeMode = 'ALL';
    if (r.legalEntityId) scopeMode = 'COMPANY';
    else if (r.retailBranchIds.length) scopeMode = 'BRANCHES';
    setEditId(r.id);
    setForm({
      kind: r.kind,
      name: r.name,
      description: r.description ?? '',
      intervalDays: r.intervalDays != null ? String(r.intervalDays) : '',
      requiresAmount: r.requiresAmount,
      requiresPhoto: r.requiresPhoto,
      sortOrder: String(r.sortOrder),
      scopeMode,
      legalEntityId: r.legalEntityId ?? '',
      retailBranchIds: r.retailBranchIds,
    });
    setOpen(true);
  };

  const toggleBranch = (branchId: string) => {
    setForm((f) => {
      const set = new Set(f.retailBranchIds);
      if (set.has(branchId)) set.delete(branchId);
      else set.add(branchId);
      return { ...f, retailBranchIds: [...set] };
    });
  };

  const canSave =
    form.name.trim() &&
    (form.scopeMode !== 'COMPANY' || Boolean(form.legalEntityId)) &&
    (form.scopeMode !== 'BRANCHES' || form.retailBranchIds.length > 0);

  return (
    <div className="space-y-6 pb-16">
      <MfgPageHeader
        title="Branch tools & hygiene"
        subtitle="Generators, SIM, cleaning — assign to all branches, one child company, or selected outlets."
        action={
          <MfgBtn
            onClick={() => {
              setEditId(null);
              setForm(emptyForm);
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-1" /> Add item
          </MfgBtn>
        }
      />

      <MfgCard>
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-2xs uppercase text-stone-500">
                <th className="py-2 pr-2">Type</th>
                <th className="py-2 pr-2">Name</th>
                <th className="py-2 pr-2">Interval</th>
                <th className="py-2 pr-2">Scope</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {!rows.length ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-stone-500">
                    No items yet — add tools or hygiene tasks and choose which branches see them.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-b border-stone-100">
                    <td className="py-3 pr-2">
                      <MfgStatusChip status={r.kind} />
                    </td>
                    <td className="py-3 pr-2 font-medium text-stone-900">{r.name}</td>
                    <td className="py-3 pr-2">{r.intervalDays ? `${r.intervalDays} days` : '—'}</td>
                    <td className="py-3 pr-2 text-xs text-stone-600 max-w-[220px]">
                      {scopeLabel(r, branches, entities)}
                    </td>
                    <td className="py-3 pr-2">
                      <MfgStatusChip status={r.active ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="py-3">
                      <div className="flex gap-2 justify-end">
                        <MfgBtn size="sm" variant="ghost" onClick={() => openEdit(r)}>
                          <Pencil className="h-4 w-4" />
                        </MfgBtn>
                        <MfgBtn
                          size="sm"
                          variant="outline"
                          onClick={() => toggleActive.mutate({ id: r.id, active: !r.active })}
                        >
                          {r.active ? 'Disable' : 'Enable'}
                        </MfgBtn>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
          <MfgCard className="w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-stone-900">{editId ? 'Edit item' : 'New item'}</h2>
            <MfgField label="Category">
              <MfgSelect
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as 'MAINTENANCE' | 'HYGIENE' }))}
              >
                <option value="MAINTENANCE">Tools & paid service</option>
                <option value="HYGIENE">Internal hygiene / works</option>
              </MfgSelect>
            </MfgField>
            <MfgField label="Name">
              <MfgInput
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Generator service, Washroom cleaning"
              />
            </MfgField>
            <MfgField label="Description (optional)">
              <MfgInput
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </MfgField>
            <MfgField label={form.kind === 'HYGIENE' ? 'Repeat every (days) *' : 'Repeat every (days, optional)'}>
              <MfgInput
                type="number"
                min={1}
                value={form.intervalDays}
                onChange={(e) => setForm((f) => ({ ...f, intervalDays: e.target.value }))}
                placeholder={form.kind === 'HYGIENE' ? '1 = daily, 7 = weekly' : 'Leave empty if not scheduled'}
              />
            </MfgField>

            <MfgField label="Where this item applies">
              <MfgSelect
                value={form.scopeMode}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    scopeMode: e.target.value as ScopeMode,
                    retailBranchIds: e.target.value === 'BRANCHES' ? f.retailBranchIds : [],
                    legalEntityId: e.target.value === 'COMPANY' ? f.legalEntityId : '',
                  }))
                }
              >
                <option value="ALL">All branches (entire tenant)</option>
                <option value="COMPANY">One child / GST company (all its outlets)</option>
                <option value="BRANCHES">Selected outlets only</option>
              </MfgSelect>
            </MfgField>

            {form.scopeMode === 'COMPANY' ? (
              <MfgField label="GST company">
                <MfgSelect
                  value={form.legalEntityId}
                  onChange={(e) => setForm((f) => ({ ...f, legalEntityId: e.target.value }))}
                >
                  <option value="">Select company</option>
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.legalName}{e.isPrimary ? ' (primary)' : ''}
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
            ) : null}

            {form.scopeMode === 'BRANCHES' ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-700">Outlets</p>
                <div className="max-h-40 overflow-y-auto border border-stone-200 rounded-lg p-2 space-y-1">
                  {branches.map((b) => (
                    <label key={b.id} className="flex items-center gap-2 text-sm py-1">
                      <input
                        type="checkbox"
                        checked={form.retailBranchIds.includes(b.id)}
                        onChange={() => toggleBranch(b.id)}
                      />
                      <span>{b.name} <span className="text-stone-500 font-mono text-xs">({b.code})</span></span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.requiresAmount}
                  onChange={(e) => setForm((f) => ({ ...f, requiresAmount: e.target.checked }))}
                />
                Amount required
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.requiresPhoto}
                  onChange={(e) => setForm((f) => ({ ...f, requiresPhoto: e.target.checked }))}
                />
                Photo required
              </label>
            </div>
            <MfgField label="Sort order">
              <MfgInput
                type="number"
                value={form.sortOrder}
                onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
              />
            </MfgField>
            <div className="flex gap-2 justify-end pt-2">
              <MfgBtn variant="ghost" onClick={() => setOpen(false)}>Cancel</MfgBtn>
              <MfgBtn disabled={!canSave || saveMut.isPending} onClick={() => saveMut.mutate()}>
                Save
              </MfgBtn>
            </div>
          </MfgCard>
        </div>
      ) : null}
    </div>
  );
}
