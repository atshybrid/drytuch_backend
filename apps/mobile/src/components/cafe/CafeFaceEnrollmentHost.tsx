import React from 'react';
import { useCafeFaceEnrollmentAlerts } from '../../hooks/use-cafe-face-enrollment-alerts';
import { CafeFaceEnrollmentApprovalSheet } from './CafeFaceEnrollmentApprovalSheet';

/** Mount inside cafe shell — admin face queue push + blocking sheet. */
export function CafeFaceEnrollmentHost({ enabled = true }: { enabled?: boolean }) {
  const { pending, canReview, sheetOpen, setSheetOpen, refresh } = useCafeFaceEnrollmentAlerts(enabled);

  if (!canReview) return null;

  return (
    <CafeFaceEnrollmentApprovalSheet
      visible={sheetOpen && pending.length > 0}
      enrollments={pending}
      onClose={() => setSheetOpen(false)}
      onReviewed={() => void refresh()}
    />
  );
}
