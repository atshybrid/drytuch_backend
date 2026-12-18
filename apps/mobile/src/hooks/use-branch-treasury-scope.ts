import { useMemo } from 'react';
import { useAuth } from '../lib/auth-context';
import { useBranch } from '../lib/branch-context';
import { getMfgLegalEntityIdFromUser } from '../lib/mfg-legal-entity';

/**
 * Branch desk treasury reads (cash ledger, day book, balances).
 * Match web branch-cash / branch-desk: filter by retail branch only, not JWT legalEntityId
 * (avoids hiding rows where legalEntityId is null or sale entity differs).
 */
export function useBranchTreasuryScope() {
  const { branch } = useBranch();
  return useMemo(() => ({ retailBranchId: branch?.id, legalEntityId: undefined }), [branch?.id]);
}

/** Posting vouchers / receipts — attach child-company entity when present on JWT. */
export function useBranchTreasuryPostScope() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const legalEntityId = getMfgLegalEntityIdFromUser(user);
  return useMemo(
    () => ({
      retailBranchId: branch?.id,
      legalEntityId,
    }),
    [branch?.id, legalEntityId],
  );
}
