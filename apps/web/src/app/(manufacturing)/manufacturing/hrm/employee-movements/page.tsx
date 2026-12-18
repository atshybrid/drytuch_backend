'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type Movement = {
  id: string;
  movementType: string;
  status: string;
  staffRole: string;
  startDate: string;
  endDate?: string | null;
  employee?: { fullName?: string; employeeCode?: string };
  fromRetailBranch?: { name?: string; code?: string } | null;
  toRetailBranch?: { name?: string; code?: string };
  notes?: string | null;
};

export default function EmployeeMovementsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const [form, setForm] = useState({
    movementType: 'TRANSFER',
    employeeId: '',
    fromRetailBranchId: '',
    toRetailBranchId: '',
    staffRole: 'SALES',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    notes: '',
  });

  const q = useQuery({
    queryKey: ['mfg-employee-movements', status],
    queryFn: () => manufacturingApi.listEmployeeBranchMovements({ status }),
  });

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-list'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });

  const employeesQ = useQuery({
    queryKey: ['mfg-hrm-employees-short'],
    queryFn: () => manufacturingApi.employees(true, { workPlacement: 'TRADE_BRANCH' }),
  });

  const movements = (q.data?.movements ?? []) as Movement[];
  const branches = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;
  const employees = (employeesQ.data?.employees ?? []) as Array<{
    id: string;
    fullName: string;
    employeeCode: string;
  }>;

  const createM = useMutation({
    mutationFn: () =>
      manufacturingApi.createEmployeeBranchMovement({
        movementType: form.movementType,
        employeeId: form.employeeId,
        ...(form.fromRetailBranchId ? { fromRetailBranchId: form.fromRetailBranchId } : {}),
        toRetailBranchId: form.toRetailBranchId,
        staffRole: form.staffRole,
        startDate: form.startDate,
        ...(form.movementType === 'DEPUTATION' && form.endDate ? { endDate: form.endDate } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      }),
    onSuccess: () => {
      toast.success('Request created — approve to apply');
      qc.invalidateQueries({ queryKey: ['mfg-employee-movements'] });
      setStatus('PENDING');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Create failed'),
  });

  const approveM = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveEmployeeBranchMovement(id),
    onSuccess: () => {
      toast.success('Approved');
      qc.invalidateQueries({ queryKey: ['mfg-employee-movements'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const rejectM = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      manufacturingApi.rejectEmployeeBranchMovement(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-employee-movements'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading movements…" />;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/hrm/employees" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Transfer & deputation"
          subtitle="Transfer = permanent branch move · Deputation = temporary work at another branch"
        />
      </div>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold">New request</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <MfgField label="Type">
            <MfgSelect
              value={form.movementType}
              onChange={(e) => setForm((f) => ({ ...f, movementType: e.target.value }))}
            >
              <option value="TRANSFER">Transfer (permanent)</option>
              <option value="DEPUTATION">Deputation (date range)</option>
            </MfgSelect>
          </MfgField>
          <MfgField label="Employee">
            <MfgSelect
              value={form.employeeId}
              onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
            >
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.employeeCode})
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="From branch (optional)">
            <MfgSelect
              value={form.fromRetailBranchId}
              onChange={(e) => setForm((f) => ({ ...f, fromRetailBranchId: e.target.value }))}
            >
              <option value="">Auto from assignment</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="To branch">
            <MfgSelect
              value={form.toRetailBranchId}
              onChange={(e) => setForm((f) => ({ ...f, toRetailBranchId: e.target.value }))}
            >
              <option value="">Select…</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Role at destination">
            <MfgSelect
              value={form.staffRole}
              onChange={(e) => setForm((f) => ({ ...f, staffRole: e.target.value }))}
            >
              <option value="MANAGER">Manager</option>
              <option value="SALES">Biller / sales</option>
              <option value="ASSISTANT">Assistant</option>
            </MfgSelect>
          </MfgField>
          <MfgField label="Start date">
            <MfgInput
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            />
          </MfgField>
          {form.movementType === 'DEPUTATION' ? (
            <MfgField label="End date">
              <MfgInput
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
              />
            </MfgField>
          ) : null}
        </div>
        <MfgField label="Notes">
          <MfgInput value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </MfgField>
        <MfgBtn
          disabled={
            !form.employeeId ||
            !form.toRetailBranchId ||
            !form.startDate ||
            (form.movementType === 'DEPUTATION' && !form.endDate) ||
            createM.isPending
          }
          onClick={() => createM.mutate()}
        >
          Submit for approval
        </MfgBtn>
      </MfgCard>

      <div className="flex flex-wrap gap-2">
        {['PENDING', 'APPROVED', 'REJECTED'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              status === s ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {!movements.length ? (
          <MfgCard className="p-6 text-sm text-stone-500">No {status.toLowerCase()} records.</MfgCard>
        ) : (
          movements.map((m) => (
            <MfgCard key={m.id} className="p-4 space-y-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-semibold">
                  {m.movementType} · {m.employee?.fullName ?? 'Employee'}
                </p>
                <span className="uppercase text-xs text-stone-500">{m.status}</span>
              </div>
              <p>
                {m.fromRetailBranch?.name ?? '—'} → {m.toRetailBranch?.name} · {m.staffRole}
              </p>
              <p className="text-stone-600">
                {m.startDate}
                {m.endDate ? ` → ${m.endDate}` : ' (permanent)'}
              </p>
              {m.notes ? <p className="text-stone-500 italic">{m.notes}</p> : null}
              {status === 'PENDING' ? (
                <div className="flex gap-2 pt-1">
                  <MfgBtn size="sm" onClick={() => approveM.mutate(m.id)} disabled={approveM.isPending}>
                    <Check size={14} /> Approve
                  </MfgBtn>
                  <MfgBtn
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const reason = window.prompt('Rejection reason?');
                      if (reason?.trim()) rejectM.mutate({ id: m.id, reason: reason.trim() });
                    }}
                  >
                    <X size={14} /> Reject
                  </MfgBtn>
                </div>
              ) : null}
            </MfgCard>
          ))
        )}
      </div>
    </div>
  );
}
