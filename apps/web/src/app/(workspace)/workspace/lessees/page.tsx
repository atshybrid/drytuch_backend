'use client';

import Link from 'next/link';
import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { WorkspaceSetupStepper } from '@/components/workspace/workspace-setup-stepper';
import { WorkspaceFlowGuide } from '@/components/workspace/workspace-flow-guide';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceInput,
  WorkspacePageHeader,
  WorkspaceTabs,
  WorkspaceTextarea,
} from '@/components/workspace/workspace-ui';

type Lessee = {
  id: string;
  lesseeType: string;
  name: string;
  companyName?: string;
  contactPerson?: string;
  mobile: string;
  email?: string;
  gstin?: string;
  pan?: string;
  billingAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
  _count?: { leases: number };
};

type DirectoryRow = {
  leaseId: string;
  leaseNo: string;
  lesseeId: string;
  lesseeType: string;
  displayName: string;
  name: string;
  companyName?: string;
  mobile: string;
  email?: string;
  gstin?: string;
  unitNo: string;
  floor: number;
  buildingName: string;
  buildingId: string;
  areaSft: number;
};

const EMPTY = {
  lesseeType: 'B2B',
  name: '',
  companyName: '',
  contactPerson: '',
  mobile: '',
  email: '',
  gstin: '',
  pan: '',
  billingAddress: '',
  city: '',
  state: '',
  pincode: '',
};

const SELECT_CLASS =
  'block w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm';

