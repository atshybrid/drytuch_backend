import type { MfgIconName } from '../../components/mfg-icons';
import type { RowId } from './types';

export const ROW_ICON: Record<RowId, MfgIconName> = {
  attendance: 'clock',
  team: 'people',
  fleet: 'truck',
  reports: 'chart',
  lowStock: 'inventory',
  leave: 'calendar',
  teamLeave: 'calendar',
  salary: 'wallet',
  profile: 'person',
  printer: 'printer',
  sales: 'sale',
  saleReturns: 'archive',
  expenses: 'receipt',
  fieldVisits: 'map',
  faceEnroll: 'person',
  gumasta: 'mic',
  ownerSales: 'chart',
  ownerExpenses: 'receipt',
  ownerStock: 'inventory',
  ownerIcPo: 'business',
};
