import React, { useCallback, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ApiError } from '@gumasta/mobile-api';
import { EmptyState, FormSheet, toast, Banner } from '../ui';
import { mobileOk } from '../hrRules';
import { hrEmployeesListQuery, type HrWorkforceScope } from '../hr-employee-query';
import { manufacturingApi } from '../../../lib/api';
import { promptEmployeeIdCardShare } from '../../../lib/employee-id-card';
import { unwrapData } from '../../../lib/unwrap';
import { imageSourceUri } from '../../../lib/media-url';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { getUserPermissions, mfgCan, mfgCanManageFaceEnrollment, mfgIsManufacturingOwner } from '../../../lib/branch-permissions';
import { HrShell } from '../HrShell';
import { navigateEmployeeLetterFlow } from '../lib/employee-letter-nav';
import { navigateHrStack } from '../nav';
import { useHrPickLists } from '../hooks/useHrPickLists';
import { useHrPeopleFilterOptions } from '../hooks/useHrPeopleFilterOptions';
import {
  countPeopleSheetFilters,
  HrPeopleAppBar,
  HrPeopleAppliedFilters,
  HrPeopleEmployeeCard,
  HrPeopleFiltersSheet,
  HrPeopleList,
  HrPeopleScopeStrip,
  type HrPeopleFilterState,
} from '../ui/hr-people-screen-ui';
import { B } from '../theme';

type EmpRow = {
  id: string;
  fullName: string;
  employeeCode: string;
  mobile?: string;
  isActive?: boolean;
  outlet?: string;
  company?: string;
  designation?: string;
  department?: string;
  shift?: string;
  roleCode?: string;
  faceStatus?: 'ACTIVE' | 'PENDING' | null;
  photoUrl?: string;
  retailBranchId?: string;
};

const PLACEMENT_LABELS: Record<string, string> = {
  PLANT: 'Factory',
  UNIT_ADMIN: 'Child co.',
  TRADE_BRANCH: 'Shop',
  HQ_GROUP: 'HQ',
  FIELD: 'Field',
  WAREHOUSE: 'Warehouse',
};

