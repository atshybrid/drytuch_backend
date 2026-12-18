import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { EmptyState, FormSheet, Row, toast } from '../ui';
import { inr } from '../hrRules';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { monthStart, todayIso } from '../../../lib/format';
import { HrShell, hrTabFabScrollExtra, hrTabScrollPaddingBottom } from '../HrShell';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { navigateHrStack } from '../nav';
import { B } from '../theme';
import { hrEmployeesListQuery, type HrWorkforceScope } from '../hr-employee-query';
import { hrPayrollApiFilters, hrPayrollScopeLabel } from '../hr-payroll-query';
import { getUserPermissions, mfgCan, mfgIsManufacturingOwner } from '../../../lib/branch-permissions';
import { useHrPeopleFilterOptions } from '../hooks/useHrPeopleFilterOptions';
import {
  countPeopleSheetFilters,
  HrPeopleAppliedFilters,
  HrPeopleFiltersSheet,
  type HrPeopleFilterState,
} from '../ui/hr-people-screen-ui';
import {
  HrPayrollAppBar,
  HrPayrollFab,
  HrPayrollKpiStrip,
  HrPayrollPreRunBanner,
  HrPayrollQuickAddRow,
  HrPayrollRunCard,
  HrPayrollScopeStrip,
  HrPayrollTabStrip,
  HrPayslipSheet,
  RowGroup,
  type HrPayrollTab,
  type PayslipDetail,
} from '../ui/hr-payroll-screen-ui';

type RunRow = { id: string; label: string; status: string; net?: number };

type PayslipRow = {
  lineId: string;
  runId: string;
  periodLabel: string;
  employeeName: string;
  employeeCode: string;
  net: number;
  status: string;
};

function matchesSearch(q: string, ...parts: (string | undefined)[]): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return parts.some((p) => (p ?? '').toLowerCase().includes(s));
}

function periodLabel(from: string, to: string): string {
  if (!from && !to) return 'Payroll';
  if (from.slice(0, 7) === to.slice(0, 7)) return from.slice(0, 7);
  return `${from} → ${to}`;
}

