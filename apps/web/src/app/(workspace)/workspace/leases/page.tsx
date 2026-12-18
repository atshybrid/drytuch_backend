'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { WorkspaceSetupStepper } from '@/components/workspace/workspace-setup-stepper';
import { WorkspaceFlowGuide } from '@/components/workspace/workspace-flow-guide';
import { WorkspacePageHeader, WorkspaceBtn } from '@/components/workspace/workspace-ui';

type Lease = {
  id: string;
  leaseNo: string;
  status: string;
  startDate: string;
  endDate?: string | null;
  lessee?: { name: string; companyName?: string; lesseeType: string };
  unit?: { unitNo: string; building?: { name: string } };
  _count?: { documents: number };
};

const STATUS_STYLE: Record<string, string> = {
  DRAFT: 'bg-amber-100 text-amber-800',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  SUSPENDED: 'bg-amber-100 text-amber-900',
  EXPIRED: 'bg-slate-100 text-slate-600',
  TERMINATED: 'bg-red-100 text-red-800',
};

export default function WorkspaceLeasesPage() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const prefillLessee = searchParams.get('lessee') ?? '';
  const [filter, setFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(Boolean(prefillLessee));
  const [form, setForm] = useState({
    lesseeId: prefillLessee,
    unitId: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    securityDeposit: '',
    escalationPct: '5',
    activateImmediately: false,
  });
  const [termsPreview, setTermsPreview] = useState('');

  const leasesQ = useQuery({
    queryKey: ['workspace-leases', filter, showArchived],
    queryFn: () => workspaceApi.leases(filter || undefined, showArchived),
  });

  const lesseesQ = useQuery({
    queryKey: ['workspace-lessees'],
    queryFn: () => workspaceApi.lessees(),
  });

  const unitsQ = useQuery({
    queryKey: ['workspace-units'],
    queryFn: () => workspaceApi.units(),
  });

  const availableUnits = useMemo(
    () =>
      ((unitsQ.data?.units ?? []) as Array<{ id: string; unitNo: string; status: string; building?: { name: string } }>).filter(
        (u) => u.status === 'VACANT' || u.status === 'RESERVED',
      ),
    [unitsQ.data],
  );

  const preview = useMutation({
    mutationFn: () =>
      workspaceApi.previewLeaseTerms(form.lesseeId, form.unitId, form.startDate),
    onSuccess: (res) => setTermsPreview(res.termsHtml),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Preview failed'),
  });

  const create = useMutation({
    mutationFn: () =>
      workspaceApi.createLease({
        lesseeId: form.lesseeId,
        unitId: form.unitId,
        startDate: form.startDate,
        endDate: form.endDate || undefined,
        securityDeposit: form.securityDeposit ? Number(form.securityDeposit) : 0,
        escalationPct: form.escalationPct ? Number(form.escalationPct) : undefined,
        activateImmediately: form.activateImmediately,
      }),
    onSuccess: () => {
      toast.success('Lease created');
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ['workspace-leases'] });
      qc.invalidateQueries({ queryKey: ['workspace-units'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const leases = (leasesQ.data?.leases ?? []) as Lease[];

  useEffect(() => {
    if (prefillLessee) setForm((f) => ({ ...f, lesseeId: prefillLessee }));
  }, [prefillLessee]);

  return (
    <div className="space-y-6">
      <WorkspaceSetupStepper />
      <WorkspaceFlowGuide compact />

      <WorkspacePageHeader
        eyebrow="Step 3 · Lease"
        title="Leases & agreements"
        subtitle="Link tenant + vacant unit → draft → activate → ready for billing"
        action={
          <WorkspaceBtn onClick={() => setShowForm(true)}>
            <Plus size={16} /> New lease
          </WorkspaceBtn>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {['', 'DRAFT', 'ACTIVE', 'SUSPENDED', 'TERMINATED'].map((s) => (
          <button
            key={s || 'ALL'}
            type="button"
            onClick={() => setFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-sm ${filter === s ? 'bg-blue-900 text-white' : 'bg-white ring-1 ring-slate-200'}`}
          >
            {s || 'All'}
          </button>
        ))}
        <label className="ml-2 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived
        </label>
      </div>

      {showForm && (
        <form
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block text-slate-500">Lessee</span>
              <select required className="w-full rounded-lg border px-3 py-2" value={form.lesseeId}
                onChange={(e) => setForm({ ...form, lesseeId: e.target.value })}>
                <option value="">Select</option>
                {((lesseesQ.data?.lessees ?? []) as Array<{ id: string; name: string; companyName?: string }>).map((l) => (
                  <option key={l.id} value={l.id}>{l.companyName || l.name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-slate-500">Unit (vacant/reserved)</span>
              <select required className="w-full rounded-lg border px-3 py-2" value={form.unitId}
                onChange={(e) => setForm({ ...form, unitId: e.target.value })}>
                <option value="">Select</option>
                {availableUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitNo} — {u.building?.name} ({u.status})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-slate-500">Start date</span>
              <input type="date" required className="w-full rounded-lg border px-3 py-2"
                value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-slate-500">End date</span>
              <input type="date" className="w-full rounded-lg border px-3 py-2"
                value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-slate-500">Security deposit (₹)</span>
              <input type="number" min={0} className="w-full rounded-lg border px-3 py-2"
                value={form.securityDeposit} onChange={(e) => setForm({ ...form, securityDeposit: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-slate-500">Yearly escalation %</span>
              <input type="number" min={0} className="w-full rounded-lg border px-3 py-2"
                value={form.escalationPct} onChange={(e) => setForm({ ...form, escalationPct: e.target.value })} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.activateImmediately}
              onChange={(e) => setForm({ ...form, activateImmediately: e.target.checked })} />
            Activate immediately (skip draft)
          </label>
          <button
            type="button"
            disabled={!form.lesseeId || !form.unitId || preview.isPending}
            onClick={() => preview.mutate()}
            className="rounded-lg border px-3 py-2 text-sm font-medium"
          >
            Preview T&amp;C
          </button>
          {termsPreview && (
            <div
              className="prose prose-sm max-h-64 overflow-y-auto rounded-xl border bg-slate-50 p-4"
              dangerouslySetInnerHTML={{ __html: termsPreview }}
            />
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={create.isPending}
              className="rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white">
              Create lease
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border px-4 py-2 text-sm">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">Lease #</th>
              <th className="px-4 py-3">Lessee</th>
              <th className="px-4 py-3">Unit</th>
              <th className="px-4 py-3">Term</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Docs</th>
            </tr>
          </thead>
          <tbody>
            {leases.map((l) => (
              <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link href={`/workspace/leases/${l.id}`} className="font-medium text-blue-900 hover:underline">
                    {l.leaseNo}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {l.lessee?.companyName || l.lessee?.name}
                  <span className="ml-1 text-xs text-slate-400">{l.lessee?.lesseeType}</span>
                </td>
                <td className="px-4 py-3">
                  {l.unit?.unitNo} · {l.unit?.building?.name}
                </td>
                <td className="px-4 py-3 text-xs">
                  {String(l.startDate).slice(0, 10)}
                  {l.endDate ? ` → ${String(l.endDate).slice(0, 10)}` : ''}
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[l.status] ?? ''}`}>
                    {l.status}
                  </span>
                </td>
                <td className="px-4 py-3">{l._count?.documents ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
