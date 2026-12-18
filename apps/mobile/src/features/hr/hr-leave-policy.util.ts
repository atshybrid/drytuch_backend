export type LeavePolicyLine = {
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  annualDays: number;
};

export type LeavePolicyItem = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  isActive: boolean;
  lines: LeavePolicyLine[];
  roleRules: { roleCode: string }[];
};

export type LeaveTypeItem = {
  id: string;
  code: string;
  name: string;
  annualDays?: number;
};

export type HrmRoleItem = {
  code: string;
  name: string;
};

export function parseLeavePolicies(raw: Array<Record<string, unknown>> | undefined): LeavePolicyItem[] {
  if (!raw?.length) return [];
  return raw.map((p) => ({
    id: String(p.id),
    code: String(p.code ?? ''),
    name: String(p.name ?? p.code ?? 'Policy'),
    description: p.description != null ? String(p.description) : null,
    isDefault: Boolean(p.isDefault),
    isActive: p.isActive !== false,
    lines: Array.isArray(p.lines)
      ? (p.lines as Array<Record<string, unknown>>).map((l) => ({
          leaveTypeId: String(l.leaveTypeId),
          leaveTypeCode: String(l.leaveTypeCode ?? ''),
          leaveTypeName: String(l.leaveTypeName ?? l.leaveTypeCode ?? 'Leave'),
          annualDays: Number(l.annualDays ?? 0),
        }))
      : [],
    roleRules: Array.isArray(p.roleRules)
      ? (p.roleRules as Array<Record<string, unknown>>).map((r) => ({
          roleCode: String(r.roleCode),
        }))
      : [],
  }));
}

export function policyLinesSummary(lines: LeavePolicyLine[]): string {
  if (!lines.length) return 'No leave days set';
  return lines
    .filter((l) => l.annualDays > 0)
    .map((l) => `${l.leaveTypeCode || l.leaveTypeName} ${l.annualDays}d`)
    .join(' · ') || 'All types at 0 days';
}

export function policySearchHaystack(p: LeavePolicyItem): string {
  const roles = p.roleRules.map((r) => r.roleCode).join(' ');
  const lines = p.lines.map((l) => `${l.leaveTypeCode} ${l.leaveTypeName} ${l.annualDays}`).join(' ');
  return `${p.code} ${p.name} ${p.description ?? ''} ${roles} ${lines}`.toLowerCase();
}

export function roleDisplayCode(roleCode: string): string {
  return roleCode.startsWith('MFG_') ? roleCode.slice(4) : roleCode;
}
