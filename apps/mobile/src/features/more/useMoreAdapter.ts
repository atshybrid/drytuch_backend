import { useCallback, useState } from 'react';
import type { AuthenticatedUser } from '@gumasta/types';
import { manufacturingApi } from '../../lib/api';
import type { BranchSummary } from '../../lib/branch-context';
import type { MoreRole } from './types';
import {
  mfgCanBranchAttendance,
  mfgCanBranchExpenses,
  mfgCanBranchManage,
  mfgCanBranchSales,
  mfgCanBranchStock,
  mfgCanBranchTeam,
  mfgCanLeaveApprove,
  mfgCanLeaveSelf,
} from './more-role';
import { formatInr, monthStart, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import type { Attention, MoreData, MoreGroup, MoreRow, RowId } from './types';

// Re-export role helper from separate file to keep permissions import clean
export { resolveMoreRole } from './more-role';

type AdapterInput = {
  branch: BranchSummary | null;
  user: AuthenticatedUser | null;
  permissions: string[];
  role: MoreRole;
};

function branchLabel(branch: BranchSummary | null): string {
  if (!branch) return '—';
  const slug = (branch.name ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return branch.code && slug ? `${branch.code}-${slug}` : branch.code ?? branch.name ?? '—';
}

function formatPunchTime(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return undefined;
  }
}

function badge(n: number): number | undefined {
  return n > 0 ? n : undefined;
}

function buildAttention(input: {
  approvals: number;
  lowStock: number;
  odometerPending: number;
  docsPending: number;
}): Attention[] {
  return [
    { id: 'approvals', label: 'Team approvals', count: input.approvals, target: 'team' },
    { id: 'lowStock', label: 'Low stock', count: input.lowStock, target: 'lowStock' },
    { id: 'odometer', label: 'Odometer', count: input.odometerPending, target: 'fleet' },
    { id: 'documents', label: 'Documents', count: input.docsPending, target: 'profile' },
  ].filter((a) => a.count > 0) as Attention[];
}

function buildManagerGroups(ctx: {
  present: number;
  staffTotal: number;
  late: number;
  approvals: number;
  odometerPending: number;
  lowStock: number;
  leaveSubtitle: string;
  salarySubtitle: string;
  docsPending: number;
  perms: string[];
}): MoreGroup[] {
  const groups: MoreGroup[] = [];
  const todayRows: MoreRow[] = [];
  if (mfgCanBranchAttendance(ctx.perms) || mfgCanBranchTeam(ctx.perms)) {
    todayRows.push({
      id: 'attendance',
      title: 'Attendance',
      subtitle: `${ctx.present} of ${ctx.staffTotal} present · ${ctx.late} late`,
    });
  }
  if (mfgCanBranchTeam(ctx.perms)) {
    todayRows.push({
      id: 'team',
      title: 'Team',
      subtitle: `${ctx.staffTotal} staff · ${ctx.approvals} approvals waiting`,
      badge: badge(ctx.approvals),
    });
  }
  todayRows.push({
    id: 'fleet',
    title: 'Fleet & odometer',
    subtitle: ctx.odometerPending
      ? `${ctx.odometerPending} vehicle needs end reading`
      : 'All readings logged',
    badge: ctx.odometerPending > 0 ? 'dot' : undefined,
  });
  if (todayRows.length) groups.push({ title: 'Today at the branch', rows: todayRows });

  const stockRows: MoreRow[] = [];
  stockRows.push({ id: 'reports', title: 'Reports', subtitle: 'Sales, items & stock' });
  if (mfgCanBranchSales(ctx.perms) || mfgCanBranchManage(ctx.perms)) {
    stockRows.push({
      id: 'saleReturns',
      title: 'Sale returns',
      subtitle: 'Pending refunds · approve or reject',
    });
  }
  if (mfgCanBranchStock(ctx.perms)) {
    stockRows.push({
      id: 'lowStock',
      title: 'Low stock',
      subtitle: `${ctx.lowStock} items below reorder level`,
      badge: badge(ctx.lowStock),
    });
  }
  groups.push({ title: 'Stock & reports', rows: stockRows });

  const meRows: MoreRow[] = [];
  if (mfgCanLeaveSelf(ctx.perms)) {
    meRows.push({ id: 'leave', title: 'My leave', subtitle: ctx.leaveSubtitle });
  }
  if (mfgCanLeaveApprove(ctx.perms)) {
    meRows.push({
      id: 'teamLeave',
      title: 'Team leave',
      subtitle: 'Approve branch requests',
    });
  }
  meRows.push({ id: 'salary', title: 'Salary & incentives', subtitle: ctx.salarySubtitle });
  meRows.push({
    id: 'profile',
    title: 'My profile',
    subtitle: ctx.docsPending ? `${ctx.docsPending} documents pending` : 'All documents on file',
    badge: badge(ctx.docsPending),
  });
  groups.push({ title: 'Me', rows: meRows });

  groups.push({
    title: 'Device',
    rows: [{ id: 'printer', title: 'Printer', subtitle: 'Thermal receipt setup' }],
  });
  return groups;
}

function buildBillerGroups(ctx: {
  attSubtitle: string;
  leaveSubtitle: string;
  salarySubtitle: string;
  docsPending: number;
  showFace: boolean;
  faceSubtitle: string;
  showFieldVisits: boolean;
  perms: string[];
}): MoreGroup[] {
  const groups: MoreGroup[] = [];
  const today: MoreRow[] = [
    {
      id: 'attendance',
      title: 'Attendance',
      subtitle: ctx.attSubtitle,
    },
    {
      id: 'sales',
      title: 'Sales list',
      subtitle: 'Last 7 days · invoices',
    },
  ];
  groups.push({ title: 'Today', rows: today });

  const me: MoreRow[] = [];
  if (mfgCanLeaveSelf(ctx.perms)) {
    me.push({ id: 'leave', title: 'My leave', subtitle: ctx.leaveSubtitle });
  }
  me.push({ id: 'salary', title: 'Salary & incentives', subtitle: ctx.salarySubtitle });
  me.push({
    id: 'profile',
    title: 'My profile',
    subtitle: ctx.docsPending ? `${ctx.docsPending} documents pending` : 'All documents on file',
    badge: badge(ctx.docsPending),
  });
  if (mfgCanBranchExpenses(ctx.perms)) {
    me.push({ id: 'expenses', title: 'My expenses', subtitle: '3-step approval' });
  }
  if (ctx.showFace) {
    me.push({ id: 'faceEnroll', title: 'Enroll my face', subtitle: ctx.faceSubtitle });
  }
  if (ctx.showFieldVisits) {
    me.push({ id: 'fieldVisits', title: 'Shop visits', subtitle: 'Marketing & field · GPS + face' });
  }
  groups.push({ title: 'Me', rows: me });

  groups.push({
    title: 'Device',
    rows: [{ id: 'printer', title: 'Printer', subtitle: 'Thermal receipt setup' }],
  });
  return groups;
}

function buildOwnerGroups(ctx: {
  leaveSubtitle: string;
  salarySubtitle: string;
  docsPending: number;
  perms: string[];
}): MoreGroup[] {
  const groups: MoreGroup[] = [];
  groups.push({
    title: 'Company',
    rows: [
      { id: 'gumasta', title: 'Gumasta AI', subtitle: 'Telugu / English · sales, GST, PDF' },
      { id: 'reports', title: 'Reports hub', subtitle: 'Analytics, item-wise, day book' },
      { id: 'ownerSales', title: 'Sales report', subtitle: 'All branches · cash UPI card' },
      { id: 'ownerExpenses', title: 'Expense report', subtitle: 'Approve across outlets' },
      { id: 'ownerStock', title: 'Stock requests', subtitle: 'Plant dispatch approvals' },
      { id: 'ownerIcPo', title: 'Factory POs', subtitle: 'Inter-company orders' },
      { id: 'saleReturns', title: 'Sale returns', subtitle: 'Pending refunds' },
      { id: 'teamLeave', title: 'Leave approvals', subtitle: 'Branch team requests' },
    ],
  });
  const me: MoreRow[] = [];
  if (mfgCanLeaveSelf(ctx.perms)) me.push({ id: 'leave', title: 'My leave', subtitle: ctx.leaveSubtitle });
  me.push({ id: 'salary', title: 'Salary & incentives', subtitle: ctx.salarySubtitle });
  me.push({
    id: 'profile',
    title: 'My profile',
    subtitle: ctx.docsPending ? `${ctx.docsPending} documents pending` : 'All documents on file',
    badge: badge(ctx.docsPending),
  });
  groups.push({ title: 'Me', rows: me });
  groups.push({
    title: 'Device',
    rows: [{ id: 'printer', title: 'Printer', subtitle: 'Receipt printer setup' }],
  });
  return groups;
}

function buildStaffGroups(ctx: {
  leaveSubtitle: string;
  salarySubtitle: string;
  docsPending: number;
  lowStock: number;
  perms: string[];
}): MoreGroup[] {
  const groups: MoreGroup[] = [];
  const rows: MoreRow[] = [];
  if (mfgCanBranchAttendance(ctx.perms)) {
    rows.push({ id: 'attendance', title: 'Attendance', subtitle: 'Punches & desk' });
  }
  if (mfgCanBranchStock(ctx.perms)) {
    rows.push({
      id: 'lowStock',
      title: 'Low stock',
      subtitle: `${ctx.lowStock} items below reorder level`,
      badge: badge(ctx.lowStock),
    });
  }
  rows.push({ id: 'reports', title: 'Reports', subtitle: 'Sales, items & stock' });
  if (rows.length) groups.push({ title: 'Branch', rows });

  const me: MoreRow[] = [];
  if (mfgCanLeaveSelf(ctx.perms)) me.push({ id: 'leave', title: 'My leave', subtitle: ctx.leaveSubtitle });
  me.push({ id: 'salary', title: 'Salary & incentives', subtitle: ctx.salarySubtitle });
  me.push({
    id: 'profile',
    title: 'My profile',
    subtitle: ctx.docsPending ? `${ctx.docsPending} documents pending` : 'All documents on file',
    badge: badge(ctx.docsPending),
  });
  groups.push({ title: 'Me', rows: me });
  groups.push({
    title: 'Device',
    rows: [{ id: 'printer', title: 'Printer', subtitle: 'Thermal receipt setup' }],
  });
  return groups;
}

export function useMoreAdapter({ branch, user, permissions, role }: AdapterInput) {
  const [data, setData] = useState<MoreData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!branch?.id) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const workDate = todayIso();
      const from = monthStart();
      const to = workDate;
      const branchId = branch.id;

      const [
        meRes,
        compRes,
        leaveBalRes,
        counterRes,
        stockRes,
        pendingRes,
        deskRes,
        fleetRes,
      ] = await Promise.all([
        manufacturingApi.hrmMyEmployee().catch(() => null),
        manufacturingApi.hrmMyCompensation(from, to).catch(() => null),
        manufacturingApi.hrmMyLeaveBalances().catch(() => null),
        manufacturingApi.branchCounterToday(branchId).catch(() => null),
        mfgCanBranchStock(permissions)
          ? manufacturingApi.branchStock(branchId).catch(() => null)
          : Promise.resolve(null),
        role === 'manager'
          ? manufacturingApi.branchCounterPendingSettlements(branchId).catch(() => null)
          : Promise.resolve(null),
        role === 'manager'
          ? manufacturingApi.branchAttendanceDesk(branchId, workDate).catch(() => null)
          : Promise.resolve(null),
        role === 'manager'
          ? manufacturingApi.fleetDashboard(branchId, workDate).catch(() => null)
          : Promise.resolve(null),
      ]);

      const meRaw = meRes?.data != null ? unwrapData<{ employee?: Record<string, unknown> }>(meRes.data) : null;
      const emp = meRaw?.employee;
      const checklist = (emp?.documentChecklist as Array<{ status?: string }>) ?? [];
      const docsPending = checklist.filter((c) => c.status === 'missing' || c.status === 'expired').length;

      let salaryEstimate = 0;
      if (compRes?.data) {
        const comp = unwrapData<{ summary?: { netPay?: number }; payroll?: { netPay?: number } }>(compRes.data);
        const net = comp.summary?.netPay ?? comp.payroll?.netPay;
        if (typeof net === 'number') salaryEstimate = net;
      }
      const salarySubtitle =
        salaryEstimate > 0
          ? `Est. ${formatInr(salaryEstimate)} this month`
          : 'Payslips & incentives';

      const balances = leaveBalRes?.data
        ? unwrapData<{
            balances?: Array<{ remaining?: number; leaveType?: { code?: string } }>;
          }>(leaveBalRes.data).balances ?? []
        : [];
      const leaveSubtitle =
        balances.length > 0
          ? balances
              .slice(0, 3)
              .map((b) => `${b.leaveType?.code ?? 'LV'} ${Math.round(Number(b.remaining ?? 0))}`)
              .join(' · ') + ' days left'
          : 'Balances & apply';

      let billsToday = 0;
      let cashIn = 0;
      let onDutySince: string | undefined;
      if (counterRes?.data) {
        const c = unwrapData<{
          shiftTotals?: { billCount?: number; cashSales?: number };
          session?: { openedAt?: string };
        }>(counterRes.data);
        billsToday = Number(c.shiftTotals?.billCount ?? 0);
        cashIn = Number(c.shiftTotals?.cashSales ?? 0);
        onDutySince = formatPunchTime(c.session?.openedAt);
      }

      let lowStock = 0;
      if (stockRes?.data) {
        const st = unwrapData<{ summary?: { lowSkuCount?: number } }>(stockRes.data);
        lowStock = Number(st.summary?.lowSkuCount ?? 0);
      }

      let approvals = 0;
      if (pendingRes?.data) {
        const p = unwrapData<{ pendingCount?: number; settlements?: unknown[] }>(pendingRes.data);
        approvals = Number(p.pendingCount ?? p.settlements?.length ?? 0);
      }

      let present = 0;
      let staffTotal = 0;
      let late = 0;
      if (deskRes?.data) {
        const d = unwrapData<{
          summary?: { total?: number; present?: number };
          rows?: Array<{ status?: string; checkInAt?: string }>;
        }>(deskRes.data);
        staffTotal = Number(d.summary?.total ?? d.rows?.length ?? 0);
        present = Number(d.summary?.present ?? 0);
        late = (d.rows ?? []).filter((r) => r.status === 'present' && !r.checkInAt).length;
      }

      let odometerPending = 0;
      if (fleetRes?.data) {
        const f = unwrapData<{
          vehicles?: Array<{ dayStart?: { odometerKm?: number } | null; dayEnd?: { odometerKm?: number } | null }>;
        }>(fleetRes.data);
        odometerPending = (f.vehicles ?? []).filter((v) => v.dayStart && !v.dayEnd).length;
      }

      const attMonth = emp?.attendanceMonth as { fullDays?: number } | undefined;
      const presentLabel =
        role === 'manager'
          ? `${present}/${staffTotal || '—'}`
          : attMonth?.fullDays != null
            ? `${attMonth.fullDays}/1`
            : onDutySince
              ? '1/1'
              : '0/1';

      if (role === 'biller' && !onDutySince && emp) {
        try {
          const empId = String(emp.id ?? '');
          const punchRes = await manufacturingApi.hrmAttendancePunches(workDate, workDate, empId);
          const punches = unwrapData<{ punches?: Array<{ punchType: string; punchedAt: string }> }>(
            punchRes.data,
          ).punches ?? [];
          const inP = punches.find((p) => p.punchType === 'CHECK_IN');
          onDutySince = formatPunchTime(inP?.punchedAt);
        } catch {
          /* optional */
        }
      }

      const designation = String(emp?.designationName ?? emp?.branchStaffRole ?? 'Branch staff').replace(
        /_/g,
        ' ',
      );
      const name = String(user?.fullName ?? user?.firstName ?? emp?.fullName ?? 'Branch user');

      const faceReady = String(emp?.faceEnrollmentStatus ?? '') === 'ACTIVE';
      const facePending = Boolean(emp?.pendingFaceEnrollmentId);
      const showFace = Boolean(emp?.id) && !faceReady;
      const faceSubtitle = facePending ? 'Waiting for manager' : 'Camera · manager approves';

      const isField =
        String(emp?.branchStaffRole ?? '').includes('FIELD') ||
        String(emp?.departmentName ?? '').toLowerCase().includes('field');

      const groups =
        role === 'owner'
          ? buildOwnerGroups({
              leaveSubtitle,
              salarySubtitle,
              docsPending,
              perms: permissions,
            })
          : role === 'manager'
          ? buildManagerGroups({
              present,
              staffTotal,
              late,
              approvals,
              odometerPending,
              lowStock,
              leaveSubtitle,
              salarySubtitle,
              docsPending,
              perms: permissions,
            })
          : role === 'biller'
            ? buildBillerGroups({
                attSubtitle: onDutySince ? `Checked in · ${onDutySince}` : 'GPS check-in at branch',
                leaveSubtitle,
                salarySubtitle,
                docsPending,
                showFace,
                faceSubtitle,
                showFieldVisits: isField,
                perms: permissions,
              })
            : buildStaffGroups({
                leaveSubtitle,
                salarySubtitle,
                docsPending,
                lowStock,
                perms: permissions,
              });

      const attention = buildAttention({
        approvals: role === 'manager' || role === 'owner' ? approvals : 0,
        lowStock: mfgCanBranchStock(permissions) || role === 'owner' ? lowStock : 0,
        odometerPending: role === 'manager' ? odometerPending : 0,
        docsPending,
      });

      setData({
        user: {
          name,
          role: designation,
          branchLabel: branchLabel(branch),
          city: branch.city ?? '',
          onDutySince,
        },
        today: { present: presentLabel, billsToday, cashIn },
        attention,
        groups,
        appVersion: `v${require('../../../package.json').version}`,
      });
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [branch, permissions, role, user]);

  return { data, loading, load };
}
