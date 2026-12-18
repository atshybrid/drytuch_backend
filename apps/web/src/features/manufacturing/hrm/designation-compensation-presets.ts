import { defaultsFromDesignationLabel } from './designation-role-presets';

export type DesignationCompensationProfile = {
  incentive: string;
  ot: string;
  leave: string;
  wageType?: 'MONTHLY' | 'DAILY' | 'HOURLY';
  wageHint?: string;
  setupLinks: Array<{ label: string; href: string }>;
};

function branchIncentiveHref(branchId?: string) {
  if (branchId) return `/manufacturing/branches/${branchId}/incentives`;
  return '/manufacturing/hrm/incentives';
}

/** Plain-language pay package by designation — links to where rules are configured. */
export function compensationFromDesignation(
  designationLabel: string,
  departmentLabel?: string,
  opts?: { retailBranchId?: string; workPlacement?: string },
): DesignationCompensationProfile {
  const t = `${departmentLabel ?? ''} ${designationLabel}`.toLowerCase();
  const role = defaultsFromDesignationLabel(designationLabel, departmentLabel);
  const branchId = opts?.retailBranchId;
  const placement = opts?.workPlacement ?? role?.workPlacement;

  const baseLeave = {
    leave: 'CL 12 · SL 6 days/year (init on save) · EL per company policy',
    setupLinks: [
      { label: 'Leave types & balances', href: '/manufacturing/hrm?tab=leave' },
      { label: 'Payroll preview', href: '/manufacturing/hrm/payroll' },
    ],
  };

  if (t.includes('branch manager')) {
    return {
      incentive: 'Outlet sales + team incentive (month-end run → payroll)',
      ot: 'Approved extra hours · added in payroll run',
      wageType: 'MONTHLY',
      wageHint: 'Typical: monthly salary + branch incentive',
      ...baseLeave,
      setupLinks: [
        { label: 'Outlet incentive rules', href: branchIncentiveHref(branchId) },
        ...baseLeave.setupLinks,
      ],
    };
  }
  if (t.includes('counter') || t.includes('biller') || (t.includes('sales') && t.includes('assistant'))) {
    return {
      incentive: 'Counter sales incentive (item + target rules at outlet)',
      ot: 'Shift extension OT · half/full day from attendance hours',
      wageType: 'DAILY',
      wageHint: 'Daily wage common · monthly also supported',
      ...baseLeave,
      setupLinks: [
        { label: 'Outlet incentives', href: branchIncentiveHref(branchId) },
        { label: 'Outlet attendance (OT hours)', href: '/manufacturing/hrm/settings' },
        ...baseLeave.setupLinks,
      ],
    };
  }
  if (t.includes('marketing') || t.includes('field sales') || t.includes('area supervisor')) {
    return {
      incentive: 'Field / visit targets · optional outlet bonus',
      ot: 'On-duty visits · GPS punch (no branch geofence)',
      wageType: 'MONTHLY',
      wageHint: 'Fixed + field allowance',
      leave: 'CL 12 · SL 6 · tour leave as per policy',
      setupLinks: [
        { label: 'Field shops & GPS', href: '/manufacturing/hrm/settings' },
        { label: 'Incentives guide', href: '/manufacturing/hrm/incentives' },
        ...baseLeave.setupLinks,
      ],
    };
  }
  if (t.includes('hr')) {
    return {
      incentive: 'Not on sales incentive · performance bonus in payroll if any',
      ot: 'Rare · monthly payroll only',
      wageType: 'MONTHLY',
      wageHint: 'Monthly salary',
      ...baseLeave,
      setupLinks: baseLeave.setupLinks,
    };
  }
  if (t.includes('account')) {
    return {
      incentive: 'No counter incentive',
      ot: 'Month-end closing OT by approval',
      wageType: 'MONTHLY',
      ...baseLeave,
      setupLinks: baseLeave.setupLinks,
    };
  }
  if (t.includes('plant') || t.includes('production') || t.includes('store keeper') || t.includes('qc')) {
    return {
      incentive: 'Production / plant bonus (manual in payroll if used)',
      ot: 'Shift OT after plant hours · attendance at factory GPS',
      wageType: placement === 'PLANT' ? 'DAILY' : 'MONTHLY',
      ...baseLeave,
      setupLinks: [
        { label: 'Factory GPS', href: '/manufacturing/hrm/settings' },
        ...baseLeave.setupLinks,
      ],
    };
  }

  return {
    incentive: placement === 'TRADE_BRANCH' ? 'Set rules at retail outlet' : 'Manual in payroll if needed',
    ot: 'From attendance + branch/plant work hours',
    wageType: 'MONTHLY',
    wageHint: 'Set salary or daily rate below',
    ...baseLeave,
    setupLinks: [
      ...(placement === 'TRADE_BRANCH'
        ? [{ label: 'Outlet incentives', href: branchIncentiveHref(branchId) }]
        : []),
      ...baseLeave.setupLinks,
    ],
  };
}

export function formatRoleCode(code?: string | null) {
  if (!code) return 'No app login';
  return code.replace(/^MFG_/, '').replace(/_/g, ' ');
}

/** One line for review cards — avoids "HR MANAGER · Branch Manager" when designation is stale. */
export function formatEmployeeRoleDisplay(roleCode?: string | null, designationLabel?: string): string {
  const role = formatRoleCode(roleCode);
  const desig = (designationLabel ?? '').trim();
  if (!desig) return role;
  const dl = desig.toLowerCase();
  const rl = role.toLowerCase();
  if (roleCode === 'MFG_HR_MANAGER' && dl.includes('branch') && !dl.includes('hr')) return role;
  if (roleCode === 'MFG_BRANCH_MANAGER' && dl.includes('branch')) return desig;
  if (dl.includes('hr') && rl.includes('hr')) return desig;
  if (dl.includes('account') && rl.includes('account')) return desig;
  if (rl.replace(/\s/g, '') === dl.replace(/\s/g, '')) return desig;
  return `${role} · ${desig}`;
}
