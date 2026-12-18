import type { AuthenticatedUser } from '@gumasta/types';
import { getPrimaryCafeRole, type CafeRole } from './cafe-role-access';
import { cafeCanOperateCounterCash } from './cafe-permissions';

/** Nav profile derived only from authoritative cafe role. */
export type CafeNavProfile = 'kitchen' | 'biller' | 'manager' | 'owner';

export function getCafeNavProfile(user: AuthenticatedUser | null): CafeNavProfile {
  const role = getPrimaryCafeRole(user);
  if (role === 'TENANT_ADMIN') return 'owner';
  if (role === 'CAFE_MANAGER') return 'manager';
  if (role === 'CAFE_KITCHEN') return 'kitchen';
  if (role === 'CAFE_COUNTER') return 'biller';
  return 'biller';
}

/** Biller bottom nav includes Shift — do not repeat shift open/close on Bill tab. */
export function cafeHasDedicatedShiftTab(user: AuthenticatedUser | null): boolean {
  return getCafeNavProfile(user) === 'biller' && cafeCanOperateCounterCash(user);
}

export function cafeRoleToProfile(role: CafeRole | null): CafeNavProfile {
  if (role === 'TENANT_ADMIN') return 'owner';
  if (role === 'CAFE_MANAGER') return 'manager';
  if (role === 'CAFE_KITCHEN') return 'kitchen';
  return 'biller';
}