export function HrPayrollTabScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const companyLocked =
    Boolean(user?.legalEntityId) &&
    !mfgIsManufacturingOwner(permissions) &&
    !mfgCan('manufacture.hrm.manage', permissions);
  const lockedCompanyId = companyLocked ? String(user?.legalEntityId) : '';
  const { companies, branches } = useHrPeopleFilterOptions();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<HrPayrollTab>('runs');
  const baseScrollBottom = hrTabScrollPaddingBottom(insets.bottom);
  const scrollBottom = baseScrollBottom + (canEdit && tab === 'runs' ? hrTabFabScrollExtra() : 0);
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [workforceScope, setWorkforceScope] = useState<HrWorkforceScope>('');
  const [legalEntityId, setLegalEntityId] = useState(lockedCompanyId);
  const [workPlacement, setWorkPlacement] = useState('');
  const [retailBranchId, setRetailBranchId] = useState('');
  const payrollScope = useMemo(
    () => ({ workforceScope, legalEntityId, workPlacement, retailBranchId }),
    [workforceScope, legalEntityId, workPlacement, retailBranchId],
  );
  const payrollApiFilters = useMemo(() => hrPayrollApiFilters(payrollScope), [payrollScope]);
  const filterState: HrPeopleFilterState = useMemo(
    () => ({
      workforceScope,
      legalEntityId,
      workPlacement,
      retailBranchId,
      includeInactive: false,
    }),
    [workforceScope, legalEntityId, workPlacement, retailBranchId],
  );
  const filterBadge = countPeopleSheetFilters(filterState);
  const scopeCaption = useMemo(() => hrPayrollScopeLabel(payrollScope), [payrollScope]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [payslips, setPayslips] = useState<PayslipRow[]>([]);
  const [advances, setAdvances] = useState<Array<Record<string, unknown>>>([]);
  const [deductions, setDeductions] = useState<Array<Record<string, unknown>>>([]);
  const [preRun, setPreRun] = useState<{ face: number; flags: number; corrections: number } | null>(null);
  const [previewNet, setPreviewNet] = useState<number | undefined>();
  const [previewHeadcount, setPreviewHeadcount] = useState<number | undefined>();
  const [createOpen, setCreateOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [advanceEmployees, setAdvanceEmployees] = useState<Array<{ value: string; label: string }>>([]);
  const [deductionOpen, setDeductionOpen] = useState(false);
  const [deductionEmployees, setDeductionEmployees] = useState<Array<{ value: string; label: string }>>([]);
  const [payslipDetail, setPayslipDetail] = useState<PayslipDetail | null>(null);
  const [payslipRunId, setPayslipRunId] = useState<string | null>(null);
  const [payslipSheetOpen, setPayslipSheetOpen] = useState(false);

  const loadPayslipsFromRuns = useCallback(async (runList: RunRow[]) => {
    const eligible = runList.filter((r) => r.status === 'APPROVED' || r.status === 'PAID').slice(0, 10);
    if (!eligible.length) {
      setPayslips([]);
      return;
    }
    const rows: PayslipRow[] = [];
    await Promise.all(
      eligible.map(async (r) => {
        try {
          const res = await manufacturingApi.hrmPayrollRun(r.id);
          const run = unwrapData<{ run?: Record<string, unknown> }>(res.data)?.run;
          const from = String(run?.periodFrom ?? '').slice(0, 10);
          const to = String(run?.periodTo ?? '').slice(0, 10);
          const plabel = periodLabel(from, to);
          const status = String(run?.status ?? r.status);
          const lines = (run?.lines as Array<Record<string, unknown>>) ?? [];
          for (const l of lines) {
            const emp = l.employee as { fullName?: string; employeeCode?: string } | undefined;
            rows.push({
              lineId: String(l.id),
              runId: r.id,
              periodLabel: plabel,
              employeeName: String(emp?.fullName ?? 'Employee'),
              employeeCode: String(emp?.employeeCode ?? ''),
              net: Number(l.netPay ?? 0),
              status,
            });
          }
        } catch {
          /* skip run */
        }
      }),
    );
    rows.sort((a, b) => b.periodLabel.localeCompare(a.periodLabel));
    setPayslips(rows);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const from = monthStart();
      const to = todayIso();
      const [runRes, advRes, dedRes, faceRes, flagRes, corrRes, previewRes] = await Promise.all([
        manufacturingApi.hrmPayrollRuns(),
        manufacturingApi.hrmAdvances().catch(() => null),
        manufacturingApi.hrmDeductions().catch(() => null),
        manufacturingApi.hrmPendingFaceEnrollments().catch(() => null),
        manufacturingApi.hrmAttendanceFlags(false).catch(() => null),
        manufacturingApi.hrmAttendanceCorrections('PENDING').catch(() => null),
        manufacturingApi.hrmPayrollPreview(from, to, payrollApiFilters).catch(() => null),
      ]);
      const data = unwrapData<{ runs?: Array<Record<string, unknown>> }>(runRes.data);
      const mapped: RunRow[] = (data.runs ?? []).map((r) => {
        const pFrom = String(r.periodFrom ?? r.from ?? '').slice(0, 10);
        const pTo = String(r.periodTo ?? r.to ?? '').slice(0, 10);
        return {
          id: String(r.id),
          label: periodLabel(pFrom, pTo),
          status: String(r.status ?? 'DRAFT'),
          net: r.totalNet != null ? Number(r.totalNet) : undefined,
        };
      });
      setRuns(mapped);
      setAdvances(unwrapData<{ advances?: Array<Record<string, unknown>> }>(advRes?.data)?.advances ?? []);
      setDeductions(unwrapData<{ deductions?: Array<Record<string, unknown>> }>(dedRes?.data)?.deductions ?? []);
      setPreRun({
        face: unwrapData<{ enrollments?: unknown[] }>(faceRes?.data)?.enrollments?.length ?? 0,
        flags: unwrapData<{ flags?: unknown[] }>(flagRes?.data)?.flags?.length ?? 0,
        corrections: unwrapData<{ corrections?: unknown[] }>(corrRes?.data)?.corrections?.length ?? 0,
      });
      const preview = unwrapData<{ totalNet?: number; lines?: unknown[] }>(previewRes?.data);
      setPreviewNet(preview?.totalNet != null ? Number(preview.totalNet) : undefined);
      setPreviewHeadcount(Array.isArray(preview?.lines) ? preview.lines.length : undefined);
      void loadPayslipsFromRuns(mapped);
    } catch {
      setRuns([]);
      setPayslips([]);
    } finally {
      setLoading(false);
    }
  }, [loadPayslipsFromRuns, payrollApiFilters]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const tabCounts = useMemo(
    (): Record<HrPayrollTab, number> => ({
      runs: runs.length,
      payslips: payslips.length,
      advances: advances.filter((a) => String(a.status ?? 'OPEN') === 'OPEN').length,
      deductions: deductions.length,
    }),
    [runs.length, payslips.length, advances, deductions.length],
  );

  const draftRuns = useMemo(() => runs.filter((r) => r.status === 'DRAFT').length, [runs]);
  const openAdvances = tabCounts.advances;

  const searchPlaceholder = useMemo(() => {
    if (tab === 'payslips') return 'Search payslip, name, code…';
    if (tab === 'advances') return 'Search advances…';
    if (tab === 'deductions') return 'Search deductions…';
    return 'Search payroll runs…';
  }, [tab]);

  const filteredRuns = useMemo(
    () => runs.filter((r) => matchesSearch(search, r.label, r.status)),
    [runs, search],
  );
  const filteredPayslips = useMemo(
    () =>
      payslips.filter((p) =>
        matchesSearch(search, p.employeeName, p.employeeCode, p.periodLabel),
      ),
    [payslips, search],
  );
  const filteredAdvances = useMemo(
    () =>
      advances.filter((a) =>
        matchesSearch(
          search,
          String((a.employee as { fullName?: string })?.fullName ?? ''),
          String(a.status ?? ''),
        ),
      ),
    [advances, search],
  );
  const filteredDeductions = useMemo(
    () =>
      deductions.filter((d) =>
        matchesSearch(
          search,
          String((d.employee as { fullName?: string })?.fullName ?? ''),
          String(d.reason ?? ''),
        ),
      ),
    [deductions, search],
  );

  const openPayslip = async (row: PayslipRow) => {
    try {
      const res = await manufacturingApi.hrmPayrollRun(row.runId);
      const run = unwrapData<{ run?: Record<string, unknown> }>(res.data)?.run;
      const lines = (run?.lines as Array<Record<string, unknown>>) ?? [];
      const line = lines.find((l) => String(l.id) === row.lineId);
      if (!line) return;
      const emp = line.employee as { fullName?: string; employeeCode?: string } | undefined;
      setPayslipDetail({
        employeeName: String(emp?.fullName ?? row.employeeName),
        employeeCode: String(emp?.employeeCode ?? row.employeeCode),
        periodLabel: row.periodLabel,
        status: row.status,
        daysPresent: line.daysPresent != null ? Number(line.daysPresent) : undefined,
        baseAmount: line.baseAmount != null ? Number(line.baseAmount) : undefined,
        gross: line.grossPay != null ? Number(line.grossPay) : undefined,
        netPay: Number(line.netPay ?? row.net),
        pf: line.pfDeduction != null ? Number(line.pfDeduction) : undefined,
        esi: line.esiDeduction != null ? Number(line.esiDeduction) : undefined,
        tds: line.tdsDeduction != null ? Number(line.tdsDeduction) : undefined,
        fine: line.fineDeduction != null ? Number(line.fineDeduction) : undefined,
        advance: line.advanceRecovery != null ? Number(line.advanceRecovery) : undefined,
        other: line.otherDeduction != null ? Number(line.otherDeduction) : undefined,
        incentives: line.incentives != null ? Number(line.incentives) : undefined,
        branchIncentive: line.branchIncentive != null ? Number(line.branchIncentive) : undefined,
      });
      setPayslipRunId(row.runId);
      setPayslipSheetOpen(true);
    } catch {
      toast('Could not load payslip');
    }
  };

  const loadEmployeesForSelect = async () => {
    const res = await manufacturingApi.hrmEmployees(
      hrEmployeesListQuery({
        activeOnly: true,
        workforceScope,
        legalEntityId: legalEntityId || undefined,
        workPlacement: workPlacement || undefined,
        retailBranchId: retailBranchId || undefined,
      }) as Record<string, unknown>,
    );
    const emps = unwrapData<{ employees?: Array<Record<string, unknown>> }>(res.data)?.employees ?? [];
    return emps.map((e) => ({
      value: String(e.id),
      label: `${String(e.fullName ?? 'Employee')} · ${String(e.employeeCode ?? '')}`.trim(),
    }));
  };

  const patchFilters = useCallback((patch: Partial<HrPeopleFilterState>) => {
    if (patch.workforceScope !== undefined) {
      setWorkforceScope(patch.workforceScope);
      if (patch.workforceScope === 'company') setRetailBranchId('');
    }
    if (patch.legalEntityId !== undefined) setLegalEntityId(patch.legalEntityId);
    if (patch.workPlacement !== undefined) setWorkPlacement(patch.workPlacement);
    if (patch.retailBranchId !== undefined) setRetailBranchId(patch.retailBranchId);
  }, []);

  const appliedChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (legalEntityId) {
      const label = companies.find((c) => c.value === legalEntityId)?.label ?? 'Company';
      chips.push({
        key: 'co',
        label,
        onRemove: () => setLegalEntityId(companyLocked ? lockedCompanyId : ''),
      });
    }
    if (workPlacement) {
      chips.push({ key: 'wp', label: workPlacement, onRemove: () => setWorkPlacement('') });
    }
    if (retailBranchId) {
      const label = branches.find((b) => b.value === retailBranchId)?.label ?? 'Outlet';
      chips.push({ key: 'br', label, onRemove: () => setRetailBranchId('') });
    }
    return chips;
  }, [legalEntityId, workPlacement, retailBranchId, companies, branches, companyLocked, lockedCompanyId]);

  return (
    <HrShell>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <HrPayrollAppBar
          search={search}
          onSearchChange={setSearch}
          placeholder={searchPlaceholder}
          filterBadge={filterBadge}
          onOpenFilters={() => setFiltersOpen(true)}
        />
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: scrollBottom }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
          keyboardShouldPersistTaps="handled"
        >
          <HrPayrollScopeStrip
            workforceScope={workforceScope}
            onWorkforceScope={(scope) => {
              setWorkforceScope(scope);
              if (scope === 'company') setRetailBranchId('');
            }}
            scopeCaption={scopeCaption}
            previewHeadcount={previewHeadcount}
          />
          <HrPeopleAppliedFilters
            chips={appliedChips}
            onClearAll={() => {
              setWorkPlacement('');
              setRetailBranchId('');
              if (!companyLocked) setLegalEntityId('');
            }}
          />
          <HrPayrollTabStrip tab={tab} onTab={setTab} counts={tabCounts} />
          <HrPayrollKpiStrip
            draftRuns={draftRuns}
            openAdvances={openAdvances}
            previewNet={previewNet}
            periodLabel={monthStart().slice(0, 7)}
          />
          {preRun ? (
            <HrPayrollPreRunBanner
              face={preRun.face}
              flags={preRun.flags}
              corrections={preRun.corrections}
              onOpenInbox={() => navigateHrStack(navigation, 'HrInbox')}
            />
          ) : null}

          <HrPayrollQuickAddRow
            canEdit={canEdit}
            tab={tab}
            onAdvance={async () => {
              setAdvanceEmployees(await loadEmployeesForSelect());
              setAdvanceOpen(true);
            }}
            onDeduction={async () => {
              setDeductionEmployees(await loadEmployeesForSelect());
              setDeductionOpen(true);
            }}
          />

          {tab === 'runs' ? (
            <>
              {!filteredRuns.length && !loading ? (
                <EmptyState title="No runs yet" body="Tap + to create a draft for this month." />
              ) : null}
              <RowGroup>
                {filteredRuns.map((r) => (
                  <HrPayrollRunCard
                    key={r.id}
                    label={r.label}
                    status={r.status}
                    net={r.net}
                    onPress={() => navigateHrStack(navigation, 'HrPayrollRun', { runId: r.id })}
                  />
                ))}
              </RowGroup>
            </>
          ) : null}

          {tab === 'payslips' ? (
            <>
              {!filteredPayslips.length && !loading ? (
                <EmptyState
                  title="No payslips yet"
                  body="Approve a payroll run — payslips appear here for every employee."
                />
              ) : null}
              <RowGroup>
                {filteredPayslips.map((p) => (
                  <Row
                    key={p.lineId}
                    title={p.employeeName}
                    sub={`${p.employeeCode} · ${p.periodLabel}`}
                    right={inr(p.net)}
                    pills={[{ tone: p.status === 'PAID' ? 'ok' : 'warn', text: p.status }]}
                    chevron
                    onPress={() => void openPayslip(p)}
                  />
                ))}
              </RowGroup>
            </>
          ) : null}

          {tab === 'advances' ? (
            <>
              {!filteredAdvances.length && !loading ? (
                <EmptyState title="No advances" body="Record salary advances to recover in payroll." />
              ) : null}
              <RowGroup>
                {filteredAdvances.map((a) => (
                  <Row
                    key={String(a.id)}
                    title={String((a.employee as { fullName?: string })?.fullName ?? 'Advance')}
                    sub={String(a.status ?? 'OPEN')}
                    right={inr(Number(a.amount ?? 0))}
                  />
                ))}
              </RowGroup>
            </>
          ) : null}

          {tab === 'deductions' ? (
            <>
              {!filteredDeductions.length && !loading ? (
                <EmptyState title="No deductions" body="One-time or recurring payroll deductions." />
              ) : null}
              <RowGroup>
                {filteredDeductions.map((d) => (
                  <Row
                    key={String(d.id)}
                    title={String((d.employee as { fullName?: string })?.fullName ?? 'Deduction')}
                    sub={String(d.reason ?? d.status ?? '')}
                    right={inr(Number(d.amount ?? 0))}
                  />
                ))}
              </RowGroup>
            </>
          ) : null}
        </ScrollView>

        <HrPayrollFab
          visible={canEdit && tab === 'runs'}
          label="New payroll run"
          onPress={() => setCreateOpen(true)}
        />
      </View>

      <HrPeopleFiltersSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        state={filterState}
        onChange={patchFilters}
        companies={companies}
        branches={branches}
        companyLocked={companyLocked}
      />

      <HrPayslipSheet
        visible={payslipSheetOpen}
        detail={payslipDetail}
        onClose={() => {
          setPayslipSheetOpen(false);
          setPayslipDetail(null);
        }}
        onOpenRun={
          payslipRunId
            ? () => {
                setPayslipSheetOpen(false);
                navigateHrStack(navigation, 'HrPayrollRun', { runId: payslipRunId });
              }
            : undefined
        }
      />

      {createOpen ? (
        <FormSheet
          visible
          title="Create payroll run"
          sub={`Scope: ${scopeCaption}${previewHeadcount != null ? ` · ${previewHeadcount} staff in preview` : ''}`}
          fields={[
            { key: 'from', label: 'From (YYYY-MM-DD)', required: true, initial: monthStart() },
            { key: 'to', label: 'To (YYYY-MM-DD)', required: true, initial: todayIso() },
            { key: 'notes', label: 'Notes', type: 'area' },
          ]}
          cta="Create draft run"
          onClose={() => setCreateOpen(false)}
          onSubmit={async (v) => {
            const res = await manufacturingApi.hrmCreatePayrollRun({
              from: v.from,
              to: v.to,
              notes: v.notes,
              ...payrollApiFilters,
            });
            setCreateOpen(false);
            toast('Draft run created');
            await load();
            const run = unwrapData<{ run?: { id?: string } }>(res.data)?.run;
            if (run?.id) navigateHrStack(navigation, 'HrPayrollRun', { runId: String(run.id) });
          }}
        />
      ) : null}

      {advanceOpen ? (
        <FormSheet
          visible
          title="Staff advance"
          fields={[
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: advanceEmployees,
              initial: advanceEmployees[0]?.value,
            },
            { key: 'amount', label: 'Amount', type: 'number', required: true },
            { key: 'reason', label: 'Reason', type: 'area' },
            {
              key: 'recoveryMode',
              label: 'Recovery',
              type: 'select',
              options: ['AUTO_CAP', 'FIXED_MONTHLY', 'ONE_TIME'],
              initial: 'AUTO_CAP',
            },
          ]}
          cta="Save advance"
          onClose={() => setAdvanceOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmCreateAdvance({
              employeeId: v.employeeId.trim(),
              amount: Number(v.amount),
              reason: v.reason,
              recoveryMode: v.recoveryMode,
            });
            setAdvanceOpen(false);
            toast('Advance recorded');
            await load();
          }}
        />
      ) : null}

      {deductionOpen ? (
        <FormSheet
          visible
          title="Payroll deduction"
          fields={[
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: deductionEmployees,
              initial: deductionEmployees[0]?.value,
            },
            { key: 'amount', label: 'Amount', type: 'number', required: true },
            { key: 'reason', label: 'Reason', type: 'area', required: true },
            { key: 'deductionMonth', label: 'Month (YYYY-MM)', initial: monthStart().slice(0, 7) },
          ]}
          cta="Save deduction"
          onClose={() => setDeductionOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmCreateDeduction({
              employeeId: v.employeeId,
              amount: Number(v.amount),
              reason: v.reason,
              deductionMonth: v.deductionMonth || undefined,
            });
            setDeductionOpen(false);
            toast('Deduction recorded');
            await load();
          }}
        />
      ) : null}
    </HrShell>
  );
}
