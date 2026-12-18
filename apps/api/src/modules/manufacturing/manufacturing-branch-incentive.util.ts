import type { Prisma } from '@gumasta/database';
import { ManufactureRetailBranchStaffRole } from '@gumasta/database';

export type MfgBranchIncentiveItemRule = {
  variantId: string;
  amountPerUnit: number;
};

/** Monthly sales slab — highest matching minSales applies percent to total branch sales. */
export type MfgBranchIncentiveSalesSlab = {
  minSales: number;
  percent: number;
};

export type MfgBranchIncentiveConfig = {
  schemeName?: string;
  salesPercent: number;
  salesSlabs: MfgBranchIncentiveSalesSlab[];
  itemRules: MfgBranchIncentiveItemRule[];
  split: { manager: number; sales: number; assistant: number };
  eligibleMode: 'ALL' | 'SELECTED';
  eligibleEmployeeIds: string[];
  damageDeductionTarget: 'EMPLOYEE' | 'ROLE_POOL' | 'BRANCH_POOL';
};

const DEFAULT_CONFIG: MfgBranchIncentiveConfig = {
  schemeName: 'Outlet sales incentive',
  salesPercent: 0,
  salesSlabs: [],
  itemRules: [],
  split: { manager: 60, sales: 30, assistant: 10 },
  eligibleMode: 'ALL',
  eligibleEmployeeIds: [],
  damageDeductionTarget: 'BRANCH_POOL',
};

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function parseIncentiveConfig(raw: unknown): MfgBranchIncentiveConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const splitRaw = o.split && typeof o.split === 'object' ? (o.split as Record<string, unknown>) : {};
  const itemRules = Array.isArray(o.itemRules)
    ? o.itemRules
        .map((r) => {
          const row = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
          const variantId = typeof row.variantId === 'string' ? row.variantId : '';
          const amountPerUnit = Number(row.amountPerUnit ?? 0);
          if (!variantId || amountPerUnit <= 0) return null;
          return { variantId, amountPerUnit };
        })
        .filter(Boolean) as MfgBranchIncentiveItemRule[]
    : [];

  const manager = Number(splitRaw.manager ?? DEFAULT_CONFIG.split.manager);
  const sales = Number(splitRaw.sales ?? DEFAULT_CONFIG.split.sales);
  const assistant = Number(splitRaw.assistant ?? DEFAULT_CONFIG.split.assistant);

  const salesSlabs = Array.isArray(o.salesSlabs)
    ? o.salesSlabs
        .map((r) => {
          const row = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
          const minSales = Number(row.minSales ?? 0);
          const percent = Number(row.percent ?? 0);
          if (minSales < 0 || percent <= 0) return null;
          return { minSales, percent };
        })
        .filter(Boolean) as MfgBranchIncentiveSalesSlab[]
    : [];

  return {
    schemeName:
      typeof o.schemeName === 'string' && o.schemeName.trim()
        ? o.schemeName.trim()
        : DEFAULT_CONFIG.schemeName,
    salesPercent: Math.max(0, Number(o.salesPercent ?? 0)),
    salesSlabs: salesSlabs.sort((a, b) => a.minSales - b.minSales),
    itemRules,
    split: { manager, sales, assistant },
    eligibleMode: o.eligibleMode === 'SELECTED' ? 'SELECTED' : 'ALL',
    eligibleEmployeeIds: Array.isArray(o.eligibleEmployeeIds)
      ? o.eligibleEmployeeIds.filter((id): id is string => typeof id === 'string')
      : [],
    damageDeductionTarget:
      o.damageDeductionTarget === 'EMPLOYEE' || o.damageDeductionTarget === 'ROLE_POOL'
        ? o.damageDeductionTarget
        : 'BRANCH_POOL',
  };
}

export function incentiveConfigToJson(config: MfgBranchIncentiveConfig): Prisma.InputJsonValue {
  return config as Prisma.InputJsonValue;
}

export function resolveSalesIncentivePercent(
  totalSales: number,
  config: Pick<MfgBranchIncentiveConfig, 'salesPercent' | 'salesSlabs'>,
): { percent: number; matchedSlabMinSales: number | null } {
  const slabs = [...(config.salesSlabs ?? [])].sort((a, b) => b.minSales - a.minSales);
  const match = slabs.find((s) => totalSales >= s.minSales);
  if (match) {
    return { percent: match.percent, matchedSlabMinSales: match.minSales };
  }
  return { percent: config.salesPercent, matchedSlabMinSales: null };
}

export function computeSalesIncentivePool(
  totalSales: number,
  config: Pick<MfgBranchIncentiveConfig, 'salesPercent' | 'salesSlabs'>,
) {
  const { percent } = resolveSalesIncentivePercent(totalSales, config);
  return round2(totalSales * percent / 100);
}

export function assertSplitTotals(split: { manager: number; sales: number; assistant: number }) {
  const total = round2(split.manager + split.sales + split.assistant);
  if (total !== 100) {
    throw new Error(`Incentive split must total 100% (got ${total})`);
  }
}

