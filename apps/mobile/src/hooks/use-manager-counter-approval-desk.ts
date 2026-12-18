import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { counterApiMessage } from '../lib/branch-counter-errors';
import { useBranchCounterDesk } from './use-branch-counter-desk';
import { useForcePendingCounterSheet } from './use-force-pending-counter-sheet';
import { useManagerBillerCounters } from './use-manager-biller-counters';

/** Branch manager: pending biller handovers, auto sheet, approve/reject actions. */
export function useManagerCounterApprovalDesk(
  branchId: string | null | undefined,
  isManager: boolean,
  onAfterApproval?: () => void,
) {
  const managerCounters = useManagerBillerCounters(isManager ? branchId : null);
  const [countersOpen, setCountersOpen] = useState(false);
  const [busyCounterId, setBusyCounterId] = useState<string | null>(null);
  const { approveSettlement } = useBranchCounterDesk(isManager ? branchId : null);
  useForcePendingCounterSheet(isManager, branchId, managerCounters, setCountersOpen);

  const openCountersSheet = useCallback(() => {
    void managerCounters.openSheet().then(() => setCountersOpen(true));
  }, [managerCounters]);

  const onApprove = useCallback(
    (id: string) => {
      setBusyCounterId(id);
      void approveSettlement(id, true, 'Approved from manager dashboard')
        .then(async (body) => {
          const remainingOp = Number(
            (body as { remainingPendingForOperator?: number })?.remainingPendingForOperator ?? 0,
          );
          const left = await managerCounters.loadPendingCount();
          await managerCounters.changeScope('pending');
          if (remainingOp > 0) {
            Alert.alert(
              'Approved one handover',
              `This biller still has ${remainingOp} more pending handover(s). Approve all in this list before they can open today’s counter.`,
            );
          } else if (left > 0) {
            Alert.alert(
              'Approved',
              `${left} other pending handover(s) remain for this branch. Approve all biller cash handovers (not bank transfers).`,
            );
          } else {
            Alert.alert('Approved', 'Biller can open today’s counter after they refresh the dashboard.');
          }
          if (left <= 0) setCountersOpen(false);
          onAfterApproval?.();
        })
        .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
        .finally(() => setBusyCounterId(null));
    },
    [approveSettlement, managerCounters, onAfterApproval],
  );

  const onReject = useCallback(
    (id: string) => {
      setBusyCounterId(id);
      void approveSettlement(id, false, 'Rejected from manager dashboard')
        .then(() => {
          Alert.alert(
            'Handover rejected',
            'Biller must open Dashboard → close counter again with correct cash count.',
          );
          void managerCounters.changeScope(managerCounters.scope);
          void managerCounters.loadPendingCount();
          onAfterApproval?.();
        })
        .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
        .finally(() => setBusyCounterId(null));
    },
    [approveSettlement, managerCounters, onAfterApproval],
  );

  return {
    countersOpen,
    setCountersOpen,
    managerCounters,
    busyCounterId,
    openCountersSheet,
    onApprove,
    onReject,
  };
}
