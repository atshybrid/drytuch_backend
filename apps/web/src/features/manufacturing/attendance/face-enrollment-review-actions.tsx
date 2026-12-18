'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';

type Props = {
  enrollmentId: string;
  compact?: boolean;
  className?: string;
  onDone?: () => void;
};

export function FaceEnrollmentReviewActions({ enrollmentId, compact, className, onDone }: Props) {
  const qc = useQueryClient();
  const review = useMutation({
    mutationFn: (decision: 'APPROVED' | 'REJECTED') =>
      manufacturingApi.hrmReviewFaceEnrollment(enrollmentId, decision),
    onSuccess: (_, decision) => {
      toast.success(decision === 'APPROVED' ? 'Face approved' : 'Face rejected');
      qc.invalidateQueries({ queryKey: ['mfg-face-pending'] });
      qc.invalidateQueries({ queryKey: ['mfg-face-enroll'] });
      qc.invalidateQueries({ queryKey: ['mfg-employees'] });
      qc.invalidateQueries({ queryKey: ['mfg-employees-all-stats'] });
      onDone?.();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Review failed'),
  });

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      <MfgBtn
        size={compact ? 'sm' : 'md'}
        variant="secondary"
        disabled={review.isPending}
        onClick={() => review.mutate('REJECTED')}
      >
        Reject
      </MfgBtn>
      <MfgBtn
        size={compact ? 'sm' : 'md'}
        disabled={review.isPending}
        onClick={() => review.mutate('APPROVED')}
      >
        Approve
      </MfgBtn>
    </div>
  );
}
