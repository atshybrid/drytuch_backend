'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { MfgBtn, MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { mfgCanManageHrm, getMfgPermissions } from '@/lib/mfg-permissions';

export default function PendingBranchStaffPage() {
  const qc = useQueryClient();
  const canApprove = mfgCanManageHrm(getMfgPermissions());

  const q = useQuery({
    queryKey: ['mfg-branch-staff-pending'],
    queryFn: () => manufacturingApi.listPendingBranchStaff(),
  });

  const pending = (q.data?.pending ?? []) as Array<Record<string, unknown>>;

  const approveM = useMutation({
    mutationFn: ({ branchId, employeeId }: { branchId: string; employeeId: string }) =>
      manufacturingApi.approveBranchStaff(branchId, employeeId),
    onSuccess: () => {
      toast.success('Staff approved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-staff-pending'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const rejectM = useMutation({
    mutationFn: ({ branchId, employeeId, reason }: { branchId: string; employeeId: string; reason: string }) =>
      manufacturingApi.rejectBranchStaff(branchId, employeeId, reason),
    onSuccess: () => {
      toast.success('Staff rejected');
      qc.invalidateQueries({ queryKey: ['mfg-branch-staff-pending'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading…" />;

  return (
    <div className="space-y-6 pb-8 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Pending branch staff"
          subtitle="Branch manager proposals — HR / owner approval"
        />
      </div>

      <HrmSubNav />

      {!canApprove ? (
        <MfgCard className="p-4 text-sm text-amber-900 bg-amber-50 border-amber-200">
          You can view pending assignments. Approve or reject requires{' '}
          <span className="font-mono text-xs">manufacture.hrm.manage</span> or owner access.
        </MfgCard>
      ) : null}

      {!pending.length ? (
        <MfgCard className="p-6 text-sm text-stone-500">No pending staff assignments.</MfgCard>
      ) : (
        <div className="space-y-3">
          {pending.map((row) => {
            const emp = (row.employee ?? {}) as Record<string, unknown>;
            const branchId = String(row.branchId);
            const employeeId = String(emp.id);
            return (
              <MfgCard key={String(row.id)} className="p-4">
                <p className="font-semibold">{String(emp.fullName)}</p>
                <p className="text-sm text-stone-600">
                  {String(row.branchName)} · {String(row.staffRole)}
                </p>
                <p className="text-xs text-stone-500">
                  {String(emp.employeeCode)} · {String(emp.mobile ?? '')}
                </p>
                {canApprove ? (
                  <div className="flex gap-2 mt-3">
                    <MfgBtn
                      size="sm"
                      onClick={() => approveM.mutate({ branchId, employeeId })}
                      disabled={approveM.isPending}
                    >
                      <Check size={14} /> Approve
                    </MfgBtn>
                    <MfgBtn
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const reason = window.prompt('Rejection reason?');
                        if (reason?.trim()) rejectM.mutate({ branchId, employeeId, reason: reason.trim() });
                      }}
                      disabled={rejectM.isPending}
                    >
                      <X size={14} /> Reject
                    </MfgBtn>
                  </div>
                ) : null}
              </MfgCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
