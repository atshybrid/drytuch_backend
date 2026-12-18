'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceFormGrid,
  WorkspaceInput,
  WorkspacePageHeader,
  WorkspaceTextarea,
} from '@/components/workspace/workspace-ui';

const EMPTY = {
  companyName: '',
  gstin: '',
  contactName: '',
  mobile: '',
  email: '',
  monthlyRent: '',
  gstPercent: '18',
  issuesGstInvoice: true,
  notes: '',
  buildingIds: [] as string[],
};

export default function WorkspaceLandlordsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);

  const dataQ = useQuery({
    queryKey: ['workspace-landlords'],
    queryFn: workspaceApi.landlords,
  });
  const buildingsQ = useQuery({
    queryKey: ['workspace-buildings'],
    queryFn: workspaceApi.buildings,
  });

  const save = useMutation({
    mutationFn: () =>
      editId
        ? workspaceApi.updateLandlord(editId, {
            companyName: form.companyName.trim(),
            gstin: form.gstin || undefined,
            contactName: form.contactName || undefined,
            mobile: form.mobile || undefined,
            email: form.email || undefined,
            monthlyRent: Number(form.monthlyRent) || 0,
            gstPercent: Number(form.gstPercent) || 18,
            issuesGstInvoice: form.issuesGstInvoice,
            notes: form.notes || undefined,
            buildingIds: form.buildingIds,
          })
        : workspaceApi.createLandlord({
            companyName: form.companyName.trim(),
            gstin: form.gstin || undefined,
            contactName: form.contactName || undefined,
            mobile: form.mobile || undefined,
            email: form.email || undefined,
            monthlyRent: Number(form.monthlyRent) || 0,
            gstPercent: Number(form.gstPercent) || 18,
            issuesGstInvoice: form.issuesGstInvoice,
            notes: form.notes || undefined,
            buildingIds: form.buildingIds,
          }),
    onSuccess: () => {
      toast.success(editId ? 'Landlord updated' : 'Landlord added');
      setShowForm(false);
      setEditId(null);
      setForm(EMPTY);
      qc.invalidateQueries({ queryKey: ['workspace-landlords'] });
      qc.invalidateQueries({ queryKey: ['workspace-buildings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => workspaceApi.deleteLandlord(id),
    onSuccess: () => {
      toast.success('Landlord removed');
      qc.invalidateQueries({ queryKey: ['workspace-landlords'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const landlords = (dataQ.data?.landlords ?? []) as Array<Record<string, unknown>>;
  const payments = (dataQ.data?.recentPayments ?? []) as Array<Record<string, unknown>>;
  const buildings = (buildingsQ.data?.buildings ?? []) as Array<{ id: string; name: string }>;

  function openEdit(l: Record<string, unknown>) {
    setEditId(String(l.id));
    setForm({
      companyName: String(l.companyName ?? ''),
      gstin: String(l.gstin ?? ''),
      contactName: String(l.contactName ?? ''),
      mobile: String(l.mobile ?? ''),
      email: String(l.email ?? ''),
      monthlyRent: String(l.monthlyRent ?? ''),
      gstPercent: String(l.gstPercent ?? 18),
      issuesGstInvoice: Boolean(l.issuesGstInvoice),
      notes: String(l.notes ?? ''),
      buildingIds: ((l.buildings as Array<{ id: string }>) ?? []).map((b) => b.id),
    });
    setShowForm(true);
  }

  return (
    <div className="space-y-6">
      <WorkspacePageHeader
        eyebrow="Upstream rent"
        title="Landlord companies"
        subtitle="One landlord · multiple buildings · rent paid &amp; GST ITC"
        action={
          <WorkspaceBtn
            onClick={() => {
              setEditId(null);
              setForm(EMPTY);
              setShowForm(true);
            }}
          >
            <Plus size={16} /> Add landlord
          </WorkspaceBtn>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {landlords.map((l) => (
          <WorkspaceCard key={String(l.id)}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-slate-900">{String(l.companyName)}</p>
                <p className="text-xs text-slate-500">
                  GSTIN {String(l.gstin ?? '—')} · {formatInr(Number(l.monthlyRent ?? 0))}/mo
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {l.issuesGstInvoice ? 'Bills with GST (ITC)' : 'Landlord pays GST'}
                </p>
              </div>
              <div className="flex gap-1">
                <button type="button" className="rounded p-2 hover:bg-slate-100" onClick={() => openEdit(l)}>
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  className="rounded p-2 text-red-500 hover:bg-red-50"
                  onClick={() => {
                    if (confirm('Remove landlord?')) remove.mutate(String(l.id));
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <ul className="mt-3 text-xs text-slate-600">
              {((l.buildings as Array<{ name: string }>) ?? []).map((b) => (
                <li key={b.name}>· {b.name}</li>
              ))}
            </ul>
          </WorkspaceCard>
        ))}
      </div>

      <WorkspaceCard padding="none" className="overflow-x-auto">
        <div className="border-b px-4 py-3 font-semibold">Recent landlord payments</div>
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">Date</th>
              <th className="px-4 py-2">Description</th>
              <th className="px-4 py-2">Building</th>
              <th className="px-4 py-2">Amount</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={String(p.id)} className="border-t border-slate-100">
                <td className="px-4 py-2 text-xs">{String(p.expenseDate).slice(0, 10)}</td>
                <td className="px-4 py-2">{String(p.description)}</td>
                <td className="px-4 py-2 text-xs">{String(p.buildingName ?? '—')}</td>
                <td className="px-4 py-2 font-medium">{formatInr(Number(p.total ?? 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {payments.length === 0 && (
          <p className="px-4 py-6 text-sm text-slate-500">
            Record payments in <a href="/workspace/expenses" className="underline">Expenses</a> → Landlord rent
          </p>
        )}
      </WorkspaceCard>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <form
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <h2 className="font-bold">{editId ? 'Edit landlord' : 'New landlord company'}</h2>
            <WorkspaceField label="Company name">
              <WorkspaceInput
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              />
            </WorkspaceField>
            <WorkspaceFormGrid>
              <WorkspaceField label="GSTIN">
                <WorkspaceInput
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                />
              </WorkspaceField>
              <WorkspaceField label="Monthly rent (base)">
                <WorkspaceInput
                  type="number"
                  value={form.monthlyRent}
                  onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                />
              </WorkspaceField>
            </WorkspaceFormGrid>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.issuesGstInvoice}
                onChange={(e) => setForm({ ...form, issuesGstInvoice: e.target.checked })}
              />
              Landlord issues GST invoice (we claim ITC)
            </label>
            <WorkspaceField label="Link buildings (leased)">
              <div className="space-y-1 rounded-xl border p-2 text-sm">
                {buildings.map((b) => (
                  <label key={b.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.buildingIds.includes(b.id)}
                      onChange={(e) => {
                        setForm((f) => ({
                          ...f,
                          buildingIds: e.target.checked
                            ? [...f.buildingIds, b.id]
                            : f.buildingIds.filter((x) => x !== b.id),
                        }));
                      }}
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            </WorkspaceField>
            <div className="flex gap-2 pt-2">
              <WorkspaceBtn type="submit" className="flex-1" disabled={save.isPending}>Save</WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
