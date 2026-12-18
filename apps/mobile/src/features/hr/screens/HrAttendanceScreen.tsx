import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { EmptyState, FormSheet, toast } from '../ui';
import { MonthCalendar } from '../ui/MonthCalendar';
import type { AttendanceStatus } from '../types';
import { hrEmployeesListQuery, type HrWorkforceScope } from '../hr-employee-query';
import { mergeAttendanceRoster, rosterSummary, last7DaysEnding, shiftIstDay, weekDayPresentPct, type AttendanceRosterRow } from '../hr-attendance-desk';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { todayIso } from '../../../lib/format';
import { useAuth } from '../../../lib/auth-context';
import { getUserPermissions, mfgCan, mfgCanReviewFaceEnrollment, mfgIsManufacturingOwner } from '../../../lib/branch-permissions';
import { getHrAdminShellMode } from '../permissions';
import { HrShell, useHrTabScrollPadding } from '../HrShell';
import { navigateHrStack } from '../nav';
import { useHrPeopleFilterOptions } from '../hooks/useHrPeopleFilterOptions';
import {
  countPeopleSheetFilters,
  HrPeopleAppliedFilters,
  HrPeopleFiltersSheet,
  type HrPeopleFilterState,
} from '../ui/hr-people-screen-ui';
import {
  HrAttendanceAppBar,
  HrAttendanceDayHero,
  HrAttendanceDetailSheet,
  HrAttendanceRosterList,
  matchesAttendanceStatusFilter,
  isAttendanceWorkDateToday,
  type HrAttendanceStatusFilter,
} from '../ui/hr-attendance-screen-ui';
import { FaceEnrollmentApprovalsCard } from '../../../components/manufacturing/face-enrollment-approvals-card';
import { usePendingFaceEnrollments } from '../../../hooks/use-pending-face-enrollments';
import { B } from '../theme';

function monthBounds(d = new Date()) {
  const y = d.getFullYear();
  const m = d.getMonth();
  const from = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const to = todayIso();
  return { y, m, from, to, today: d.getDate() };
}

type EmpPick = { value: string; label: string };

