import type { AuthenticatedUser } from '@gumasta/types';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import type { MoreRole } from './types';

export type { MoreRole };

export function resolveMoreRole(
  _user: AuthenticatedUser | null,
  permissions: string[],
  deskRole?: string | null,
): MoreRole {
  const profile = getBranchNavProfile(permissions, deskRole);
  if (profile === 'owner') return 'owner';
  if (profile === 'manager') return 'manager';
  if (profile === 'biller') return 'biller';
  return 'staff';
}

// Re-export permission helpers for adapter
export {
  mfgCanBranchAttendance,
  mfgCanBranchExpenses,
  mfgCanBranchSales,
  mfgCanBranchManage,
  mfgCanBranchStock,
  mfgCanBranchTeam,
  mfgCanLeaveApprove,
  mfgCanLeaveSelf,
} from '../../lib/branch-permissions';
