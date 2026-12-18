import type { CafeNavProfile } from './cafe-nav-config';
import { cafeSemantic } from '../theme/cafe-semantic';

export type CafeDashboardAccent = {
  primary: string;
  soft: string;
  headerChip: string;
};

/** One brand across roles — only copy/context differs by profile. */
export function cafeDashboardAccent(_profile: CafeNavProfile): CafeDashboardAccent {
  return {
    primary: cafeSemantic.brand,
    soft: cafeSemantic.brandSoft,
    headerChip: cafeSemantic.neutral.soft,
  };
}

export function userInitials(user: {
  firstName?: string | null;
  lastName?: string | null;
  mobile?: string | null;
} | null): string {
  if (!user) return '?';
  const a = (user.firstName ?? '').trim().charAt(0);
  const b = (user.lastName ?? '').trim().charAt(0);
  if (a && b) return `${a}${b}`.toUpperCase();
  if (a) return a.toUpperCase();
  const m = (user.mobile ?? '').replace(/\D/g, '');
  return m.slice(-2) || '?';
}
