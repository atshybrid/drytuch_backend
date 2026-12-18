'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, ClipboardCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';

export default function MobileBranchAuditsPage() {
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
      toast.success('Audit started');
      const audit = data.audit as { id?: string } | undefined;
      qc.invalidateQueries({ queryKey: ['mfg-branch-audits', id] });
      if (audit?.id) window.location.href = `/m/manufacturing/branches/${id}/audits/${audit.id}`;
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
  const audits = (auditsQ.data?.audits ?? []) as Array<Record<string, unknown>>;
  const employees = (empQ.data?.employees ?? []) as Array<{ id: string; fullName: string }>;

  return (
    <MobileShell
      title="Stock audits"
      subtitle={String(branch?.name ?? 'Branch')}
      backHref={`/m/manufacturing/branches/${id}/sale`}
    >
      <div className="p-4 space-y-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
          <p className="font-semibold text-sm flex items-center gap-2">
            <Plus size={16} /> New audit
          </p>
          <select
            className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
            value={auditorId}
            onChange={(e) => setAuditorId(e.target.value)}
          >
            <option value="">Select auditor…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!auditorId || createM.isPending}
            onClick={() => createM.mutate()}
            className="w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            Start physical count
          </button>
        </div>

        <div className="space-y-2">
          {audits.map((a) => (
            <Link
              key={String(a.id)}
              href={`/m/manufacturing/branches/${id}/audits/${String(a.id)}`}
              className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <ClipboardCheck size={18} className="text-emerald-700" />
                <div>
                  <p className="font-medium text-sm">{String(a.auditDate)}</p>
                  <p className="text-xs text-stone-500">{String(a.status)} · {formatInr(Number(a.totalDeduction ?? 0))} deductions</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-stone-400" />
            </Link>
          ))}
          {!audits.length && !auditsQ.isLoading && (
            <p className="text-sm text-stone-500 text-center py-6">No audits yet</p>
          )}
        </div>
      </div>
    </MobileShell>
  );
}