export default function WorkspaceLesseesPage() {
  const qc = useQueryClient();
  const [view, setView] = useState<'all' | 'floor'>('floor');
  const [q, setQ] = useState('');
  const [floorFilter, setFloorFilter] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);

  const buildingsQ = useQuery({
    queryKey: ['workspace-buildings'],
    queryFn: workspaceApi.buildings,
  });

  const lesseesQ = useQuery({
    queryKey: ['workspace-lessees', q],
    queryFn: () => workspaceApi.lessees(q || undefined),
    enabled: view === 'all',
  });

  const directoryQ = useQuery({
    queryKey: ['workspace-tenant-directory', q, floorFilter, buildingFilter],
    queryFn: () =>
      workspaceApi.tenantDirectory({
        q: q || undefined,
        floor: floorFilter ? Number(floorFilter) : undefined,
        buildingId: buildingFilter || undefined,
      }),
    enabled: view === 'floor',
  });

  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...form,
        companyName: form.companyName || undefined,
        contactPerson: form.contactPerson || undefined,
        email: form.email || undefined,
        gstin: form.gstin || undefined,
        pan: form.pan || undefined,
        billingAddress: form.billingAddress || undefined,
        city: form.city || undefined,
        state: form.state || undefined,
        pincode: form.pincode || undefined,
      };
      return editId
        ? workspaceApi.updateLessee(editId, body)
        : workspaceApi.createLessee(body);
    },
    onSuccess: () => {
      toast.success(editId ? 'Tenant updated' : 'Tenant added');
      setShowForm(false);
      setEditId(null);
      setForm(EMPTY);
      qc.invalidateQueries({ queryKey: ['workspace-lessees'] });
      qc.invalidateQueries({ queryKey: ['workspace-tenant-directory'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => workspaceApi.deleteLessee(id),
    onSuccess: () => {
      toast.success('Tenant removed');
      qc.invalidateQueries({ queryKey: ['workspace-lessees'] });
      qc.invalidateQueries({ queryKey: ['workspace-tenant-directory'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const loadLesseeForEdit = useMutation({
    mutationFn: (id: string) => workspaceApi.lessee(id),
    onSuccess: (res) => {
      const l = (res as { lessee: Lessee }).lessee;
      openEdit(l);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not load tenant'),
  });

  const lessees = (lesseesQ.data?.lessees ?? []) as Lessee[];
  const directoryRows = (directoryQ.data?.rows ?? []) as DirectoryRow[];
  const buildings = (buildingsQ.data?.buildings ?? []) as Array<{
    id: string;
    name: string;
    floors?: number;
  }>;

  const floorsInDirectory = (directoryQ.data?.floors ?? []) as number[];

  const groupedByFloor = useMemo(() => {
    const map = new Map<number, DirectoryRow[]>();
    for (const row of directoryRows) {
      const list = map.get(row.floor) ?? [];
      list.push(row);
      map.set(row.floor, list);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [directoryRows]);

  function openEdit(l: Lessee) {
    setEditId(l.id);
    setForm({
      lesseeType: l.lesseeType,
      name: l.name,
      companyName: l.companyName ?? '',
      contactPerson: l.contactPerson ?? '',
      mobile: l.mobile,
      email: l.email ?? '',
      gstin: l.gstin ?? '',
      pan: l.pan ?? '',
      billingAddress: l.billingAddress ?? '',
      city: l.city ?? '',
      state: l.state ?? '',
      pincode: l.pincode ?? '',
    });
    setShowForm(true);
  }

  return (
    <div className="space-y-6">
      <WorkspaceSetupStepper />
      <WorkspaceFlowGuide compact />

      <WorkspacePageHeader
        eyebrow="Step 2 · Tenants"
        title="Tenants"
        subtitle="Floor-wise occupant report · GSTIN · invoices"
        action={
          <WorkspaceBtn
            onClick={() => {
              setEditId(null);
              setForm(EMPTY);
              setShowForm(true);
            }}
          >
            <Plus size={16} /> Add tenant
          </WorkspaceBtn>
        }
      />

      <div className="flex flex-wrap gap-2">
        <WorkspaceTabs
          tabs={[
            { id: 'floor', label: 'Floor report' },
            { id: 'all', label: 'All tenants' },
          ]}
          active={view}
          onChange={(id) => setView(id as 'floor' | 'all')}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <WorkspaceInput
          placeholder="Search name, mobile, GSTIN, company…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        {view === 'floor' && (
          <>
            <select
              className={SELECT_CLASS + ' max-w-[180px]'}
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
            >
              <option value="">All buildings</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              className={SELECT_CLASS + ' max-w-[140px]'}
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
            >
              <option value="">All floors</option>
              {floorsInDirectory.map((f) => (
                <option key={f} value={String(f)}>Floor {f}</option>
              ))}
            </select>
          </>
        )}
      </div>

      {showForm && (
        <form
          className="space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <WorkspaceCard>
            <h2 className="text-lg font-bold">{editId ? 'Edit tenant' : 'New tenant'}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <WorkspaceField label="Tenant type">
                <select
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  value={form.lesseeType}
                  onChange={(e) => setForm({ ...form, lesseeType: e.target.value })}
                >
                  <option value="B2B">B2B — Company (GST invoice)</option>
                  <option value="B2C">B2C — Individual (no GSTIN = cash bill)</option>
                </select>
              </WorkspaceField>
              <WorkspaceField label="Display name" hint="Person or primary contact">
                <WorkspaceInput
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </WorkspaceField>
              {form.lesseeType === 'B2B' && (
                <>
                  <WorkspaceField label="Company / firm name">
                    <WorkspaceInput
                      value={form.companyName}
                      onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="GSTIN">
                    <WorkspaceInput
                      required
                      value={form.gstin}
                      onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    />
                  </WorkspaceField>
                </>
              )}
              <WorkspaceField label="Mobile">
                <WorkspaceInput
                  required
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Email">
                <WorkspaceInput
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Contact person">
                <WorkspaceInput
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="PAN">
                <WorkspaceInput
                  value={form.pan}
                  onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                />
              </WorkspaceField>
              <WorkspaceField label="Billing address" className="sm:col-span-2">
                <WorkspaceTextarea
                  rows={2}
                  value={form.billingAddress}
                  onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="City">
                <WorkspaceInput
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="State">
                <WorkspaceInput
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Pincode">
                <WorkspaceInput
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                />
              </WorkspaceField>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <WorkspaceBtn type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving…' : editId ? 'Update tenant' : 'Save tenant'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </WorkspaceCard>
        </form>
      )}

      {view === 'floor' ? (
        directoryQ.isLoading ? (
          <p className="text-sm text-slate-500">Loading floor report…</p>
        ) : directoryRows.length === 0 ? (
          <WorkspaceCard>
            <p className="text-sm text-slate-600">No active tenants match filters.</p>
          </WorkspaceCard>
        ) : (
          <div className="space-y-6">
            <p className="text-sm text-slate-600">
              <strong>{directoryRows.length}</strong> active occupant(s)
            </p>
            {groupedByFloor.map(([floor, rows]) => (
              <WorkspaceCard key={floor} padding="none" className="overflow-x-auto">
                <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="font-bold text-blue-950">Floor {floor}</p>
                  <p className="text-xs text-slate-500">{rows.length} office(s)</p>
                </div>
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Unit</th>
                      <th className="px-4 py-2">Tenant</th>
                      <th className="px-4 py-2">Type</th>
                      <th className="px-4 py-2">Contact</th>
                      <th className="px-4 py-2">GSTIN</th>
                      <th className="px-4 py-2">SFT</th>
                      <th className="px-4 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.leaseId} className="border-t border-slate-100 hover:bg-slate-50/50">
                        <td className="px-4 py-2 font-medium">{r.unitNo}</td>
                        <td className="px-4 py-2">
                          <p className="font-semibold">{r.displayName}</p>
                          <p className="text-xs text-slate-500">{r.buildingName}</p>
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              r.lesseeType === 'B2B'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100'
                            }`}
                          >
                            {r.lesseeType}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-xs">{r.mobile}</td>
                        <td className="px-4 py-2 text-xs">{r.gstin || '—'}</td>
                        <td className="px-4 py-2">{r.areaSft}</td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                              disabled={loadLesseeForEdit.isPending}
                              onClick={() => loadLesseeForEdit.mutate(r.lesseeId)}
                            >
                              <Pencil size={12} /> Edit
                            </button>
                            <Link
                              href="/workspace/billing"
                              className="text-xs font-medium text-slate-600 hover:underline"
                            >
                              Bills
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </WorkspaceCard>
            ))}
          </div>
        )
      ) : (
        <WorkspaceCard padding="none" className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">Tenant</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">GSTIN</th>
                <th className="px-4 py-3">Leases</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {lessees.map((l) => (
                <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{l.companyName || l.name}</p>
                    {l.companyName && l.name !== l.companyName ? (
                      <p className="text-xs text-slate-500">{l.name}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        l.lesseeType === 'B2B' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100'
                      }`}
                    >
                      {l.lesseeType}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">{l.mobile}</td>
                  <td className="px-4 py-3 text-xs">{l.gstin || '—'}</td>
                  <td className="px-4 py-3">{l._count?.leases ?? 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        title="Edit tenant"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                        onClick={() => openEdit(l)}
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                        onClick={() => {
                          if (confirm('Delete this tenant?')) remove.mutate(l.id);
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </WorkspaceCard>
      )}
    </div>
  );
}
