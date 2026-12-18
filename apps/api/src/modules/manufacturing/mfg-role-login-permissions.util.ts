import { MFG_ROLE_CATALOG } from './mfg-role-catalog.util';

/** Permissions applied when provisioning a manufacturing login role on invite (tenant may lack SQL seed). */
export const MFG_ROLE_LOGIN_PERMISSIONS: Record<string, string[]> = {
  MFG_TRADE_DEPOT_STOCK_ADMIN: [
    'manufacture.read',
    'manufacture.warehouse.read',
    'manufacture.warehouse.transfer',
    'manufacture.warehouse.receive',
    'manufacture.warehouse.transfer.approve',
    'inventory.stock.read',
    'manufacture.expense.read',
    'manufacture.expense.manage',
    'manufacture.expense.approve',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
  ],
  MFG_BRANCH_MANAGER: [
    'manufacture.read',
    'manufacture.branch.sales',
    'manufacture.branch.stock_request',
    'manufacture.branch.manage',
    'manufacture.expense.manage',
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
  ],
  MFG_EMPLOYEE: [
    'manufacture.read',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
    'manufacture.branch.sales',
    'manufacture.branch.stock_request',
    'manufacture.expense.manage',
  ],
  /** Outlet assistant / custom branch staff — attendance & leave only (no counter desk) */
  MFG_BRANCH_ATTENDANCE: [
    'manufacture.read',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
  ],
  MFG_PROCUREMENT_MANAGER: [
    'manufacture.read',
    'manufacture.manage',
    'manufacture.po',
    'manufacture.po.l1',
    'manufacture.grn',
    'manufacture.ledger',
  ],
  MFG_PLANT_MANAGER: [
    'manufacture.read',
    'manufacture.po',
    'manufacture.po.l2',
    'manufacture.grn',
    'manufacture.production',
    'manufacture.bom',
    'manufacture.expense.manage',
  ],
  MFG_STORE_KEEPER: [
    'manufacture.read',
    'manufacture.grn',
    'manufacture.po',
    'manufacture.warehouse.read',
    'manufacture.warehouse.transfer',
    'manufacture.warehouse.receive',
  ],
  MFG_WAREHOUSE_SUPERVISOR: [
    'manufacture.read',
    'manufacture.grn',
    'manufacture.warehouse.read',
    'manufacture.warehouse.manage',
    'manufacture.warehouse.transfer',
    'manufacture.warehouse.transfer.approve',
    'manufacture.warehouse.receive',
  ],
  MFG_QC_INSPECTOR: ['manufacture.read', 'manufacture.qc'],
  MFG_ACCOUNTANT: [
    'manufacture.read',
    'manufacture.manage',
    'manufacture.branch.audit.approve.accounts',
    'manufacture.ledger',
    'manufacture.sales.read',
    'manufacture.sales.collect',
    'manufacture.sales.collect.approve',
    'manufacture.field.cash.approve',
    'manufacture.sales.invoice',
    'manufacture.expense.read',
    'manufacture.expense.manage',
    'manufacture.expense.approve',
    'manufacture.reports',
  ],
  MFG_BRANCH_AUDITOR: [
    'manufacture.read',
    'manufacture.branch.audit',
    'manufacture.branch.audit.travel',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
    'inventory.stock.read',
  ],
  MFG_FIELD_REP: [
    'manufacture.read',
    'manufacture.field.desk',
    'manufacture.field.cash.handover',
    'manufacture.sales.read',
    'manufacture.sales.create',
    'manufacture.sales.collect',
    'manufacture.fleet.log',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
  ],
  MFG_SALES_EXEC: [
    'manufacture.read',
    'manufacture.field.desk',
    'manufacture.field.cash.handover',
    'manufacture.sales.read',
    'manufacture.sales.create',
    'manufacture.sales.collect',
    'manufacture.fleet.log',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
  ],
  MFG_MARKETING_EXEC: [
    'manufacture.read',
    'manufacture.field.desk',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
  ],
  MFG_GATE_WATCHMAN: ['manufacture.gate.read', 'manufacture.gate.scan'],
  MFG_HR_MANAGER: ['manufacture.read', 'manufacture.hrm.read', 'manufacture.hrm.manage'],
  MFG_UNIT_TS: ['manufacture.read', 'manufacture.manage'],
  MFG_OWNER: [
    'manufacture.read',
    'manufacture.field.cash.owner',
    'manufacture.sales.collect.approve',
    'manufacture.branch.audit.approve.owner',
  ],
};

const catalogByCode = new Map(MFG_ROLE_CATALOG.map((c) => [c.code, c]));

export function mfgCatalogRoleMeta(code: string) {
  const cat = catalogByCode.get(code);
  if (!cat) return null;
  const permissions = MFG_ROLE_LOGIN_PERMISSIONS[code];
  if (!permissions?.length) return null;
  return { name: cat.name, description: cat.description, permissions };
}
