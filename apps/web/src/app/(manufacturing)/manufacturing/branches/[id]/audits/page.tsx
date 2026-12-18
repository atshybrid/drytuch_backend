'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

export default function BranchAuditsPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [auditorId, setAuditorId] = useState('');

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const auditsQ = useQuery({
    queryKey: ['mfg-branch-audits', id],
    queryFn: () => manufacturingApi.branchStockAudits(id),
  });

  const empQ = useQuery({
    queryKey: ['mfg-employees'],
    queryFn: () => manufacturingApi.employees(true),
  });

  const createM = useMutation({
    mutationFn: () => manufacturingApi.createBranchStockAudit(id, { auditorEmployeeId: auditorId }),
    onSuccess: (data) => {
      toast.success('Stock audit started');
      const audit = data.audit as { id?: string } | undefined;
      qc.invalidateQueries({ queryKey: ['mfg-branch-audits', id] });
      if (audit?.id) window.location.href = `/manufacturing/branches/${id}/audits/${audit.id}`;
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed to create audit'),
  });

  const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
  const audits = (auditsQ.data?.audits ?? []) as Array<Record<string, unknown>>;
  const employees = (empQ.data?.employees ?? []) as Array<{
    id: string;
    fullName: string;
    employeeCode: string;
    roleCode?: string | null;
  }>;
  const auditors = employees.filter((e) => e.roleCode === 'MFG_BRANCH_AUDITOR');
  const auditorOptions = auditors.length ? auditors : employees;

  if (branchQ.isLoading || auditsQ.isLoading) return <MfgLoadingPanel label="Loading audits…" />;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href={`/manufacturing/branches/${id}`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader title="Stock audits" subtitle={String(branch?.name ?? 'Branch')} />
      </div>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold flex items-center gap-2"><Plus size={16} /> New physical audit</p>
        <p className="text-sm text-stone-500">
          Allocated auditor visits branch, counts physical stock vs system. Shortage/damage can deduct from incentive pool on approval.
        </p>
        {!auditors.length ? (
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            No <strong>Branch stock auditor</strong> employees yet.{' '}
            <Link href="/manufacturing/hrm/employees/new" className="font-semibold underline">
              Add auditor in HR
            </Link>{' '}
            (Field → Stock auditor) and optionally link a home outlet.
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 items-end">
          <MfgField label="Auditor employee">
            <MfgSelect value={auditorId} onChange={(e) => setAuditorId(e.target.value)}>
              <option value="">Select auditor…</option>
              {auditorOptions.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgBtn disabled={!auditorId || createM.isPending} onClick={() => createM.mutate()}>
            Start audit
          </MfgBtn>
        </div>
      </MfgCard>

      <MfgCard className="p-4 space-y-3">
        <p className="font-semibold flex items-center gap-2"><ClipboardCheck size={16} /> Audit history</p>
        {!audits.length ? (
          <p className="text-sm text-stone-500">No audits yet.</p>
        ) : (
          audits.map((a) => {
            const auditor = a.auditor as { fullName?: string } | undefined;
            return (
              <Link
                key={String(a.id)}
                href={`/manufacturing/branches/${id}/audits/${String(a.id)}`}
                className="block rounded-lg border border-stone-200 p-3 text-sm hover:border-emerald-300"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{String(a.auditDate)} · {auditor?.fullName}</span>
                  <MfgStatusChip status={String(a.status)} />
                </div>
                <p className="text-stone-500 mt-1">
                  Variance {formatInr(Number(a.totalVarianceValue ?? 0))} · Deductions {formatInr(Number(a.totalDeduction ?? 0))}
                </p>
              </Link>
            );
          })
        )}
      </MfgCard>
    </div>
  );
}
