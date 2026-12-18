import type { AuthenticatedUser } from '@gumasta/types';
import { canAccess, getPrimaryCafeRole } from './cafe-role-access';

export function canAccessPassRoutes(user: AuthenticatedUser | null): boolean {
  return (
    canAccess(user, 'route.CafePassesList') ||
    canAccess(user, 'route.CafePassSale') ||
    canAccess(user, 'route.CafePassDetail')
  );
}

export function canSellPass(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePassSale');
}

export function canViewPassList(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePassesList');
}

export function canViewPassDetail(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePassDetail');
}

export function canManagePassPlans(user: AuthenticatedUser | null): boolean {
  if (!canAccess(user, 'route.CafePassesList')) return false;
  return getPrimaryCafeRole(user) === 'TENANT_ADMIN';
}

export function canDeactivatePass(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  return (
    canAccess(user, 'route.CafePassesList') &&
    (role === 'TENANT_ADMIN' || role === 'CAFE_MANAGER')
  );
}

export function canExtendPass(user: AuthenticatedUser | null): boolean {
  return canDeactivatePass(user);
}

export function canPassVerifyAtCounter(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePassCheckout');
}
