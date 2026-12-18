import type { MfgIconName } from '../components/mfg-icons';
import { TRADE_DESK } from '../theme/mfg-tokens';

const G = TRADE_DESK.forest;
const G2 = TRADE_DESK.forestMuted;
const E = TRADE_DESK.earth;
const E2 = TRADE_DESK.earthLight;
import {
  mfgCanBranchAttendance,
  mfgCanBranchExpenses,
  mfgCanBranchFinance,
  mfgCanBranchSales,
  mfgCanBranchStock,
  mfgCanBranchTeam,
  mfgIsBranchManager,
} from './branch-permissions';

export type DashboardModule = {
  id: string;
  title: string;
  subtitle: string;
  icon: MfgIconName;
  accent: string;
  badge?: string;
  onPress: () => void;
};

export type DashboardModuleGroup = {
  id: string;
  title: string;
  modules: DashboardModule[];
};

export type DashboardModuleContext = {
  permissions: string[];
  isManager: boolean;
  lowStock: number;
  pendingInbound: number;
  pendingExpenses: number;
  pendingCounters: number;
  staffCount?: number;
  presentToday?: number;
  handlers: {
    newSale: () => void;
    salesTab: () => void;
    stockHub: () => void;
    stockRequest: () => void;
    stockReceive: () => void;
    stockReturnToDepot: () => void;
    team: () => void;
    attendance: () => void;
    expenses: () => void;
    reports: () => void;
    finance: () => void;
    lowStock: () => void;
    dayBook: () => void;
    counters: () => void;
    salesReport: () => void;
    saleReturns: () => void;
    newSaleReturn: () => void;
    printerSettings: () => void;
    fleet: () => void;
    branchOps: () => void;
  };
};

