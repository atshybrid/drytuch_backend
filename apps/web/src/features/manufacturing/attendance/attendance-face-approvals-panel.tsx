'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { FaceEnrollmentReviewActions } from './face-enrollment-review-actions';

export function AttendanceFaceApprovalsPanel() {
  const q = useQuery({
    queryKey: ['mfg-face-pending'],
    queryFn: () => manufacturingApi.hrmPendingFaceEnrollments(),
  });

  const rows =
    (q.data as { enrollments?: Array<Record<string, unknown>> })?.enrollments ?? [];

  if (q.isLoading) {
    return (
      <WebFormSection
        title="Face enrollments awaiting approval"
        description="Staff self-uploaded a photo from the mobile app — approve here before check-in works."
      >
        <p className="col-span-full text-sm text-stone-500">Loading pending faces…</p>
      </WebFormSection>
    );
  }

  if (!rows.length) {
    return null;
  }

  return (
    <WebFormSection
      title="Face enrollments awaiting approval"
      description="Staff self-uploaded a photo from the mobile app — approve here before check-in works."
    >
      <ul className="col-span-full divide-y divide-stone-200 rounded-xl border border-amber-200 bg-amber-50/50">
        {rows.map((row) => {
            const emp = row.employee as { fullName?: string; employeeCode?: string; mobile?: string } | undefined;
            const id = String(row.id);
            const rawPhoto = row.photoUrl != null ? String(row.photoUrl) : '';
            const photoUrl = rawPhoto ? resolveUploadMediaUrl(rawPhoto) : null;
            return (
              <li key={id} className="flex flex-wrap items-center gap-4 px-4 py-3 text-sm">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt=""
                    className="h-16 w-16 shrink-0 rounded-full border border-stone-200 object-cover"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-stone-900">{emp?.fullName ?? 'Employee'}</p>
                  <p className="text-xs text-stone-500">
                    {[emp?.employeeCode, emp?.mobile].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <FaceEnrollmentReviewActions enrollmentId={id} />
              </li>
            );
          })}
        </ul>
    </WebFormSection>
  );
}
