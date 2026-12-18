import type { Prisma } from '@gumasta/database';

export type BranchBudgetEntry = {
  monthlySalesBudget: number;
  monthlyProfitBudget: number;
};

export type MfgBranchConfig = {
  enabled: boolean;
  subIndustry: string;
  lowStockThreshold: number;
  reorderAlertEnabled: boolean;
  reorderAlertPhone: string;
  reorderAlertHour: number;
  reorderAlertLastSentDate: string;
  monthlyPlEmailEnabled: boolean;
  monthlyPlEmailTo: string;
  monthlyPlEmailDay: number;
  monthlyPlEmailLastSentMonth: string;
  gstFilingEmailEnabled: boolean;
  gstFilingEmailTo: string;
  gstFilingEmailDay: number;
  gstFilingEmailLastSentMonth: string;
  gstFilingReminderEnabled: boolean;
  gstFilingReminderPhone: string;
  gstFilingReminderDay: number;
  gstFilingReminderLastSentMonth: string;
  commissionAutoFinalizeEnabled: boolean;
  commissionAutoFinalizeDay: number;
  commissionAutoFinalizeLastMonth: string;
  monthlyNetworkSalesBudget: number;
  monthlyNetworkProfitBudget: number;
  branchBudgets: Record<string, BranchBudgetEntry>;
  weeklyDigestEmailEnabled: boolean;
  weeklyDigestEmailTo: string;
  weeklyDigestWeekday: number;
  weeklyDigestLastSentWeek: string;
  autoDispatchReorderTransfers: boolean;
};

const DEFAULT_BRANCH_CONFIG: MfgBranchConfig = {
  enabled: false,
  subIndustry: 'honey',
  lowStockThreshold: 10,
  reorderAlertEnabled: false,
  reorderAlertPhone: '',
  reorderAlertHour: 9,
  reorderAlertLastSentDate: '',
  monthlyPlEmailEnabled: false,
  monthlyPlEmailTo: '',
  monthlyPlEmailDay: 3,
  monthlyPlEmailLastSentMonth: '',
  gstFilingEmailEnabled: false,
  gstFilingEmailTo: '',
  gstFilingEmailDay: 5,
  gstFilingEmailLastSentMonth: '',
  gstFilingReminderEnabled: false,
  gstFilingReminderPhone: '',
  gstFilingReminderDay: 8,
  gstFilingReminderLastSentMonth: '',
  commissionAutoFinalizeEnabled: false,
  commissionAutoFinalizeDay: 2,
  commissionAutoFinalizeLastMonth: '',
  monthlyNetworkSalesBudget: 0,
  monthlyNetworkProfitBudget: 0,
  branchBudgets: {},
  weeklyDigestEmailEnabled: false,
  weeklyDigestEmailTo: '',
  weeklyDigestWeekday: 1,
  weeklyDigestLastSentWeek: '',
  autoDispatchReorderTransfers: false,
};

