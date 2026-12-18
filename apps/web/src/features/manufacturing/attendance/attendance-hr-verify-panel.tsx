'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';

function toastApiError(e: unknown) {
  const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Request failed';
  toast.error(msg);
}

type HrFlag = {
  id: string;
  flagType: string;
  message: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
  employee?: { fullName?: string; employeeCode?: string };
};

export function AttendanceHrVerifyPanel() {
  const qc = useQueryClient();
  const flagsQ = useQuery({
    queryKey: ['mfg-hrm-flags', 'hr-verify'],
    queryFn: () => manufacturingApi.hrmAttendanceFlags(false),
  });

  const flags = ((flagsQ.data as { flags?: HrFlag[] })?.flags ?? []).filter(
    (f) => f.flagType === 'PUNCH_HR_VERIFY_PENDING',
  );

  const review = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      manufacturingApi.hrmReviewHrVerifyAttendanceFlag(id, { decision }),
    onSuccess: (_, v) => {
      toast.success(v.decision === 'APPROVED' ? 'Attendance approved' : 'Request rejected');
      void qc.invalidateQueries({ queryKey: ['mfg-hrm-flags'] });
      void qc.invalidateQueries({ queryKey: ['mfg-attendance-records'] });
      void qc.invalidateQueries({ queryKey: ['mfg-hrm-face-log'] });
    },
    onError: (e) => toastApiError(e),
  });

  if (!flags.length && !flagsQ.isLoading) return null;

  return (
    <MfgCard>
      <h3 className="font-semibold text-stone-900 mb-1">Mobile attendance — HR verify queue</h3>
      <p className="text-sm text-stone-600 mb-3">
        Staff sent a selfie when face match or network failed. Approve to record check-in/out on the
        attendance table.
      </p>
      {flagsQ.isLoading ? (
        <p className="text-sm text-stone-500">Loading…</p>
      ) : (
        <ul className="space-y-3 text-sm">
          {flags.map((f) => {
            const photo =
              typeof f.metadata?.photoUrl === 'string' ? resolveUploadMediaUrl(f.metadata.photoUrl) : null;
            const punchType = String(f.metadata?.punchType ?? 'CHECK_IN');
            return (
              <li
                key={f.id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 border border-amber-200 bg-amber-50/50 rounded-lg p-3"
              >
                {photo ? (
                  <a href={photo} target="_blank" rel="noreferrer" className="shrink-0">
                    <img src={photo} alt="" className="h-16 w-16 rounded-lg object-cover border" />
                  </a>
                ) : null}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-stone-900">
                    {f.employee?.fullName ?? 'Employee'}{' '}
                    <span className="text-stone-500 font-normal">({f.employee?.employeeCode ?? '—'})</span>
                  </p>
                  <p className="text-stone-600">{punchType.replace('_', ' ')} · {f.message}</p>
                  <p className="text-2xs text-stone-500">
                    {new Date(f.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <MfgBtn
                    size="sm"
                    onClick={() => review.mutate({ id: f.id, decision: 'APPROVED' })}
                    disabled={review.isPending}
                  >
                    Approve
                  </MfgBtn>
                  <MfgBtn
                    size="sm"
                    variant="ghost"
                    onClick={() => review.mutate({ id: f.id, decision: 'REJECTED' })}
                    disabled={review.isPending}
                  >
                    Reject
                  </MfgBtn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </MfgCard>
  );
}
