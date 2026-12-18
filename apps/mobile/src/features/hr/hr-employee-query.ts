export type HrWorkforceScope = '' | 'branch' | 'company';

/** HR People — same query params as web HRM desk (legal entity, placement, outlet scope). */
export function hrEmployeesListQuery(opts?: {
  activeOnly?: boolean;
  retailBranchId?: string;
  workforceScope?: HrWorkforceScope;
  legalEntityId?: string;
  workPlacement?: string;
}): Record<string, unknown> {
  const activeOnly = opts?.activeOnly ?? true;
  const q: Record<string, unknown> = { activeOnly };

  const scope = opts?.workforceScope ?? '';
  if (scope === 'branch' || scope === 'company') q.workforceScope = scope;

  if (opts?.legalEntityId?.trim()) q.legalEntityId = opts.legalEntityId.trim();
  if (opts?.workPlacement?.trim()) q.workPlacement = opts.workPlacement.trim();

  if (opts?.retailBranchId?.trim()) {
    q.retailBranchId = opts.retailBranchId.trim();
    if (!q.workforceScope) q.workforceScope = 'branch';
  }

  return q;
}