export function parseBranchConfig(raw: unknown): MfgBranchConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const subIndustry =
    typeof o.subIndustry === 'string' && o.subIndustry.trim()
      ? o.subIndustry.trim()
      : DEFAULT_BRANCH_CONFIG.subIndustry;
  const lowStockThreshold =
    typeof o.lowStockThreshold === 'number' && o.lowStockThreshold >= 0
      ? Math.floor(o.lowStockThreshold)
      : DEFAULT_BRANCH_CONFIG.lowStockThreshold;

  const reorderAlertHour =
    typeof o.reorderAlertHour === 'number' && o.reorderAlertHour >= 0 && o.reorderAlertHour <= 23
      ? Math.floor(o.reorderAlertHour)
      : DEFAULT_BRANCH_CONFIG.reorderAlertHour;

  return {
    enabled: o.enabled === true,
    subIndustry,
    lowStockThreshold,
    reorderAlertEnabled: o.reorderAlertEnabled === true,
    reorderAlertPhone: typeof o.reorderAlertPhone === 'string' ? o.reorderAlertPhone.trim() : '',
    reorderAlertHour,
    reorderAlertLastSentDate:
      typeof o.reorderAlertLastSentDate === 'string' ? o.reorderAlertLastSentDate.trim() : '',
    monthlyPlEmailEnabled: o.monthlyPlEmailEnabled === true,
    monthlyPlEmailTo: typeof o.monthlyPlEmailTo === 'string' ? o.monthlyPlEmailTo.trim() : '',
    monthlyPlEmailDay:
      typeof o.monthlyPlEmailDay === 'number' && o.monthlyPlEmailDay >= 1 && o.monthlyPlEmailDay <= 28
        ? Math.floor(o.monthlyPlEmailDay)
        : DEFAULT_BRANCH_CONFIG.monthlyPlEmailDay,
    monthlyPlEmailLastSentMonth:
      typeof o.monthlyPlEmailLastSentMonth === 'string' ? o.monthlyPlEmailLastSentMonth.trim() : '',
    gstFilingEmailEnabled: o.gstFilingEmailEnabled === true,
    gstFilingEmailTo: typeof o.gstFilingEmailTo === 'string' ? o.gstFilingEmailTo.trim() : '',
    gstFilingEmailDay:
      typeof o.gstFilingEmailDay === 'number' && o.gstFilingEmailDay >= 1 && o.gstFilingEmailDay <= 28
        ? Math.floor(o.gstFilingEmailDay)
        : DEFAULT_BRANCH_CONFIG.gstFilingEmailDay,
    gstFilingEmailLastSentMonth:
      typeof o.gstFilingEmailLastSentMonth === 'string' ? o.gstFilingEmailLastSentMonth.trim() : '',
    gstFilingReminderEnabled: o.gstFilingReminderEnabled === true,
    gstFilingReminderPhone:
      typeof o.gstFilingReminderPhone === 'string' ? o.gstFilingReminderPhone.trim() : '',
    gstFilingReminderDay:
      typeof o.gstFilingReminderDay === 'number' &&
      o.gstFilingReminderDay >= 1 &&
      o.gstFilingReminderDay <= 28
        ? Math.floor(o.gstFilingReminderDay)
        : DEFAULT_BRANCH_CONFIG.gstFilingReminderDay,
    gstFilingReminderLastSentMonth:
      typeof o.gstFilingReminderLastSentMonth === 'string'
        ? o.gstFilingReminderLastSentMonth.trim()
        : '',
    commissionAutoFinalizeEnabled: o.commissionAutoFinalizeEnabled === true,
    commissionAutoFinalizeDay:
      typeof o.commissionAutoFinalizeDay === 'number' &&
      o.commissionAutoFinalizeDay >= 1 &&
      o.commissionAutoFinalizeDay <= 28
        ? Math.floor(o.commissionAutoFinalizeDay)
        : DEFAULT_BRANCH_CONFIG.commissionAutoFinalizeDay,
    commissionAutoFinalizeLastMonth:
      typeof o.commissionAutoFinalizeLastMonth === 'string'
        ? o.commissionAutoFinalizeLastMonth.trim()
        : '',
    monthlyNetworkSalesBudget:
      typeof o.monthlyNetworkSalesBudget === 'number' && o.monthlyNetworkSalesBudget >= 0
        ? roundBudget(o.monthlyNetworkSalesBudget)
        : DEFAULT_BRANCH_CONFIG.monthlyNetworkSalesBudget,
    monthlyNetworkProfitBudget:
      typeof o.monthlyNetworkProfitBudget === 'number' && o.monthlyNetworkProfitBudget >= 0
        ? roundBudget(o.monthlyNetworkProfitBudget)
        : DEFAULT_BRANCH_CONFIG.monthlyNetworkProfitBudget,
    branchBudgets: parseBranchBudgets(o.branchBudgets),
    weeklyDigestEmailEnabled: o.weeklyDigestEmailEnabled === true,
    weeklyDigestEmailTo:
      typeof o.weeklyDigestEmailTo === 'string' ? o.weeklyDigestEmailTo.trim() : '',
    weeklyDigestWeekday:
      typeof o.weeklyDigestWeekday === 'number' &&
      o.weeklyDigestWeekday >= 1 &&
      o.weeklyDigestWeekday <= 7
        ? Math.floor(o.weeklyDigestWeekday)
        : DEFAULT_BRANCH_CONFIG.weeklyDigestWeekday,
    weeklyDigestLastSentWeek:
      typeof o.weeklyDigestLastSentWeek === 'string' ? o.weeklyDigestLastSentWeek.trim() : '',
    autoDispatchReorderTransfers: o.autoDispatchReorderTransfers === true,
  };
}

function roundBudget(n: number) {
  return Math.round(n * 100) / 100;
}

export function parseBranchBudgets(raw: unknown): Record<string, BranchBudgetEntry> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, BranchBudgetEntry> = {};
  for (const [branchId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const o = value as Record<string, unknown>;
    const monthlySalesBudget =
      typeof o.monthlySalesBudget === 'number' && o.monthlySalesBudget >= 0
        ? roundBudget(o.monthlySalesBudget)
        : 0;
    const monthlyProfitBudget =
      typeof o.monthlyProfitBudget === 'number' && o.monthlyProfitBudget >= 0
        ? roundBudget(o.monthlyProfitBudget)
        : 0;
    if (monthlySalesBudget > 0 || monthlyProfitBudget > 0) {
      out[branchId] = { monthlySalesBudget, monthlyProfitBudget };
    }
  }
  return out;
}

