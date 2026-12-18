'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MfgBtn, MfgCard, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';

export default function BranchAuditHubPage() {
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canAccounts = mfgCan('manufacture.branch.audit.approve.accounts', perms) || mfgCan('manufacture.manage', perms);
  const canOwner = mfgCan('manufacture.branch.audit.approve.owner', perms) || mfgCan('manufacture.manage', perms);
  const canTravelApprove =
    canAccounts || mfgCan('manufacture.expense.approve', perms);

  const travelQ = useQuery({
    queryKey: ['mfg-audit-travel-pending'],
    queryFn: () => manufacturingApi.branchAuditorPendingTravel(),
    enabled: canTravelApprove,
  });
  const travelClaims = (travelQ.data as { claims?: Array<Record<string, unknown>> })?.claims ?? [];

  const accountsQ = useQuery({
    queryKey: ['mfg-audit-approvals', 'accounts'],
    queryFn: () => manufacturingApi.branchAuditorApprovals('accounts'),
    enabled: canAccounts,
  });
  const ownerQ = useQuery({
    queryKey: ['mfg-audit-approvals', 'owner'],
    queryFn: () => manufacturingApi.branchAuditorApprovals('owner'),
    enabled: canOwner,
  });

  const accounts =
    (accountsQ.data as { audits?: Array<Record<string, unknown>> })?.audits ?? [];
  const ownerPending =
    (ownerQ.data as { audits?: Array<Record<string, unknown>> })?.audits ?? [];

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const retailBranches =
    ((branchesQ.data as { branches?: Array<{ id: string; name: string; code?: string }> })?.branches ??
      []) as Array<{ id: string; name: string; code?: string }>;

  const approveAcctM = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveBranchStockAuditAccounts(id, {}),
    onSuccess: () => {
      toast.success('Accounts approved');
      qc.invalidateQueries({ queryKey: ['mfg-audit-approvals'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const approveTravelM = useMutation({
    mutationFn: (id: string) => manufacturingApi.branchAuditorApproveTravel(id),
    onSuccess: () => {
      toast.success('TA/DA approved');
      qc.invalidateQueries({ queryKey: ['mfg-audit-travel-pending'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rejectTravelM = useMutation({
    mutationFn: (id: string) => manufacturingApi.branchAuditorRejectTravel(id, 'Rejected from web'),
    onSuccess: () => {
      toast.success('Claim rejected');
      qc.invalidateQueries({ queryKey: ['mfg-audit-travel-pending'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const approveOwnerM = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveBranchStockAuditOwner(id),
    onSuccess: () => {
      toast.success('Owner approved — stock & deductions posted');
      qc.invalidateQueries({ queryKey: ['mfg-audit-approvals'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-8 pb-16">
      <MfgPageHeader
        title="Branch stock audit"
        subtitle="Physical count vs system · accounts → owner when deductions apply"
      />
      <p className="text-sm text-stone-600">
        Assign role <strong>Branch stock auditor</strong> in HR. Auditors use the mobile auditor desk or branch audit
        screens. Deductions on <strong>employee</strong> lines post as payroll fines after owner approval; branch pool
        lines flow into monthly incentive runs.
      </p>

      <MfgCard className="p-4 space-y-3">
        <h2 className="text-lg font-semibold text-stone-900">Start or review audits</h2>
        <p className="text-sm text-stone-500">
          Pending queues below appear only after an auditor <strong>submits</strong> a count. To begin: open an outlet →
          Stock audit → Start audit, or use the Gumasta mobile app (auditor desk).
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/manufacturing/hrm/employees/new"
            className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            Add stock auditor (HR)
          </Link>
          <Link
            href="/manufacturing/branches"
            className="inline-flex items-center rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            All retail outlets
          </Link>
        </div>
        {retailBranches.length ? (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            {retailBranches.slice(0, 12).map((b) => (
              <li key={b.id}>
                <Link
                  href={`/manufacturing/branches/${b.id}/audits`}
                  className="block rounded-lg border border-stone-200 px-3 py-2 hover:border-emerald-300 hover:bg-emerald-50/50"
                >
                  <span className="font-medium text-stone-900">{b.name}</span>
                  {b.code ? <span className="text-stone-500"> · {b.code}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No active retail outlets.</p>
        )}
      </MfgCard>

      {canAccounts ? (
        <MfgCard>
          <h2 className="text-lg font-semibold text-stone-900">Pending — accounts</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {accounts.length === 0 ? (
              <li className="text-stone-500">None waiting.</li>
            ) : (
              accounts.map((a) => {
                const branch = a.branch as { name?: string; id?: string } | undefined;
                const bid = String(branch?.id ?? a.retailBranchId);
                return (
                  <li key={String(a.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{branch?.name ?? 'Branch'} · {String(a.auditDate)}</p>
                      <p className="text-stone-500">
                        Variance {formatInr(Number(a.totalVarianceValue))} · Deduction {formatInr(Number(a.totalDeduction))}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Link href={`/manufacturing/branches/${bid}/audits/${a.id}`} className="text-emerald-800 underline text-sm">
                        Review
                      </Link>
                      <MfgBtn size="sm" onClick={() => approveAcctM.mutate(String(a.id))} disabled={approveAcctM.isPending}>
                        Approve
                      </MfgBtn>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </MfgCard>
      ) : null}

      {canOwner ? (
        <MfgCard>
          <h2 className="text-lg font-semibold text-stone-900">Pending — owner (deductions)</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {ownerPending.length === 0 ? (
              <li className="text-stone-500">None waiting.</li>
            ) : (
              ownerPending.map((a) => {
                const branch = a.branch as { name?: string; id?: string } | undefined;
                const bid = String(branch?.id ?? a.retailBranchId);
                return (
                  <li key={String(a.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{branch?.name ?? 'Branch'}</p>
                      <p className="text-stone-500">Deduction {formatInr(Number(a.totalDeduction))}</p>
                    </div>
                    <div className="flex gap-2">
                      <Link href={`/manufacturing/branches/${bid}/audits/${a.id}`} className="text-emerald-800 underline text-sm">
                        Review
                      </Link>
                      <MfgBtn size="sm" onClick={() => approveOwnerM.mutate(String(a.id))} disabled={approveOwnerM.isPending}>
                        Owner sign-off
                      </MfgBtn>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </MfgCard>
      ) : null}

      {canTravelApprove ? (
        <MfgCard>
          <h2 className="text-lg font-semibold text-stone-900">TA / DA travel claims</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {travelClaims.length === 0 ? (
              <li className="text-stone-500">None pending.</li>
            ) : (
              travelClaims.map((c) => (
                <li key={String(c.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div>
                    <p className="font-medium">
                      {(c.employee as { fullName?: string })?.fullName ?? 'Auditor'} · {String(c.claimDate)}
                    </p>
                    <p className="text-stone-500">
                      TA {formatInr(Number(c.taAmount))} + DA {formatInr(Number(c.daAmount))}
                      {(c.branch as { name?: string })?.name ? ` · ${(c.branch as { name?: string }).name}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <MfgBtn size="sm" onClick={() => approveTravelM.mutate(String(c.id))} disabled={approveTravelM.isPending}>
                      Approve
                    </MfgBtn>
                    <MfgBtn
                      size="sm"
                      variant="secondary"
                      onClick={() => rejectTravelM.mutate(String(c.id))}
                      disabled={rejectTravelM.isPending}
                    >
                      Reject
                    </MfgBtn>
                  </div>
                </li>
              ))
            )}
          </ul>
        </MfgCard>
      ) : null}
    </div>
  );
}