export type StaffMember = {
  employeeId: string;
  staffRole: ManufactureRetailBranchStaffRole;
  fullName: string;
};

export type IncentiveLineCalc = {
  employeeId: string;
  staffRole: ManufactureRetailBranchStaffRole;
  salesIncentive: number;
  itemIncentive: number;
  grossIncentive: number;
  deductionAmount: number;
  netIncentive: number;
  breakdown: Record<string, unknown>;
};

export function distributeIncentives(params: {
  config: MfgBranchIncentiveConfig;
  staff: StaffMember[];
  salesIncentivePool: number;
  itemIncentivePool: number;
  salesMeta?: { appliedPercent: number; matchedSlabMinSales: number | null };
  deductionsByEmployee: Map<string, number>;
  deductionsByRole: Map<ManufactureRetailBranchStaffRole, number>;
  branchPoolDeduction: number;
}): IncentiveLineCalc[] {
  const {
    config,
    staff,
    salesIncentivePool,
    itemIncentivePool,
    salesMeta,
    deductionsByEmployee,
    deductionsByRole,
    branchPoolDeduction,
  } = params;

  const eligibleStaff =
    config.eligibleMode === 'SELECTED' && config.eligibleEmployeeIds.length
      ? staff.filter((s) => config.eligibleEmployeeIds.includes(s.employeeId))
      : staff;

  if (!eligibleStaff.length) return [];

  const salesPool = round2(salesIncentivePool);
  const totalPool = round2(salesPool + itemIncentivePool);

  const byRole = {
    MANAGER: eligibleStaff.filter((s) => s.staffRole === 'MANAGER'),
    SALES: eligibleStaff.filter((s) => s.staffRole === 'SALES'),
    ASSISTANT: eligibleStaff.filter((s) => s.staffRole === 'ASSISTANT'),
  };

  const rolePools = {
    MANAGER: round2(totalPool * config.split.manager / 100),
    SALES: round2(totalPool * config.split.sales / 100),
    ASSISTANT: round2(totalPool * config.split.assistant / 100),
  };

  const salesSharePerRole = {
    MANAGER: byRole.MANAGER.length ? round2(salesPool * config.split.manager / 100 / byRole.MANAGER.length) : 0,
    SALES: byRole.SALES.length ? round2(salesPool * config.split.sales / 100 / byRole.SALES.length) : 0,
    ASSISTANT: byRole.ASSISTANT.length ? round2(salesPool * config.split.assistant / 100 / byRole.ASSISTANT.length) : 0,
  };

  const itemSharePerRole = {
    MANAGER: byRole.MANAGER.length ? round2(itemIncentivePool * config.split.manager / 100 / byRole.MANAGER.length) : 0,
    SALES: byRole.SALES.length ? round2(itemIncentivePool * config.split.sales / 100 / byRole.SALES.length) : 0,
    ASSISTANT: byRole.ASSISTANT.length
      ? round2(itemIncentivePool * config.split.assistant / 100 / byRole.ASSISTANT.length)
      : 0,
  };

  const lines: IncentiveLineCalc[] = eligibleStaff.map((s) => {
    const salesIncentive = salesSharePerRole[s.staffRole];
    const itemIncentive = itemSharePerRole[s.staffRole];
    const grossIncentive = round2(salesIncentive + itemIncentive);

    let deductionAmount = 0;
    if (config.damageDeductionTarget === 'EMPLOYEE') {
      deductionAmount = deductionsByEmployee.get(s.employeeId) ?? 0;
    } else if (config.damageDeductionTarget === 'ROLE_POOL') {
      const roleDed = deductionsByRole.get(s.staffRole) ?? 0;
      const roleCount = byRole[s.staffRole].length || 1;
      deductionAmount = round2(roleDed / roleCount);
    } else {
      const branchCount = eligibleStaff.length || 1;
      deductionAmount = round2(branchPoolDeduction / branchCount);
    }

    const netIncentive = round2(Math.max(0, grossIncentive - deductionAmount));

    return {
      employeeId: s.employeeId,
      staffRole: s.staffRole,
      salesIncentive,
      itemIncentive,
      grossIncentive,
      deductionAmount,
      netIncentive,
      breakdown: {
        rolePool: rolePools[s.staffRole],
        split: config.split,
        roleSharePercent:
          s.staffRole === 'MANAGER'
            ? config.split.manager
            : s.staffRole === 'SALES'
              ? config.split.sales
              : config.split.assistant,
        peersInRole: byRole[s.staffRole].length,
        damageDeductionTarget: config.damageDeductionTarget,
        ...(salesMeta
          ? {
              appliedSalesPercent: salesMeta.appliedPercent,
              matchedSlabMinSales: salesMeta.matchedSlabMinSales,
            }
          : {}),
      },
    };
  });

  return lines;
}