export function HrPeopleScreen() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const permissions = getUserPermissions(user);
  const canManageFace = mfgCanManageFaceEnrollment(permissions);
  const canIdCard =
    mfgCan('manufacture.hrm.read', permissions) ||
    mfgCan('manufacture.branch.manage', permissions) ||
    mfgCan('manufacture.hrm.manage', permissions);
  const companyLocked =
    Boolean(user?.legalEntityId) &&
    !mfgIsManufacturingOwner(permissions) &&
    !mfgCan('manufacture.hrm.manage', permissions);
  const lockedCompanyId = companyLocked ? String(user?.legalEntityId) : '';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [workforceScope, setWorkforceScope] = useState<HrWorkforceScope>('');
  const [legalEntityId, setLegalEntityId] = useState(lockedCompanyId);
  const [workPlacement, setWorkPlacement] = useState('');
  const [retailBranchId, setRetailBranchId] = useState('');
  const [inactive, setInactive] = useState(false);
  const [rows, setRows] = useState<EmpRow[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const { departments, designations, shifts, loadMasters } = useHrPickLists();
  const { companies, branches } = useHrPeopleFilterOptions();

  const filterState: HrPeopleFilterState = useMemo(
    () => ({
      workforceScope,
      legalEntityId,
      workPlacement,
      retailBranchId,
      includeInactive: inactive,
    }),
    [workforceScope, legalEntityId, workPlacement, retailBranchId, inactive],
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
    if (patch.includeInactive !== undefined) setInactive(patch.includeInactive);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await manufacturingApi.hrmEmployees(
        hrEmployeesListQuery({
          activeOnly: !inactive,
          workforceScope,
          legalEntityId: legalEntityId || undefined,
          workPlacement: workPlacement || undefined,
          retailBranchId: retailBranchId || undefined,
        }) as Record<string, unknown>,
      );
      const data = unwrapData<{ employees?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.employees ?? []).map((e) => {
          const pr = e.primaryRetailBranch as { id?: string; name?: string } | null | undefined;
          const shift = e.shift as { name?: string } | null | undefined;
          const fs = e.faceEnrollmentStatus;
          return {
            id: String(e.id),
            fullName: String(e.fullName ?? 'Employee'),
            employeeCode: String(e.employeeCode ?? '—'),
            mobile: e.mobile ? String(e.mobile) : undefined,
            isActive: e.isActive !== false,
            outlet: pr?.name ? String(pr.name) : 'HQ / field',
            company: e.legalEntityName ? String(e.legalEntityName) : undefined,
            designation: e.designationName ? String(e.designationName) : undefined,
            department: e.departmentName ? String(e.departmentName) : undefined,
            shift: shift?.name ? String(shift.name) : undefined,
            roleCode: e.roleCode ? String(e.roleCode) : undefined,
            faceStatus:
              fs === 'ACTIVE' || fs === 'PENDING' ? (fs as 'ACTIVE' | 'PENDING') : null,
            photoUrl: imageSourceUri(
              e.profilePhotoUrl as string | undefined,
              e.facePhotoUrl as string | undefined,
            ),
            retailBranchId: pr?.id ? String(pr.id) : undefined,
          };
        }),
      );
    } catch (e) {
      setRows([]);
      setLoadError(e instanceof ApiError ? e.message : 'Could not load employees. Pull to retry.');
    } finally {
      setLoading(false);
    }
  }, [inactive, workforceScope, legalEntityId, workPlacement, retailBranchId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        (r.mobile ?? '').includes(q) ||
        (r.designation ?? '').toLowerCase().includes(q) ||
        (r.department ?? '').toLowerCase().includes(q) ||
        (r.company ?? '').toLowerCase().includes(q) ||
        (r.outlet ?? '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  const appliedChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (inactive) {
      chips.push({
        key: 'inactive',
        label: 'Inactive included',
        onRemove: () => setInactive(false),
      });
    }
    if (legalEntityId) {
      const label = companies.find((c) => c.value === legalEntityId)?.label ?? 'Company';
      chips.push({
        key: 'company',
        label,
        onRemove: () => setLegalEntityId(companyLocked ? lockedCompanyId : ''),
      });
    }
    if (workPlacement) {
      chips.push({
        key: 'placement',
        label: PLACEMENT_LABELS[workPlacement] ?? workPlacement,
        onRemove: () => setWorkPlacement(''),
      });
    }
    if (retailBranchId) {
      const label = branches.find((b) => b.value === retailBranchId)?.label ?? 'Outlet';
      chips.push({ key: 'branch', label, onRemove: () => setRetailBranchId('') });
    }
    return chips;
  }, [inactive, legalEntityId, workPlacement, retailBranchId, companies, branches, companyLocked, lockedCompanyId]);

  const clearSheetFilters = useCallback(() => {
    setWorkPlacement('');
    setRetailBranchId('');
    setInactive(false);
    if (!companyLocked) setLegalEntityId('');
  }, [companyLocked]);

  const listEmpty = loadError ? (
    <Banner kind="warn" title="Could not load list" body={loadError} onPress={() => void load()} />
  ) : !loading && !filtered.length ? (
    <EmptyState
      title="No employees"
      body={
        filterBadge || workforceScope
          ? 'Adjust filters or tap Clear.'
          : 'Try another search or tap + to add.'
      }
    />
  ) : null;

  return (
    <HrShell>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <HrPeopleAppBar
          search={search}
          onSearchChange={setSearch}
          canEdit={canEdit}
          onAdd={() => void loadMasters().then(() => setAddOpen(true))}
          onOpenFilters={() => setFiltersOpen(true)}
          filterBadge={filterBadge}
        />
        <HrPeopleScopeStrip
          value={workforceScope}
          onChange={(scope) => {
            setWorkforceScope(scope);
            if (scope === 'company') setRetailBranchId('');
          }}
          totalCount={rows.length}
          showingCount={filtered.length}
        />
        <HrPeopleAppliedFilters chips={appliedChips} onClearAll={clearSheetFilters} />
        <HrPeopleList
          loading={loading}
          onRefresh={load}
          data={filtered}
          keyExtractor={(e) => e.id}
          ListEmptyComponent={listEmpty}
          renderItem={({ item: e }) => (
            <HrPeopleEmployeeCard
              name={e.fullName}
              code={e.employeeCode}
              mobile={e.mobile}
              photoUrl={e.photoUrl}
              outlet={e.outlet}
              company={e.company}
              designation={e.designation}
              department={e.department}
              shift={e.shift}
              roleCode={e.roleCode}
              faceStatus={e.faceStatus}
              isActive={e.isActive}
              onPress={() => navigateHrStack(navigation, 'HrEmployeeDetail', { employeeId: e.id })}
              onFaceEnroll={
                canManageFace && e.isActive !== false
                  ? () =>
                      navigateHrStack(navigation, 'BranchEmployeeFace', {
                        employeeId: e.id,
                        employeeName: e.fullName,
                        employeeCode: e.employeeCode,
                      })
                  : undefined
              }
              onIdCard={
                canIdCard && e.isActive !== false
                  ? () =>
                      promptEmployeeIdCardShare(e.id, {
                        employeeName: e.fullName,
                        retailBranchId: e.retailBranchId,
                        onError: (msg) => toast(msg),
                        onPreview: () =>
                          navigateHrStack(navigation, 'EmployeeIdCardPreview', {
                            employeeId: e.id,
                            employeeName: e.fullName,
                            retailBranchId: e.retailBranchId,
                          }),
                      })
                  : undefined
              }
              onLetters={
                canIdCard && e.isActive !== false
                  ? () => {
                      Alert.alert('HR letters', e.fullName, [
                        {
                          text: 'Offer letter',
                          onPress: () =>
                            navigateEmployeeLetterFlow(navigation, {
                              employeeId: e.id,
                              letterType: 'offer',
                              employeeName: e.fullName,
                              retailBranchId: e.retailBranchId,
                            }),
                        },
                        {
                          text: 'Appointment letter',
                          onPress: () =>
                            navigateEmployeeLetterFlow(navigation, {
                              employeeId: e.id,
                              letterType: 'appointment',
                              employeeName: e.fullName,
                              retailBranchId: e.retailBranchId,
                            }),
                        },
                        { text: 'Cancel', style: 'cancel' },
                      ]);
                    }
                  : undefined
              }
            />
          )}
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

      {canEdit ? (
        <FormSheet
          visible={addOpen}
          title="Add employee"
          sub="Only full name is required. Mobile must be 10 digits if provided."
          fields={[
            { key: 'fullName', label: 'Full name', required: true },
            { key: 'mobile', label: 'Mobile', validate: (v) => (v && !mobileOk(v) ? 'Enter 10-digit mobile' : null) },
            { key: 'roleCode', label: 'Role code', placeholder: 'MFG_EMPLOYEE', initial: 'MFG_EMPLOYEE' },
            {
              key: 'departmentId',
              label: 'Department',
              type: 'select',
              selectItems: departments,
              initial: departments[0]?.value,
            },
            {
              key: 'designationId',
              label: 'Designation',
              type: 'select',
              selectItems: designations,
              initial: designations[0]?.value,
            },
            {
              key: 'shiftId',
              label: 'Shift',
              type: 'select',
              selectItems: shifts,
              initial: shifts[0]?.value,
            },
          ]}
          cta="Create employee"
          onClose={() => setAddOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.createEmployee({
              fullName: v.fullName.trim(),
              mobile: v.mobile?.trim() || undefined,
              roleCode: v.roleCode?.trim() || 'MFG_EMPLOYEE',
              departmentId: v.departmentId || undefined,
              designationId: v.designationId || undefined,
              shiftId: v.shiftId || undefined,
              enableLoginAccess: true,
            });
            setAddOpen(false);
            toast('Employee created');
            await load();
          }}
        />
      ) : null}
    </HrShell>
  );
}