export function HrAttendanceScreen() {
  const navigation = useNavigation();
  const scrollPad = useHrTabScrollPadding();
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const canReviewFace = mfgCanReviewFaceEnrollment(permissions);
  const companyLocked =
    Boolean(user?.legalEntityId) &&
    !mfgIsManufacturingOwner(permissions) &&
    !mfgCan('manufacture.hrm.manage', permissions);
  const lockedCompanyId = companyLocked ? String(user?.legalEntityId) : '';

  const [mode, setMode] = useState<'day' | 'month'>('day');
  const [workDate, setWorkDate] = useState(todayIso);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<HrAttendanceStatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Array<Record<string, unknown>>>([]);
  const [roster, setRoster] = useState<AttendanceRosterRow[]>([]);
  const [rangeAttendance, setRangeAttendance] = useState<Array<Record<string, unknown>>>([]);
  const [rangePunches, setRangePunches] = useState<Array<Record<string, unknown>>>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [workforceScope, setWorkforceScope] = useState<HrWorkforceScope>('');
  const [legalEntityId, setLegalEntityId] = useState(lockedCompanyId);
  const [workPlacement, setWorkPlacement] = useState('');
  const [retailBranchId, setRetailBranchId] = useState('');
  const [markOpen, setMarkOpen] = useState(false);
  const [punchOpen, setPunchOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<AttendanceRosterRow | null>(null);
  const [formEmployeeId, setFormEmployeeId] = useState('');
  const bounds = useMemo(() => monthBounds(), []);
  const weekDates = useMemo(() => last7DaysEnding(workDate), [workDate]);
  const todayYmd = todayIso().slice(0, 10);
  const {
    rows: pendingFaceRows,
    loading: pendingFaceLoading,
    reload: reloadPendingFaces,
    review: reviewPendingFace,
  } = usePendingFaceEnrollments();
  const { companies, branches } = useHrPeopleFilterOptions();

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

  const patchFilters = useCallback((patch: Partial<HrPeopleFilterState>) => {
    if (patch.workforceScope !== undefined) {
      setWorkforceScope(patch.workforceScope);
      if (patch.workforceScope === 'company') setRetailBranchId('');
    }
    if (patch.legalEntityId !== undefined) setLegalEntityId(patch.legalEntityId);
    if (patch.workPlacement !== undefined) setWorkPlacement(patch.workPlacement);
    if (patch.retailBranchId !== undefined) setRetailBranchId(patch.retailBranchId);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const fetchFrom = mode === 'day' ? weekDates[0] : bounds.from;
      const fetchTo = mode === 'day' ? weekDates[6] : bounds.to;
      const [empRes, attRes, punchRes] = await Promise.all([
        manufacturingApi.hrmEmployees(
          hrEmployeesListQuery({
            activeOnly: true,
            workforceScope,
            legalEntityId: legalEntityId || undefined,
            workPlacement: workPlacement || undefined,
            retailBranchId: retailBranchId || undefined,
          }) as Record<string, unknown>,
        ),
        manufacturingApi.hrmAttendance(fetchFrom, fetchTo),
        manufacturingApi.hrmAttendancePunches(fetchFrom, fetchTo),
      ]);
      const emps = unwrapData<{ employees?: Array<Record<string, unknown>> }>(empRes.data)?.employees ?? [];
      const att =
        unwrapData<{ attendance?: Array<Record<string, unknown>>; records?: Array<Record<string, unknown>> }>(
          attRes.data,
        ).attendance ??
        unwrapData<{ records?: Array<Record<string, unknown>> }>(attRes.data).records ??
        [];
      const punches =
        unwrapData<{ punches?: Array<Record<string, unknown>> }>(punchRes.data)?.punches ?? [];
      setEmployees(emps);
      setRangeAttendance(att);
      setRangePunches(punches);
      if (mode === 'day') {
        setRoster(mergeAttendanceRoster(emps, att, punches, workDate, weekDates, todayYmd));
      }
      if (canReviewFace) await reloadPendingFaces();
    } catch {
      setEmployees([]);
      setRoster([]);
      setRangeAttendance([]);
      setRangePunches([]);
    } finally {
      setLoading(false);
    }
  }, [
    mode,
    workDate,
    weekDates,
    todayYmd,
    bounds.from,
    bounds.to,
    workforceScope,
    legalEntityId,
    workPlacement,
    retailBranchId,
    canReviewFace,
    reloadPendingFaces,
  ]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((r) => {
      if (statusFilter !== 'all' && !matchesAttendanceStatusFilter(r, statusFilter)) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        (r.outlet ?? '').toLowerCase().includes(q)
      );
    });
  }, [roster, search, statusFilter]);

  const summary = useMemo(() => rosterSummary(roster), [roster]);
  const isToday = isAttendanceWorkDateToday(workDate);
  const dayPresentPct = useMemo(
    () => weekDayPresentPct(weekDates, employees, rangeAttendance, rangePunches, todayYmd),
    [weekDates, employees, rangeAttendance, rangePunches, todayYmd],
  );
  const attendancePct = roster.length > 0 ? Math.round((summary.present / roster.length) * 100) : 0;

  const empSelect: EmpPick[] = useMemo(
    () =>
      employees.map((e) => ({
        value: String(e.id),
        label: `${String(e.fullName ?? 'Employee')} · ${String(e.employeeCode ?? '')}`.trim(),
      })),
    [employees],
  );

  const statusByDay = useCallback(
    (day: number): AttendanceStatus | null => {
      const ymd = `${bounds.y}-${String(bounds.m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const hits = rangeAttendance.filter((r) => String(r.workDate ?? r.date ?? '').startsWith(ymd));
      if (!hits.length) return null;
      const present = hits.find((h) => {
        const s = String(h.status ?? '');
        return s === 'PRESENT' || s === 'ON_DUTY' || s === 'HALF_DAY';
      });
      if (present) return String(present.status) as AttendanceStatus;
      return String(hits[0]?.status ?? 'ABSENT') as AttendanceStatus;
    },
    [rangeAttendance, bounds.y, bounds.m],
  );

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

  const openMark = (row?: AttendanceRosterRow) => {
    setFormEmployeeId(row?.employeeId ?? empSelect[0]?.value ?? '');
    setDetailRow(null);
    setMarkOpen(true);
  };

  const openPunch = (row?: AttendanceRosterRow) => {
    setFormEmployeeId(row?.employeeId ?? empSelect[0]?.value ?? '');
    setDetailRow(null);
    setPunchOpen(true);
  };

  const goFaceEnroll = (row: AttendanceRosterRow) => {
    setDetailRow(null);
    navigateHrStack(navigation, 'BranchEmployeeFace', {
      employeeId: row.employeeId,
      employeeName: row.fullName,
      employeeCode: row.employeeCode,
    });
  };

  return (
    <HrShell>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <HrAttendanceAppBar
          search={search}
          onSearchChange={setSearch}
          filterBadge={filterBadge}
          onOpenFilters={() => setFiltersOpen(true)}
        />
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, ...scrollPad }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
          keyboardShouldPersistTaps="handled"
        >
          <HrAttendanceDayHero
            mode={mode}
            onModeChange={setMode}
            workDate={workDate}
            weekDates={weekDates}
            todayYmd={todayYmd}
            dayPresentPct={dayPresentPct}
            selectedDayPct={attendancePct}
            isToday={isToday}
            onSelectDate={setWorkDate}
            onShiftWeek={(delta) => setWorkDate((d) => shiftIstDay(d, delta))}
            onJumpToday={() => setWorkDate(todayIso())}
            workforceScope={workforceScope}
            onWorkforceScope={(scope) => {
              setWorkforceScope(scope);
              if (scope === 'company') setRetailBranchId('');
            }}
            rosterCount={roster.length}
            present={summary.present}
            absent={summary.absent}
            unmarked={summary.notMarked}
            facePending={summary.facePending}
            statusFilter={statusFilter}
            onStatusFilter={setStatusFilter}
            canEdit={canEdit}
            onMarkDay={() => openMark()}
            onManualPunch={() => openPunch()}
          />

          <HrPeopleAppliedFilters
            chips={appliedChips}
            onClearAll={() => {
              setWorkPlacement('');
              setRetailBranchId('');
              if (!companyLocked) setLegalEntityId('');
            }}
          />

          {canReviewFace ? (
            <FaceEnrollmentApprovalsCard
              rows={pendingFaceRows}
              loading={pendingFaceLoading}
              onRefresh={() => void reloadPendingFaces()}
              onReview={reviewPendingFace}
              onReEnroll={(row) =>
                navigateHrStack(navigation, 'BranchEmployeeFace', {
                  employeeId: row.employeeId,
                  employeeName: row.employeeName,
                  employeeCode: row.employeeCode,
                })
              }
            />
          ) : null}

          {mode === 'month' ? (
            <MonthCalendar
              year={bounds.y}
              month={bounds.m}
              today={bounds.today}
              status={statusByDay}
              onDay={(day) => {
                const ymd = `${bounds.y}-${String(bounds.m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                setWorkDate(ymd);
                setMode('day');
              }}
            />
          ) : null}

          {mode === 'day' && !filteredRoster.length && !loading ? (
            <EmptyState
              title={statusFilter !== 'all' ? 'No matches' : 'No employees'}
              body={
                statusFilter !== 'all'
                  ? 'Tap “Show all staff” or change the colored filter chips.'
                  : 'Adjust filters or add staff in People.'
              }
            />
          ) : null}

          {mode === 'day' && filteredRoster.length ? (
            <HrAttendanceRosterList rows={filteredRoster} workDate={workDate} weekDates={weekDates} onPressRow={setDetailRow} />
          ) : null}
        </ScrollView>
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

      <HrAttendanceDetailSheet
        visible={Boolean(detailRow)}
        row={detailRow}
        canEdit={canEdit}
        canReviewFace={canReviewFace}
        onClose={() => setDetailRow(null)}
        onMark={() => detailRow && openMark(detailRow)}
        onManualPunch={() => detailRow && openPunch(detailRow)}
        onFaceEnroll={() => detailRow && goFaceEnroll(detailRow)}
        onApproveFace={() => {
          if (!detailRow?.pendingFaceEnrollmentId) return;
          void reviewPendingFace(detailRow.pendingFaceEnrollmentId, 'APPROVED').then(() => {
            toast('Face approved');
            void load();
          });
        }}
        onRejectFace={() => {
          if (!detailRow?.pendingFaceEnrollmentId) return;
          void reviewPendingFace(detailRow.pendingFaceEnrollmentId, 'REJECTED').then(() => {
            toast('Face rejected — re-enroll needed');
            void load();
          });
        }}
      />

      {markOpen ? (
        <FormSheet
          visible
          title="Mark attendance"
          sub="HR desk — sets status for one work day."
          fields={[
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: empSelect.filter((x) => x.value),
              initial: formEmployeeId || empSelect[0]?.value,
            },
            { key: 'workDate', label: 'Work date (YYYY-MM-DD)', required: true, initial: workDate },
            {
              key: 'status',
              label: 'Status',
              type: 'select',
              required: true,
              options: ['PRESENT', 'HALF_DAY', 'LEAVE', 'ABSENT', 'ON_DUTY'],
              initial: 'PRESENT',
            },
            { key: 'checkIn', label: 'Check-in ISO (optional)' },
            { key: 'checkOut', label: 'Check-out ISO (optional)' },
            { key: 'notes', label: 'Notes', type: 'area' },
          ]}
          cta="Save attendance"
          onClose={() => setMarkOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmMarkAttendance({
              employeeId: v.employeeId,
              workDate: v.workDate,
              status: v.status,
              checkIn: v.checkIn || undefined,
              checkOut: v.checkOut || undefined,
              notes: v.notes || undefined,
            });
            setMarkOpen(false);
            toast('Attendance saved');
            await load();
          }}
        />
      ) : null}

      {punchOpen ? (
        <FormSheet
          visible
          title="Manual punch"
          sub="Admin punch without face (skipFaceVerify)."
          fields={[
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: empSelect.filter((x) => x.value),
              initial: formEmployeeId || empSelect[0]?.value,
            },
            {
              key: 'punchType',
              label: 'Punch type',
              type: 'select',
              required: true,
              options: ['CHECK_IN', 'CHECK_OUT', 'VISIT', 'BREAK_START', 'BREAK_END'],
              initial: 'CHECK_IN',
            },
            { key: 'punchedAt', label: 'Time ISO (optional, default now)' },
            { key: 'visitNote', label: 'Note', type: 'area' },
          ]}
          cta="Record punch"
          onClose={() => setPunchOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmAttendancePunch({
              employeeId: v.employeeId,
              punchType: v.punchType,
              punchSource: 'ADMIN',
              punchedAt: v.punchedAt || undefined,
              visitNote: v.visitNote || undefined,
            });
            setPunchOpen(false);
            toast('Punch recorded');
            await load();
          }}
        />
      ) : null}
    </HrShell>
  );
}
