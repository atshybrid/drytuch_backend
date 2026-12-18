import type { AuthenticatedUser } from '@gumasta/types';
import { getPrimaryCafeRole, type CafeRole } from './cafe-role-access';

export type MoreHero = {
  title: string;
  subtitle: string;
  tint: string;
  icon: string;
};

const HERO: Record<CafeRole, MoreHero> = {
  TENANT_ADMIN: {
    title: 'Admin console',
    subtitle: 'Complete business control',
    tint: '#ede9fe',
    icon: 'crown',
  },
  CAFE_MANAGER: {
    title: 'Control center',
    subtitle: 'Manage cafe operations',
    tint: '#e0f2fe',
    icon: 'store',
  },
  CAFE_COUNTER: {
    title: 'Counter tools',
    subtitle: 'Daily billing & customer tools',
    tint: '#fef3c7',
    icon: 'cash-register',
  },
  CAFE_KITCHEN: {
    title: 'Kitchen tools',
    subtitle: 'KOT & kitchen operations',
    tint: '#dcfce7',
    icon: 'chef-hat',
  },
};

export function getMoreHero(user: AuthenticatedUser | null): MoreHero {
  const role = getPrimaryCafeRole(user);
  if (role && HERO[role]) return HERO[role];
  return HERO.CAFE_MANAGER;
}

export function getSearchSuggestions(user: AuthenticatedUser | null): string[] {
  const role = getPrimaryCafeRole(user);
  if (role === 'CAFE_KITCHEN') return ['Rice', 'Oil', 'Masala', 'Milk', 'Vegetables'];
  if (role === 'CAFE_COUNTER') return ['Pass', 'Customer', 'Dosa', 'Tea', 'Coffee'];
  return ['Dosa', 'Tea', 'Coffee', 'Idli', 'Biryani', 'Milk', 'Gas', 'Expenses'];
}

export type SearchCategoryId = 'all' | 'menu' | 'inventory' | 'bills' | 'customers' | 'more';

export function getSearchCategories(user: AuthenticatedUser | null): SearchCategoryId[] {
  const role = getPrimaryCafeRole(user);
  if (role === 'CAFE_KITCHEN') return ['all', 'inventory', 'more'];
  if (role === 'CAFE_COUNTER') return ['all', 'bills', 'customers', 'more'];
  return ['all', 'menu', 'inventory', 'bills', 'customers', 'more'];
}
