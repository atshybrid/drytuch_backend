import { placementLabel } from './employee-placement';
import type { Employee as HrmEmployee } from './employee.types';

export type RetailBranchBrief = {
  code: string;
  name: string;
  city?: string | null;
  state?: string | null;
  locationNote?: string | null;
};

function titleCaseWords(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

export type EmployeeDeskDesignationKind =
  | 'child_company_admin'
  | 'child_depot_admin'
  | 'branch_manager'
  | 'counter_sales'
  | 'head_office'
  | 'field'
  | 'plant'
  | 'warehouse'
  | 'other';

/** Login desk type — wins over HR designation title (e.g. “Branch Manager” on a child admin). */
export function employeeDeskDesignationKind(e: HrmEmployee): EmployeeDeskDesignationKind {
  const role = (e.roleCode ?? '').toUpperCase();
  if (role === 'MFG_TRADE_DEPOT_STOCK_ADMIN') return 'child_depot_admin';
  if (e.workPlacement === 'UNIT_ADMIN' || role === 'MFG_UNIT_TS') return 'child_company_admin';
  if (role.includes('BRANCH_MANAGER')) return 'branch_manager';
  if (e.workPlacement === 'TRADE_BRANCH' && role === 'MFG_EMPLOYEE') return 'counter_sales';
  if (e.workPlacement === 'HQ_GROUP') return 'head_office';
  if (e.workPlacement === 'FIELD') return 'field';
  if (e.workPlacement === 'PLANT') return 'plant';
  if (e.workPlacement === 'WAREHOUSE') return 'warehouse';
  return 'other';
}

const KIND_LABEL: Record<EmployeeDeskDesignationKind, string> = {
  child_company_admin: 'Child admin',
  child_depot_admin: 'Child depot admin',
  branch_manager: 'Branch manager',
  counter_sales: 'Counter sales',
  head_office: 'Head office',
  field: 'Field sales',
  plant: 'Plant staff',
  warehouse: 'Warehouse staff',
  other: 'Staff',
};

/** Single clear desk label — no raw role codes like MFG_EMPLOYEE. */
export function employeeDeskDesignationLabel(e: HrmEmployee): string {
  const kind = employeeDeskDesignationKind(e);
  if (kind !== 'other') return KIND_LABEL[kind];

  const raw = (e.designationName ?? '').trim();
  const lower = raw.toLowerCase();

  if (raw) {
    if (lower.includes('child') && lower.includes('admin')) return KIND_LABEL.child_company_admin;
    if (lower.includes('unit head') || lower.includes('unit admin')) return KIND_LABEL.child_company_admin;
    if (lower.includes('trade depot') && lower.includes('stock')) return KIND_LABEL.child_depot_admin;
    if (lower.includes('branch manager')) return KIND_LABEL.branch_manager;
    if (lower.includes('counter') || lower.includes('biller')) return KIND_LABEL.counter_sales;
    if (lower.includes('sales') && (lower.includes('assistant') || lower.includes('exec'))) {
      return KIND_LABEL.counter_sales;
    }
    return titleCaseWords(raw);
  }

  return KIND_LABEL.other;
}

/** Branch display name without outlet code prefix. */
export function retailBranchDisplayName(branch: RetailBranchBrief): string {
  const name = branch.name?.trim() || '';
  const code = branch.code?.trim() || '';
  if (!name) return 'Outlet';
  if (!code || name === code) return name;
  if (name.startsWith(`${code}-`) || name.startsWith(`${code}–`) || name.startsWith(`${code}—`)) {
    const stripped = name.slice(code.length).replace(/^[-–—]\s*/, '').trim();
    if (stripped) return stripped;
  }
  if (name.startsWith(code)) {
    const stripped = name.slice(code.length).replace(/^[-–—\s]+/, '').trim();
    if (stripped.length >= 2) return stripped;
  }
  const generic = name.replace(/^[A-Z0-9][A-Z0-9-]{3,}[-–—]\s*/i, '').trim();
  return generic || name;
}

export function employeeDeskOutletLines(
  e: HrmEmployee,
  branch: RetailBranchBrief | null | undefined,
): { title: string; location: string } {
  if (branch?.name || branch?.code) {
    return {
      title: retailBranchDisplayName(branch),
      location: formatBranchLocation(branch, e),
    };
  }

  if (e.workPlacement === 'UNIT_ADMIN') {
    return {
      title: e.legalEntityName?.trim() || 'Child company',
      location: formatHqLocation(e),
    };
  }

  if (e.workPlacement === 'HQ_GROUP') {
    return { title: 'Company / HQ', location: formatHqLocation(e) };
  }

  return {
    title: placementLabel(e.workPlacement ?? undefined),
    location: formatHqLocation(e),
  };
}

function formatBranchLocation(branch: RetailBranchBrief, e: HrmEmployee): string {
  const cityState = [branch.city?.trim(), branch.state?.trim()].filter(Boolean).join(', ');
  if (cityState) return cityState;
  if (branch.locationNote?.trim()) return branch.locationNote.trim();
  if (e.workLocation?.trim()) return e.workLocation.trim();
  if (e.territory?.trim()) return e.territory.trim();
  return 'Retail outlet';
}

function formatHqLocation(e: HrmEmployee): string {
  if (e.workLocation?.trim()) return e.workLocation.trim();
  if (e.territory?.trim()) return e.territory.trim();
  if (e.legalEntityName?.trim()) return e.legalEntityName.trim();
  return placementLabel(e.workPlacement ?? undefined);
}
