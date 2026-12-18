const PERMS_KEY = 'gumasta_mfg_perms';
const LEGAL_ENTITY_KEY = 'gumasta_mfg_legal_entity_id';
const LEGAL_ENTITY_LOCKED_KEY = 'gumasta_mfg_legal_entity_locked';

/** Refresh sidebar/menu permissions from JWT (fixes stale localStorage after DB role updates). */
export function syncMfgPermissionsFromToken(accessToken: string | null | undefined) {
  if (!accessToken || typeof window === 'undefined') return;
  try {
    const payload = accessToken.split('.')[1];
    if (!payload) return;
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      permissions?: string[];
      legalEntityId?: string;
    };
    if (Array.isArray(decoded.permissions) && decoded.permissions.length) {
      setMfgPermissions(decoded.permissions);
    }
    syncMfgLegalEntityFromToken(accessToken);
  } catch {
    // ignore malformed token
  }
}

export function syncMfgLegalEntityFromToken(accessToken: string | null | undefined) {
  if (!accessToken || typeof window === 'undefined') return;
  try {
    const payload = accessToken.split('.')[1];
    if (!payload) return;
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      legalEntityId?: string;
      legalEntityScopeLocked?: boolean;
      permissions?: string[];
    };
    const perms = decoded.permissions ?? [];
    const locked =
      decoded.legalEntityScopeLocked === true
        ? true
        : decoded.legalEntityScopeLocked === false
          ? false
          : Boolean(decoded.legalEntityId) &&
            !perms.includes('*') &&
            !perms.includes('manufacture.manage');
    if (decoded.legalEntityId) {
      localStorage.setItem(LEGAL_ENTITY_KEY, decoded.legalEntityId);
    } else {
      localStorage.removeItem(LEGAL_ENTITY_KEY);
    }
    localStorage.setItem(LEGAL_ENTITY_LOCKED_KEY, locked ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getMfgLegalEntityId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return localStorage.getItem(LEGAL_ENTITY_KEY) || undefined;
}

export function getMfgRoleCodesFromToken(accessToken: string | null | undefined): string[] {
  if (!accessToken || typeof window === 'undefined') return [];
  try {
    const payload = accessToken.split('.')[1];
    if (!payload) return [];
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      roleCodes?: string[];
    };
    return Array.isArray(decoded.roleCodes) ? decoded.roleCodes.filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function isMfgLegalEntityScopeLocked(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(LEGAL_ENTITY_LOCKED_KEY) === '1';
}

export function clearMfgLegalEntityScope() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(LEGAL_ENTITY_KEY);
  localStorage.removeItem(LEGAL_ENTITY_LOCKED_KEY);
}

export function setMfgPermissions(permissions: string[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(PERMS_KEY, JSON.stringify(permissions));
}

export function getMfgPermissions(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PERMS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function clearMfgPermissions() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(PERMS_KEY);
  clearMfgLegalEntityScope();
}

export function mfgCan(permission: string, permissions = getMfgPermissions()): boolean {
  if (!permissions.length) return true;
  if (permissions.includes('*')) return true;
  return permissions.includes(permission);
}

/** Accounts / owner finance visibility — ledger, KPIs, partner credit */
export function mfgCanFinance(permissions = getMfgPermissions()) {
  return mfgCan('manufacture.ledger', permissions) || mfgCan('manufacture.reports', permissions);
}

export function mfgCanApprovePayments(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.sales.collect.approve', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

export function mfgCanApproveExpenses(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.expense.approve', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

export function mfgCanManageExpenses(permissions = getMfgPermissions()) {
  return mfgCan('manufacture.expense.manage', permissions);
}

/** Expenses page — submit (plant manager) or full accounts view */
export function mfgCanAccessExpenses(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.expense.read', permissions) ||
    mfgCan('manufacture.expense.manage', permissions) ||
    mfgCan('manufacture.branch.manage', permissions)
  );
}

/** All team expenses, category totals — not plant-manager submit-only */
export function mfgCanViewAllExpenses(permissions = getMfgPermissions()) {
  return (
    mfgCan('*', permissions) ||
    mfgCan('manufacture.expense.read', permissions) ||
    mfgCan('manufacture.expense.approve', permissions) ||
    mfgCan('manufacture.ledger', permissions) ||
    mfgCan('manufacture.reports', permissions)
  );
}

/** P&L, day book, GST/TDS, custom categories, income */
export function mfgCanViewFinanceSensitive(permissions = getMfgPermissions()) {
  return (
    mfgCan('*', permissions) ||
    mfgCan('manufacture.expense.approve', permissions) ||
    mfgCan('manufacture.ledger', permissions) ||
    mfgCan('manufacture.reports', permissions)
  );
}

export function mfgCanManageExpenseCategories(permissions = getMfgPermissions()) {
  return mfgCanApproveExpenses(permissions);
}

/** Other income & finance overview pages */
export function mfgCanAccessIncome(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.expense.read', permissions) || mfgCanFinance(permissions)
  );
}

export function mfgCanManage(permissions = getMfgPermissions()) {
  return mfgCan('manufacture.manage', permissions);
}

/** Honey GRN / receiving — matches API POST /manufacturing/honey-grns */
export function mfgCanHoneyReceive(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.grn', permissions) ||
    mfgCan('manufacture.po', permissions) ||
    mfgCan('manufacture.po.l1', permissions) ||
    mfgCan('manufacture.po.l2', permissions) ||
    mfgCan('manufacture.warehouse.receive', permissions) ||
    mfgCanManage(permissions)
  );
}

export function mfgCanGate(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.gate.read', permissions) ||
    mfgCan('manufacture.gate.scan', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

export function mfgCanScanGate(permissions = getMfgPermissions()) {
  return mfgCan('manufacture.gate.scan', permissions) || mfgCan('manufacture.manage', permissions);
}

export function mfgCanReadHrm(permissions = getMfgPermissions()) {
  if (!permissions.length) return false;
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.hrm.read') ||
    permissions.includes('manufacture.hrm.manage') ||
    permissions.includes('manufacture.manage')
  );
}

export function mfgCanManageHrm(permissions = getMfgPermissions()) {
  if (!permissions.length) return false;
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.hrm.manage') ||
    permissions.includes('manufacture.manage')
  );
}

/** Approve pending face enrollments — HR / company admin (not retail branch manager). */
export function mfgCanReviewFaceEnrollment(permissions = getMfgPermissions()) {
  if (!permissions.length) return false;
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.hrm.manage') ||
    permissions.includes('manufacture.manage')
  );
}

/** HR desk: enroll or re-enroll employee face from People table. */
export function mfgCanEnrollEmployeeFace(permissions = getMfgPermissions()) {
  return mfgCanManageHrm(permissions) || mfgCanReviewFaceEnrollment(permissions);
}

export function mfgCanSelfAttendance(permissions = getMfgPermissions()) {
  if (!permissions.length) return false;
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.hrm.attendance.self') ||
    mfgCanManageHrm(permissions)
  );
}

export function mfgCanApproveAttendance(permissions = getMfgPermissions()) {
  if (!permissions.length) return false;
  return (
    permissions.includes('*') ||
    permissions.includes('manufacture.hrm.attendance.approve') ||
    mfgCanManageHrm(permissions)
  );
}
