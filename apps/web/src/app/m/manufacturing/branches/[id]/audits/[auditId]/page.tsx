'use client';

import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Check, Save, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getApiUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';
import { mfgCan } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';

type LineRow = {
  id: string;
  productName: string;
  systemQty: number;
  physicalQty: number;
  varianceType: string;
  photoUrl: string;
};

export default function MobileBranchAuditDetailPage() {
  const { id, auditId } = useParams<{ id: string; auditId: string }>();
  const qc = useQueryClient();
  const [lines, setLines] = useState<LineRow[]>([]);
  const canApprove = mfgCan('manufacture.manage');

  const q = useQuery({
    queryKey: ['mfg-branch-audit', auditId],
    queryFn: () => manufacturingApi.getBranchStockAudit(auditId),
  });

  const audit = q.data?.audit as Record<string, unknown> | undefined;
  const status = String(audit?.status ?? 'DRAFT');
  const editable = status === 'DRAFT';
  const awaitingApproval = status === 'SUBMITTED';

  useEffect(() => {
    const raw = (audit?.lines ?? []) as Array<Record<string, unknown>>;
    setLines(
      raw.map((l) => ({
        id: String(l.id),
        productName: String(l.productName),
        systemQty: Number(l.systemQty),
        physicalQty: Number(l.physicalQty),
        varianceType: String(l.varianceType ?? ''),
        photoUrl: String(l.photoUrl ?? ''),
      })),
    );
  }, [audit]);

  const saveM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchStockAuditLines(
        auditId,
        lines.map((l) => ({
          id: l.id,
          physicalQty: l.physicalQty,
          varianceType: l.varianceType || undefined,
        })),
      ),
    onSuccess: () => {
      toast.success('Saved');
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

  const approveM = useMutation({
    mutationFn: () => manufacturingApi.approveBranchStockAudit(auditId),
    onSuccess: () => {
      toast.success('Approved — stock adjusted');
      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-audits', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approve failed'),
  });

  const rejectM = useMutation({
    mutationFn: () => manufacturingApi.rejectBranchStockAudit(auditId, 'Rejected from mobile'),
    onSuccess: () => {
      toast.success('Audit rejected');
      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-audits', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reject failed'),
  });

  const updateLine = (lineId: string, patch: Partial<LineRow>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId) return l;
        const next = { ...l, ...patch };
        const variance = next.physicalQty - next.systemQty;
        if (variance < 0 && !next.varianceType) next.varianceType = 'SHORTAGE';
        if (variance > 0) next.varianceType = 'OVERAGE';
        if (variance === 0) next.varianceType = '';
        return next;
      }),
    );
  };

  const bottomPad = editable || (awaitingApproval && canApprove) ? 'pb-24' : '';

  return (
    <MobileShell
      title="Physical count"
      subtitle={`${String(audit?.auditDate ?? '')} · ${status}`}
      backHref={`/m/manufacturing/branches/${id}/audits`}
    >
      <div className={`p-4 space-y-3 ${bottomPad}`}>
        {awaitingApproval && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Submitted — deductions {formatInr(Number(audit?.totalDeduction ?? 0))}
            {canApprove ? ' · You can approve below' : ' · Waiting for manager approval'}
          </div>
        )}

        {lines.map((l) => (
          <div key={l.id} className="rounded-xl border border-stone-200 bg-white p-3 space-y-2">
            <p className="font-medium text-sm">{l.productName}</p>
            <p className="text-xs text-stone-500">System: {l.systemQty}</p>
            <label className="block text-xs text-stone-600">
              Physical count
              <input
                type="number"
                disabled={!editable}
                value={l.physicalQty}
                onChange={(e) => updateLine(l.id, { physicalQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              />
            </label>
            {editable && l.physicalQty !== l.systemQty && (
              <select
                value={l.varianceType}
                onChange={(e) => updateLine(l.id, { varianceType: e.target.value })}
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">— Type —</option>
                <option value="SHORTAGE">Shortage</option>
                <option value="DAMAGE">Damage</option>
                <option value="EXPIRY">Expiry</option>
                <option value="OVERAGE">Overage</option>
              </select>
            )}
            {!editable && l.varianceType ? (
              <p className="text-xs text-stone-600">Variance: {l.varianceType}</p>
            ) : null}
            {l.photoUrl ? (
              <a href={`${getApiUrl()}${l.photoUrl}`} target="_blank" rel="noreferrer" className="text-xs text-emerald-800 underline">
                View photo
              </a>
            ) : null}
            {editable && (l.varianceType === 'DAMAGE' || l.varianceType === 'SHORTAGE') && (
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-stone-300 px-3 py-2 text-xs text-stone-600">
                <Camera size={14} />
                {l.photoUrl ? 'Replace photo' : 'Add photo evidence'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      await manufacturingApi.uploadBranchAuditLinePhoto(auditId, l.id, file);
                      toast.success('Photo saved');
                      qc.invalidateQueries({ queryKey: ['mfg-branch-audit', auditId] });
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            )}
          </div>
        ))}

        {editable && (
          <div className="fixed bottom-0 left-0 right-0 border-t border-stone-200 bg-white p-4 flex gap-2">
            <button
              type="button"
              onClick={() => saveM.mutate()}
              disabled={saveM.isPending}
              className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-stone-300 py-3 text-sm font-medium"
            >
              <Save size={16} /> Save
            </button>
            <button
              type="button"
              onClick={() => submitM.mutate()}
              disabled={submitM.isPending}
              className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-emerald-700 py-3 text-sm font-medium text-white"
            >
              <Send size={16} /> Submit
            </button>
          </div>
        )}

        {awaitingApproval && canApprove && (
          <div className="fixed bottom-0 left-0 right-0 border-t border-stone-200 bg-white p-4 flex gap-2">
            <button
              type="button"
              onClick={() => rejectM.mutate()}
              disabled={rejectM.isPending}
              className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-rose-300 py-3 text-sm font-medium text-rose-800"
            >
              <X size={16} /> Reject
            </button>
            <button
              type="button"
              onClick={() => approveM.mutate()}
              disabled={approveM.isPending}
              className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-emerald-700 py-3 text-sm font-medium text-white"
            >
              <Check size={16} /> Approve
            </button>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
