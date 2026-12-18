'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, FileText, Printer, Save, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getApiUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';
import { pdfBranchAuditReport, printBranchAuditReport } from '@/features/manufacturing/branches/branch-print.util';
import { formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type LineRow = {
  id: string;
  productName: string;
  systemQty: number;
  physicalQty: number;
  varianceQty: number;
  varianceType: string;
  unitCost: number;
  varianceValue: number;
  deductionTarget: string;
  deductionEmployeeId: string;
  deductionAmount: number;
  notes: string;
  photoUrl: string;
};

export default function BranchAuditDetailPage() {
  const { id, auditId } = useParams<{ id: string; auditId: string }>();
  const qc = useQueryClient();
  const [lines, setLines] = useState<LineRow[]>([]);

  const q = useQuery({
    queryKey: ['mfg-branch-audit', auditId],
    queryFn: () => manufacturingApi.getBranchStockAudit(auditId),
  });

  const audit = q.data?.audit as Record<string, unknown> | undefined;
  const status = String(audit?.status ?? 'DRAFT');
  const editable = status === 'DRAFT';

  useEffect(() => {
    const raw = (audit?.lines ?? []) as Array<Record<string, unknown>>;
    setLines(
      raw.map((l) => ({
        id: String(l.id),
        productName: String(l.productName),
        systemQty: Number(l.systemQty),
        physicalQty: Number(l.physicalQty),
        varianceQty: Number(l.varianceQty),
        varianceType: String(l.varianceType ?? ''),
        unitCost: Number(l.unitCost ?? 0),
        varianceValue: Number(l.varianceValue ?? 0),
        deductionTarget: String(l.deductionTarget ?? 'BRANCH_POOL'),
        deductionEmployeeId: String(l.deductionEmployeeId ?? ''),
        deductionAmount: Number(l.deductionAmount ?? 0),
        notes: String(l.notes ?? ''),
        photoUrl: String(l.photoUrl ?? ''),
      })),
    );
  }, [audit]);

  const branch = audit?.branch as { name?: string } | undefined;
  const staffQ = useQuery({
    queryKey: ['mfg-audit-branch-staff', id],
    queryFn: () => manufacturingApi.branchAuditorBranchStaff(id),
    enabled: Boolean(id),
  });
  const branchStaff = useMemo(
    () => staffQ.data?.employees ?? [],
    [staffQ.data],
  );
  const perms = getMfgPermissions();
  const canAcct = mfgCan('manufacture.branch.audit.approve.accounts', perms) || mfgCan('manufacture.manage', perms);
  const canOwner = mfgCan('manufacture.branch.audit.approve.owner', perms) || mfgCan('manufacture.manage', perms);

  const saveM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchStockAuditLines(
        auditId,
        lines.map((l) => ({
          id: l.id,
          physicalQty: l.physicalQty,
          varianceType: l.varianceType || undefined,
          unitCost: l.unitCost,
          deductionTarget: l.deductionTarget,
          deductionEmployeeId: l.deductionEmployeeId || null,
          deductionAmount: l.deductionAmount,
          notes: l.notes || undefined,
        })),
      ),
    onSuccess: () => {
      toast.success('Audit saved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const submitM = useMutation({
    mutationFn: () => manufacturingApi.submitBranchStockAudit(auditId),
    onSuccess: () => {
      toast.success('Submitted for approval');
      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Submit failed'),
  });

  const approveAcctM = useMutation({
    mutationFn: () => manufacturingApi.approveBranchStockAuditAccounts(auditId, {}),
    onSuccess: () => {
      toast.success('Accounts approved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const approveOwnerM = useMutation({
    mutationFn: () => manufacturingApi.approveBranchStockAuditOwner(auditId),
    onSuccess: () => {
      toast.success('Owner approved — stock adjusted & deductions recorded');
      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const updateLine = (lineId: string, patch: Partial<LineRow>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId) return l;
        const next = { ...l, ...patch };
        const varianceQty = next.physicalQty - next.systemQty;
        next.varianceQty = varianceQty;
        next.varianceValue = Math.round(Math.abs(varianceQty) * next.unitCost * 100) / 100;
        if (varianceQty < 0 && !next.varianceType) next.varianceType = 'SHORTAGE';
        if (varianceQty > 0) next.varianceType = 'OVERAGE';
        if (varianceQty === 0) next.varianceType = '';
        if (varianceQty < 0 && next.deductionAmount === 0) {
          next.deductionAmount = next.varianceValue;
        }
        return next;
      }),
    );
  };

  if (q.isLoading) return <MfgLoadingPanel label="Loading audit…" />;
  if (!audit) return <p className="p-6 text-stone-500">Audit not found</p>;

  const auditor = audit.auditor as { fullName?: string } | undefined;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href={`/manufacturing/branches/${id}/audits`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
            <ArrowLeft size={18} />
          </Link>
          <MfgPageHeader title="Stock audit" subtitle={`${String(audit.auditDate)} · ${auditor?.fullName ?? ''}`} />
        </div>
        <div className="flex gap-2 items-center">
          <MfgBtn
            size="sm"
            variant="secondary"
            onClick={() => {
              const ok = printBranchAuditReport({
                branchName: String(branch?.name ?? 'Branch'),
                auditDate: String(audit?.auditDate ?? ''),
                auditor: auditor?.fullName,
                status,
                lines,
                totalVariance: Number(audit?.totalVarianceValue ?? 0),
                totalDeduction: Number(audit?.totalDeduction ?? 0),
              });
              if (!ok) toast.error('Allow popups to print');
            }}
          >
            <Printer size={14} className="mr-1" /> Print
          </MfgBtn>
          <MfgBtn
            size="sm"
            variant="secondary"
            onClick={() => {
              const ok = pdfBranchAuditReport({
                branchName: String(branch?.name ?? 'Branch'),
                auditDate: String(audit?.auditDate ?? ''),
                auditor: auditor?.fullName,
                status,
                lines,
                totalVariance: Number(audit?.totalVarianceValue ?? 0),
                totalDeduction: Number(audit?.totalDeduction ?? 0),
              });
              if (!ok) toast.error('Allow popups to save PDF');
            }}
          >
            <FileText size={14} className="mr-1" /> PDF
          </MfgBtn>
          <MfgStatusChip status={status} />
        </div>
      </div>

      <MfgCard className="p-4 text-sm text-stone-600 space-y-1">
        <p>Variance value: <strong>{formatInr(Number(audit.totalVarianceValue ?? 0))}</strong></p>
        <p>Incentive deductions: <strong>{formatInr(Number(audit.totalDeduction ?? 0))}</strong></p>
      </MfgCard>

      <div className="space-y-3">
        {lines.map((l) => (
          <MfgCard key={l.id} className="p-4 space-y-3 text-sm">
            <p className="font-medium">{l.productName}</p>
            <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-6">
              <MfgField label="System qty">
                <MfgInput value={l.systemQty} readOnly />
              </MfgField>
              <MfgField label="Physical qty">
                <MfgInput
                  type="number"
                  value={l.physicalQty}
                  disabled={!editable}
                  onChange={(e) => updateLine(l.id, { physicalQty: Number(e.target.value) })}
                />
              </MfgField>
              <MfgField label="Variance">
                <MfgInput value={l.varianceQty} readOnly />
              </MfgField>
              <MfgField label="Type">
                <MfgSelect
                  value={l.varianceType}
                  disabled={!editable}
                  onChange={(e) => updateLine(l.id, { varianceType: e.target.value })}
                >
                  <option value="">—</option>
                  <option value="SHORTAGE">Shortage</option>
                  <option value="DAMAGE">Damage</option>
                  <option value="EXPIRY">Expiry</option>
                  <option value="OVERAGE">Overage</option>
                </MfgSelect>
              </MfgField>
              <MfgField label="Unit cost">
                <MfgInput
                  type="number"
                  value={l.unitCost}
                  disabled={!editable}
                  onChange={(e) => updateLine(l.id, { unitCost: Number(e.target.value) })}
                />
              </MfgField>
              <MfgField label="Deduction ₹">
                <MfgInput
                  type="number"
                  value={l.deductionAmount}
                  disabled={!editable}
                  onChange={(e) => updateLine(l.id, { deductionAmount: Number(e.target.value) })}
                />
              </MfgField>
            </div>
            {l.varianceQty < 0 ? (
              <div className="grid gap-3 sm:grid-cols-3 border-t border-stone-100 pt-2">
                <MfgField label="Deduct from">
                  <MfgSelect
                    value={l.deductionTarget}
                    disabled={!editable}
                    onChange={(e) =>
                      updateLine(l.id, {
                        deductionTarget: e.target.value,
                        deductionEmployeeId: e.target.value === 'EMPLOYEE' ? l.deductionEmployeeId : '',
                      })
                    }
                  >
                    <option value="BRANCH_POOL">Whole branch (incentive pool)</option>
                    <option value="ROLE_POOL">Role pool (via staff link)</option>
                    <option value="EMPLOYEE">One employee (salary fine)</option>
                  </MfgSelect>
                </MfgField>
                {l.deductionTarget === 'EMPLOYEE' || l.deductionTarget === 'ROLE_POOL' ? (
                  <MfgField label="Branch staff / manager">
                    <MfgSelect
                      value={l.deductionEmployeeId}
                      disabled={!editable}
                      onChange={(e) => updateLine(l.id, { deductionEmployeeId: e.target.value })}
                    >
                      <option value="">Select employee</option>
                      {branchStaff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.employeeCode}) · {s.staffRole}
                        </option>
                      ))}
                    </MfgSelect>
                  </MfgField>
                ) : null}
                <MfgField label="Missing / damage note">
                  <MfgInput
                    value={l.notes}
                    disabled={!editable}
                    onChange={(e) => updateLine(l.id, { notes: e.target.value })}
                    placeholder="Reason, batch, etc."
                  />
                </MfgField>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-2">
              {l.photoUrl ? (
                <a
                  href={`${getApiUrl()}${l.photoUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-800 underline"
                >
                  View damage photo
                </a>
              ) : null}
              {editable && (l.varianceType === 'DAMAGE' || l.varianceType === 'SHORTAGE') ? (
                <label className="flex items-center gap-1 text-xs text-stone-600 cursor-pointer">
                  <Camera size={14} />
                  {l.photoUrl ? 'Replace photo' : 'Attach photo'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        await manufacturingApi.uploadBranchAuditLinePhoto(auditId, l.id, file);
                        toast.success('Photo uploaded');
                        qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
                      } catch (err) {
                        toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                      } finally {
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
              ) : null}
            </div>
          </MfgCard>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {editable ? (
          <>
            <MfgBtn disabled={saveM.isPending} onClick={() => saveM.mutate()}>
              <Save size={16} className="mr-1" /> Save draft
            </MfgBtn>
            <MfgBtn variant="secondary" disabled={submitM.isPending} onClick={() => submitM.mutate()}>
              <Send size={16} className="mr-1" /> Submit
            </MfgBtn>
          </>
        ) : null}
        {status === 'SUBMITTED' && canAcct ? (
          <MfgBtn disabled={approveAcctM.isPending} onClick={() => approveAcctM.mutate()}>
            Accounts approve
          </MfgBtn>
        ) : null}
        {status === 'ACCOUNTANT_APPROVED' && canOwner ? (
          <MfgBtn disabled={approveOwnerM.isPending} onClick={() => approveOwnerM.mutate()}>
            Owner approve & post
          </MfgBtn>
        ) : null}
      </div>
    </div>
  );
}
