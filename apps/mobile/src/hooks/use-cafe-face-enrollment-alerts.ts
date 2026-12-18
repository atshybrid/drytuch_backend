import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { cafeApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { cafeCanReviewFaceEnrollment } from '../lib/cafe-permissions';
import { useAuth } from '../lib/auth-context';
import { ensureCafeNotificationPermission, notifyCafeFaceEnrollment } from '../lib/cafe-notifications';

export type CafePendingFaceEnrollment = {
  staffId: string;
  name: string;
  mobile?: string | null;
  role?: string;
  photoUrl?: string | null;
  submittedAt?: string | null;
};

/**
 * Cafe owner / admin: poll face queue, local push, expose list for forced approval sheet.
 */
export function useCafeFaceEnrollmentAlerts(enabled: boolean) {
  const { user } = useAuth();
  const canReview = cafeCanReviewFaceEnrollment(user);
  const [pending, setPending] = useState<CafePendingFaceEnrollment[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const lastCount = useRef(0);
  const initialized = useRef(false);

  const refresh = useCallback(async () => {
    if (!canReview) {
      setPending([]);
      return;
    }
    try {
      const res = await cafeApi.pendingFaceEnrollments();
      const data = unwrapData<{
        enrollments?: CafePendingFaceEnrollment[];
        count?: number;
      }>(res.data);
      const list = data.enrollments ?? [];
      const count = data.count ?? list.length;
      setPending(list);

      if (!initialized.current) {
        initialized.current = true;
        lastCount.current = count;
        if (count > 0) setSheetOpen(true);
        return;
      }

      if (count > lastCount.current) {
        await ensureCafeNotificationPermission();
        await notifyCafeFaceEnrollment(
          'Face approval needed',
          count === 1
            ? `${list[0]?.name ?? 'Employee'} submitted a face photo — tap to approve.`
            : `${count} employees waiting for face approval — open the sheet.`,
        );
        setSheetOpen(true);
      }
      lastCount.current = count;
      if (count > 0) {
        setSheetOpen(true);
      }
    } catch {
      /* offline */
    }
  }, [canReview]);

  useEffect(() => {
    if (!enabled || !canReview) return;
    let cancelled = false;
    void ensureCafeNotificationPermission();
    void refresh();
    const interval = setInterval(() => {
      if (!cancelled) void refresh();
    }, 25_000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => {
      cancelled = true;
      clearInterval(interval);
      sub.remove();
    };
  }, [enabled, canReview, refresh]);

  return {
    pending,
    canReview,
    sheetOpen,
    setSheetOpen,
    refresh,
  };
}
