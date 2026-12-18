import type { DashboardModuleGroup } from './manager-dashboard-modules';
import { TRADE_DESK } from '../theme/mfg-tokens';

const G = TRADE_DESK.forest;
const E = TRADE_DESK.earth;

export type DepotDashboardHandlers = {
  branchRequests: () => void;
  expenses: () => void;
  opsMonitor: () => void;
  factoryPo: () => void;
  stock: () => void;
  transfers: () => void;
};

export function buildDepotDashboardGroups(
  handlers: DepotDashboardHandlers,
  badges: { pendingRequests?: number; openTransfers?: number; openIc?: number },
): DashboardModuleGroup[] {
  const ops: DashboardModuleGroup = {
    id: 'depot-ops',
    title: 'Company operations',
    modules: [
      {
        id: 'approve-req',
        title: 'Branch requests',
        subtitle: 'Approve or reject outlet stock requests',
        icon: 'truck',
        accent: G,
        badge: badges.pendingRequests ? String(badges.pendingRequests) : undefined,
        onPress: handlers.branchRequests,
      },
      {
        id: 'expenses',
        title: 'Expenses',
        subtitle: 'Child company books & approvals',
        icon: 'wallet',
        accent: E,
        onPress: handlers.expenses,
      },
      {
        id: 'ops',
        title: 'Fleet & hygiene',
        subtitle: 'Odometer approval · cleaning logs',
        icon: 'activity',
        accent: G,
        onPress: handlers.opsMonitor,
      },
    ],
  };

  const stock: DashboardModuleGroup = {
    id: 'depot-stock',
    title: 'Stock & moves',
    modules: [
      {
        id: 'ic-po',
        title: 'Factory PO',
        subtitle: 'IC replenishment from plant',
        icon: 'business',
        accent: E,
        badge: badges.openIc ? String(badges.openIc) : undefined,
        onPress: handlers.factoryPo,
      },
      {
        id: 'stock',
        title: 'Depot & outlets',
        subtitle: 'SKU on hand across GST unit',
        icon: 'inventory',
        accent: G,
        onPress: handlers.stock,
      },
      {
        id: 'moves',
        title: 'Transfers',
        subtitle: 'Receive inward · dispatch to branches',
        icon: 'truck',
        accent: G,
        badge: badges.openTransfers ? String(badges.openTransfers) : undefined,
        onPress: handlers.transfers,
      },
    ],
  };

  return [ops, stock];
}
