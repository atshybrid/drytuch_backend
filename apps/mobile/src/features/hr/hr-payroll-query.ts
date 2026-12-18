import type { HrWorkforceScope } from './hr-employee-query';

export type HrPayrollScopeState = {
  workforceScope: HrWorkforceScope;
  legalEntityId: string;
  workPlacement: string;
  retailBranchId: string;
};

export function hrPayrollApiFilters(scope: HrPayrollScopeState): {
  legalEntityId?: string;
  retailBranchId?: string;
  workPlacement?: string;
  workforceScope?: 'branch' | 'company';
} {
  const out: {
    legalEntityId?: string;
    retailBranchId?: string;
    workPlacement?: string;
    workforceScope?: 'branch' | 'company';
  } = {};
  const ws = scope.workforceScope;
  if (ws === 'branch' || ws === 'company') out.workforceScope = ws;
  if (scope.legalEntityId.trim()) out.legalEntityId = scope.legalEntityId.trim();
  if (scope.retailBranchId.trim()) {
    out.retailBranchId = scope.retailBranchId.trim();
    if (!out.workforceScope) out.workforceScope = 'branch';
  }
  if (scope.workPlacement.trim()) out.workPlacement = scope.workPlacement.trim();
  return out;
}

export function hrPayrollScopeLabel(scope: HrPayrollScopeState): string {
  const parts: string[] = [];
  if (scope.workforceScope === 'branch') parts.push('Outlets');
  if (scope.workforceScope === 'company') parts.push('HQ / plant');
  if (scope.workPlacement === 'PLANT') parts.push('Factory');
  if (scope.workPlacement === 'UNIT_ADMIN') parts.push('Child co.');
  if (scope.workPlacement === 'TRADE_BRANCH') parts.push('Shop staff');
  if (scope.retailBranchId) parts.push('Branch');
  if (scope.legalEntityId) parts.push('Company');
  return parts.length ? parts.join(' · ') : 'All staff';
}
