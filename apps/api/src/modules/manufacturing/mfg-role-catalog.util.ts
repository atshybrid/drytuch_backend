/** Labels & descriptions for manufacturing login roles (HRM assign + docs). */
export type MfgRoleCatalogEntry = {
  code: string;
  name: string;
  description: string;
  /** UI grouping on employee form */
  group: 'retail' | 'plant' | 'hq' | 'field' | 'other';
  sortOrder: number;
};

export const MFG_ROLE_CATALOG: MfgRoleCatalogEntry[] = [
  {
    code: 'MFG_BRANCH_MANAGER',
    name: 'Branch Manager',
    description: 'Retail desk — sales, stock, team, expenses (mobile MPIN login)',
    group: 'retail',
    sortOrder: 10,
  },
  {
    code: 'MFG_EMPLOYEE',
    name: 'Counter / Biller',
    description: 'Retail outlet — mobile billing, attendance, expenses (MPIN login)',
    group: 'retail',
    sortOrder: 20,
  },
  {
    code: 'MFG_BRANCH_AUDITOR',
    name: 'Branch stock auditor',
    description: 'Visit branches — physical stock vs system, proof, TA/DA travel claims',
    group: 'field',
    sortOrder: 26,
  },
  {
    code: 'MFG_FIELD_REP',
    name: 'Field rep (sales + visits)',
    description: 'Shop visits, van stock billing, collections, vehicle odometer — no retail outlet',
    group: 'field',
    sortOrder: 28,
  },
  {
    code: 'MFG_SALES_EXEC',
    name: 'Field sales executive',
    description: 'Legacy — prefer Field rep role for combined visit + billing',
    group: 'field',
    sortOrder: 30,
  },
  {
    code: 'MFG_MARKETING_EXEC',
    name: 'Marketing / promotions',
    description: 'Events, stalls, shop visits — face + GPS at work sites',
    group: 'field',
    sortOrder: 35,
  },
  {
    code: 'MFG_UNIT_TS',
    name: 'Child company admin',
    description: 'One GST unit — trade & branches for that company only',
    group: 'hq',
    sortOrder: 45,
  },
  {
    code: 'MFG_TRADE_DEPOT_STOCK_ADMIN',
    name: 'Child company stock admin',
    description:
      'Company depot — stock view, factory replenishment (IC), branch transfers, returns (mobile + web)',
    group: 'retail',
    sortOrder: 15,
  },
  {
    code: 'MFG_HR_MANAGER',
    name: 'HR Manager',
    description: 'Employees, wages, roles & warehouse assignment',
    group: 'hq',
    sortOrder: 40,
  },
  {
    code: 'MFG_OWNER',
    name: 'Manufacturing Owner',
    description: 'Full company access',
    group: 'hq',
    sortOrder: 50,
  },
  {
    code: 'MFG_PROCUREMENT_MANAGER',
    name: 'Procurement Manager',
    description: 'PO, suppliers, advances',
    group: 'plant',
    sortOrder: 60,
  },
  {
    code: 'MFG_PLANT_MANAGER',
    name: 'Plant Manager',
    description: 'Production & L2 PO approval',
    group: 'plant',
    sortOrder: 70,
  },
  {
    code: 'MFG_STORE_KEEPER',
    name: 'Store Keeper',
    description: 'GRN, stock transfers, packaging',
    group: 'plant',
    sortOrder: 80,
  },
  {
    code: 'MFG_WAREHOUSE_SUPERVISOR',
    name: 'Warehouse Supervisor',
    description: 'Multi-godown GST & transfers',
    group: 'plant',
    sortOrder: 90,
  },
  {
    code: 'MFG_QC_INSPECTOR',
    name: 'QC Inspector',
    description: 'QC checks & stickers',
    group: 'plant',
    sortOrder: 100,
  },
  {
    code: 'MFG_ACCOUNTANT',
    name: 'Accounts',
    description: 'Ledger, GST, collections approval',
    group: 'hq',
    sortOrder: 110,
  },
  {
    code: 'MFG_GATE_WATCHMAN',
    name: 'Gate Watchman',
    description: 'Gate pass QR scan only',
    group: 'plant',
    sortOrder: 120,
  },
];

const catalogByCode = new Map(MFG_ROLE_CATALOG.map((e) => [e.code, e]));

export function enrichMfgRole(
  code: string,
  dbName: string,
  dbDescription?: string | null,
): { code: string; name: string; description: string; group: string; sortOrder: number } {
  const cat = catalogByCode.get(code);
  return {
    code,
    name: cat?.name ?? dbName,
    description: cat?.description ?? dbDescription?.trim() ?? '',
    group: cat?.group ?? 'other',
    sortOrder: cat?.sortOrder ?? 500,
  };
}

export function sortEnrichedRoles<T extends { sortOrder: number; name: string }>(roles: T[]): T[] {
  return [...roles].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}