export function resolveBranchBudget(
  cfg: MfgBranchConfig,
  branchId: string,
  branchCount: number,
): { salesBudget: number; profitBudget: number; source: 'custom' | 'split' | 'none' } {
  const custom = cfg.branchBudgets[branchId];
  if (custom && (custom.monthlySalesBudget > 0 || custom.monthlyProfitBudget > 0)) {
    return {
      salesBudget: custom.monthlySalesBudget,
      profitBudget: custom.monthlyProfitBudget,
      source: 'custom',
    };
  }
  const salesBudget =
    branchCount > 0 && cfg.monthlyNetworkSalesBudget > 0
      ? roundBudget(cfg.monthlyNetworkSalesBudget / branchCount)
      : 0;
  const profitBudget =
    branchCount > 0 && cfg.monthlyNetworkProfitBudget > 0
      ? roundBudget(cfg.monthlyNetworkProfitBudget / branchCount)
      : 0;
  return {
    salesBudget,
    profitBudget,
    source: salesBudget > 0 || profitBudget > 0 ? 'split' : 'none',
  };
}

export function mergeBranchConfig(
  existing: unknown,
  patch: {
    enabled?: boolean;
    subIndustry?: string;
    lowStockThreshold?: number;
    reorderAlertEnabled?: boolean;
    reorderAlertPhone?: string;
    reorderAlertHour?: number;
    reorderAlertLastSentDate?: string;
    monthlyPlEmailEnabled?: boolean;
    monthlyPlEmailTo?: string;
    monthlyPlEmailDay?: number;
    monthlyPlEmailLastSentMonth?: string;
    gstFilingEmailEnabled?: boolean;
    gstFilingEmailTo?: string;
    gstFilingEmailDay?: number;
    gstFilingEmailLastSentMonth?: string;
    gstFilingReminderEnabled?: boolean;
    gstFilingReminderPhone?: string;
    gstFilingReminderDay?: number;
    gstFilingReminderLastSentMonth?: string;
    commissionAutoFinalizeEnabled?: boolean;
    commissionAutoFinalizeDay?: number;
    commissionAutoFinalizeLastMonth?: string;
    monthlyNetworkSalesBudget?: number;
    monthlyNetworkProfitBudget?: number;
    branchBudgets?: Record<string, BranchBudgetEntry>;
    weeklyDigestEmailEnabled?: boolean;
    weeklyDigestEmailTo?: string;
    weeklyDigestWeekday?: number;
    weeklyDigestLastSentWeek?: string;
    autoDispatchReorderTransfers?: boolean;
  },
): MfgBranchConfig {
  const base = parseBranchConfig(existing);
  return {
    enabled: patch.enabled !== undefined ? patch.enabled === true : base.enabled,
    subIndustry: patch.subIndustry?.trim() || base.subIndustry,
    lowStockThreshold:
      patch.lowStockThreshold !== undefined && patch.lowStockThreshold >= 0
        ? Math.floor(patch.lowStockThreshold)
        : base.lowStockThreshold,
    reorderAlertEnabled:
      patch.reorderAlertEnabled !== undefined
        ? patch.reorderAlertEnabled === true
        : base.reorderAlertEnabled,
    reorderAlertPhone:
      patch.reorderAlertPhone !== undefined
        ? patch.reorderAlertPhone.trim()
        : base.reorderAlertPhone,
    reorderAlertHour:
      patch.reorderAlertHour !== undefined &&
      patch.reorderAlertHour >= 0 &&
      patch.reorderAlertHour <= 23
        ? Math.floor(patch.reorderAlertHour)
        : base.reorderAlertHour,
    reorderAlertLastSentDate:
      patch.reorderAlertLastSentDate !== undefined
        ? patch.reorderAlertLastSentDate.trim()
        : base.reorderAlertLastSentDate,
    monthlyPlEmailEnabled:
      patch.monthlyPlEmailEnabled !== undefined
        ? patch.monthlyPlEmailEnabled === true
        : base.monthlyPlEmailEnabled,
    monthlyPlEmailTo:
      patch.monthlyPlEmailTo !== undefined ? patch.monthlyPlEmailTo.trim() : base.monthlyPlEmailTo,
    monthlyPlEmailDay:
      patch.monthlyPlEmailDay !== undefined &&
      patch.monthlyPlEmailDay >= 1 &&
      patch.monthlyPlEmailDay <= 28
        ? Math.floor(patch.monthlyPlEmailDay)
        : base.monthlyPlEmailDay,
    monthlyPlEmailLastSentMonth:
      patch.monthlyPlEmailLastSentMonth !== undefined
        ? patch.monthlyPlEmailLastSentMonth.trim()
        : base.monthlyPlEmailLastSentMonth,
    gstFilingEmailEnabled:
      patch.gstFilingEmailEnabled !== undefined
        ? patch.gstFilingEmailEnabled === true
        : base.gstFilingEmailEnabled,
    gstFilingEmailTo:
      patch.gstFilingEmailTo !== undefined ? patch.gstFilingEmailTo.trim() : base.gstFilingEmailTo,
    gstFilingEmailDay:
      patch.gstFilingEmailDay !== undefined &&
      patch.gstFilingEmailDay >= 1 &&
      patch.gstFilingEmailDay <= 28
        ? Math.floor(patch.gstFilingEmailDay)
        : base.gstFilingEmailDay,
    gstFilingEmailLastSentMonth:
      patch.gstFilingEmailLastSentMonth !== undefined
        ? patch.gstFilingEmailLastSentMonth.trim()
        : base.gstFilingEmailLastSentMonth,
    gstFilingReminderEnabled:
      patch.gstFilingReminderEnabled !== undefined
        ? patch.gstFilingReminderEnabled === true
        : base.gstFilingReminderEnabled,
    gstFilingReminderPhone:
      patch.gstFilingReminderPhone !== undefined
        ? patch.gstFilingReminderPhone.trim()
        : base.gstFilingReminderPhone,
    gstFilingReminderDay:
      patch.gstFilingReminderDay !== undefined &&
      patch.gstFilingReminderDay >= 1 &&
      patch.gstFilingReminderDay <= 28
        ? Math.floor(patch.gstFilingReminderDay)
        : base.gstFilingReminderDay,
    gstFilingReminderLastSentMonth:
      patch.gstFilingReminderLastSentMonth !== undefined
        ? patch.gstFilingReminderLastSentMonth.trim()
        : base.gstFilingReminderLastSentMonth,
    commissionAutoFinalizeEnabled:
      patch.commissionAutoFinalizeEnabled !== undefined
        ? patch.commissionAutoFinalizeEnabled === true
        : base.commissionAutoFinalizeEnabled,
    commissionAutoFinalizeDay:
      patch.commissionAutoFinalizeDay !== undefined &&
      patch.commissionAutoFinalizeDay >= 1 &&
      patch.commissionAutoFinalizeDay <= 28
        ? Math.floor(patch.commissionAutoFinalizeDay)
        : base.commissionAutoFinalizeDay,
    commissionAutoFinalizeLastMonth:
      patch.commissionAutoFinalizeLastMonth !== undefined
        ? patch.commissionAutoFinalizeLastMonth.trim()
        : base.commissionAutoFinalizeLastMonth,
    monthlyNetworkSalesBudget:
      patch.monthlyNetworkSalesBudget !== undefined && patch.monthlyNetworkSalesBudget >= 0
        ? roundBudget(patch.monthlyNetworkSalesBudget)
        : base.monthlyNetworkSalesBudget,
    monthlyNetworkProfitBudget:
      patch.monthlyNetworkProfitBudget !== undefined && patch.monthlyNetworkProfitBudget >= 0
        ? roundBudget(patch.monthlyNetworkProfitBudget)
        : base.monthlyNetworkProfitBudget,
    branchBudgets: patch.branchBudgets !== undefined ? parseBranchBudgets(patch.branchBudgets) : base.branchBudgets,
    weeklyDigestEmailEnabled:
      patch.weeklyDigestEmailEnabled !== undefined
        ? patch.weeklyDigestEmailEnabled === true
        : base.weeklyDigestEmailEnabled,
    weeklyDigestEmailTo:
      patch.weeklyDigestEmailTo !== undefined
        ? patch.weeklyDigestEmailTo.trim()
        : base.weeklyDigestEmailTo,
    weeklyDigestWeekday:
      patch.weeklyDigestWeekday !== undefined &&
      patch.weeklyDigestWeekday >= 1 &&
      patch.weeklyDigestWeekday <= 7
        ? Math.floor(patch.weeklyDigestWeekday)
        : base.weeklyDigestWeekday,
    weeklyDigestLastSentWeek:
      patch.weeklyDigestLastSentWeek !== undefined
        ? patch.weeklyDigestLastSentWeek.trim()
        : base.weeklyDigestLastSentWeek,
    autoDispatchReorderTransfers:
      patch.autoDispatchReorderTransfers !== undefined
        ? patch.autoDispatchReorderTransfers === true
        : base.autoDispatchReorderTransfers,
  };
}

export function branchConfigToJson(config: MfgBranchConfig): Prisma.InputJsonValue {
  return config as Prisma.InputJsonValue;
}