export function buildManagerDashboardGroups(ctx: DashboardModuleContext): DashboardModuleGroup[] {
  const { permissions, isManager, handlers } = ctx;
  const groups: DashboardModuleGroup[] = [];

  const sell: DashboardModule[] = [];
  if (mfgCanBranchSales(permissions)) {
    sell.push({
      id: 'new-sale',
      title: 'New sale',
      subtitle: isManager ? 'Bill without counter' : 'Open billing',
      icon: 'sale',
      accent: G,
      onPress: handlers.newSale,
    });
    sell.push({
      id: 'sales-desk',
      title: 'Sales desk',
      subtitle: 'Bills & collections',
      icon: 'receipt',
      accent: G2,
      onPress: handlers.salesTab,
    });
    if (isManager) {
      sell.push({
        id: 'sales-report',
        title: 'Sales report',
        subtitle: 'Today & trends',
        icon: 'chart',
        accent: E,
        onPress: handlers.salesReport,
      });
      sell.push({
        id: 'new-sale-return',
        title: 'New sale return',
        subtitle: 'Pick bill & return qty',
        icon: 'receipt',
        accent: E2,
        onPress: handlers.newSaleReturn,
      });
      sell.push({
        id: 'sale-returns',
        title: 'Pending refunds',
        subtitle: 'Approve customer returns',
        icon: 'archive',
        accent: TRADE_DESK.alert,
        onPress: handlers.saleReturns,
      });
    }
  }
  if (sell.length) groups.push({ id: 'sell', title: 'Sell', modules: sell });

  const inventory: DashboardModule[] = [];
  if (mfgCanBranchStock(permissions)) {
    inventory.push({
      id: 'stock',
      title: 'Stock on hand',
      subtitle: 'SKUs & levels',
      icon: 'inventory',
      accent: G2,
      badge: ctx.lowStock > 0 ? `${ctx.lowStock} low` : undefined,
      onPress: handlers.stockHub,
    });
    inventory.push({
      id: 'request',
      title: 'Request from plant',
      subtitle: 'HQ replenishment',
      icon: 'truck',
      accent: E2,
      onPress: handlers.stockRequest,
    });
    inventory.push({
      id: 'receive',
      title: 'Receive inbound',
      subtitle: 'Confirm deliveries',
      icon: 'inbox',
      accent: G,
      badge: ctx.pendingInbound > 0 ? String(ctx.pendingInbound) : undefined,
      onPress: handlers.stockReceive,
    });
    inventory.push({
      id: 'stock-return',
      title: 'Stock return',
      subtitle: 'Send FG back to depot',
      icon: 'truck',
      accent: E,
      onPress: handlers.stockReturnToDepot,
    });
    if (ctx.lowStock > 0) {
      inventory.push({
        id: 'low-stock',
        title: 'Low stock',
        subtitle: 'Reorder alerts',
        icon: 'alert',
        accent: TRADE_DESK.alert,
        badge: String(ctx.lowStock),
        onPress: handlers.lowStock,
      });
    }
  }
  if (inventory.length) groups.push({ id: 'inventory', title: 'Inventory', modules: inventory });

  if (isManager) {
    groups.push({
      id: 'fleet',
      title: 'Fleet',
      modules: [
        {
          id: 'fleet-odometer',
          title: 'Fleet & odometer',
          subtitle: 'Daily start/end · OCR photo',
          icon: 'truck',
          accent: G,
          onPress: handlers.fleet,
        },
        {
          id: 'branch-ops',
          title: 'Tools & hygiene',
          subtitle: 'Service logs · cleaning photos',
          icon: 'shield',
          accent: E,
          onPress: handlers.branchOps,
        },
      ],
    });
  }

  const people: DashboardModule[] = [];
  if (mfgCanBranchTeam(permissions) || isManager) {
    people.push({
      id: 'team',
      title: 'Team',
      subtitle: ctx.staffCount != null ? `${ctx.staffCount} on branch` : 'Staff & roles',
      icon: 'people',
      accent: E,
      onPress: handlers.team,
    });
  }
  if (mfgCanBranchAttendance(permissions)) {
    people.push({
      id: 'attendance',
      title: 'Attendance',
      subtitle:
        ctx.presentToday != null && ctx.staffCount != null
          ? `${ctx.presentToday}/${ctx.staffCount} present`
          : 'Punches & desk',
      icon: 'calendar',
      accent: G,
      onPress: handlers.attendance,
    });
  }
  if (isManager && mfgIsBranchManager(permissions)) {
    people.push({
      id: 'counters',
      title: 'Biller counters',
      subtitle: 'Approve handovers',
      icon: 'cash',
      accent: E2,
      badge: ctx.pendingCounters > 0 ? String(ctx.pendingCounters) : undefined,
      onPress: handlers.counters,
    });
  }
  if (people.length) groups.push({ id: 'people', title: 'People', modules: people });

  const money: DashboardModule[] = [];
  if (mfgCanBranchExpenses(permissions)) {
    money.push({
      id: 'expenses',
      title: 'Expenses',
      subtitle: 'Submit & approvals',
      icon: 'wallet',
      accent: E,
      badge: ctx.pendingExpenses > 0 ? String(ctx.pendingExpenses) : undefined,
      onPress: handlers.expenses,
    });
  }
  if (mfgCanBranchFinance(permissions)) {
    money.push({
      id: 'finance',
      title: 'Finance hub',
      subtitle: 'Cash, bank, ledgers',
      icon: 'wallet',
      accent: G2,
      onPress: handlers.finance,
    });
    money.push({
      id: 'daybook',
      title: 'Day book',
      subtitle: 'Daily cash flow',
      icon: 'document',
      accent: E,
      onPress: handlers.dayBook,
    });
  }
  if (isManager) {
    money.push({
      id: 'reports',
      title: 'Reports',
      subtitle: 'Branch analytics',
      icon: 'chart',
      accent: G2,
      onPress: handlers.reports,
    });
  }
  if (money.length) groups.push({ id: 'money', title: 'Money', modules: money });

  if (isManager) {
    groups.push({
      id: 'device',
      title: 'Device',
      modules: [
        {
          id: 'printer',
          title: 'Printer',
          subtitle: '58mm thermal · Bluetooth',
          icon: 'printer',
          accent: E,
          onPress: handlers.printerSettings,
        },
      ],
    });
  }

  return groups;
}
