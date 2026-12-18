import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { ChipRow, ConfirmSheet, FormSheet, toast } from '../ui';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { getUserPermissions, mfgCan, mfgCanManageFaceEnrollment, mfgCanReviewFaceEnrollment } from '../../../lib/branch-permissions';
import { promptEmployeeIdCardShare } from '../../../lib/employee-id-card';
import { HrShell, useHrStackScrollPadding } from '../HrShell';
import { todayIso } from '../../../lib/format';
import type { BranchStackParamList } from '../../../navigation/types';
import { navigateEmployeeLetterFlow } from '../lib/employee-letter-nav';
import { navigateHrStack } from '../nav';
import {
  HrEmployeeActions,
  HrEmployeeDetailNav,
  HrEmployeeDocsTab,
  HrEmployeeFaceSection,
  HrEmployeeHero,
  HrEmployeeLeaveTab,
  HrEmployeeOverviewTab,
  HrEmployeePayTab,
  mapApiEmployeeToDetail,
  type EmployeeDetailView,
} from '../ui/hr-employee-detail-ui';
import { HrEmployeeUploadSheet } from '../ui/HrEmployeeUploadSheet';
import {
  mapHrDocumentChecklist,
  uploadHrEmployeeDocument,
  type HrDocChecklistRow,
} from '../hr-employee-documents';
import type { DocType } from '../types';
import { B } from '../theme';

export function HrEmployeeDetailScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'HrEmployeeDetail'>>();
  const { employeeId, openSheet } = route.params;
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const permissions = getUserPermissions(user);
  const canReviewFace = mfgCanReviewFaceEnrollment(permissions);
  const canManageFace = mfgCanManageFaceEnrollment(permissions);
  const canIdCard =
    mfgCan('manufacture.hrm.read', permissions) ||
    mfgCan('manufacture.branch.manage', permissions) ||
    mfgCan('manufacture.hrm.manage', permissions);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [rawEmp, setRawEmp] = useState<Record<string, unknown> | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [leaveBalances, setLeaveBalances] = useState<Array<Record<string, unknown>>>([]);
  const [uploadDocType, setUploadDocType] = useState<DocType | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.hrmGetEmployee(employeeId);
      setRawEmp(unwrapData<{ employee?: Record<string, unknown> }>(res.data)?.employee ?? null);
      const bal = await manufacturingApi.hrmLeaveBalances(employeeId).catch(() => null);
      setLeaveBalances(unwrapData<{ balances?: Array<Record<string, unknown>> }>(bal?.data)?.balances ?? []);
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useFocusEffect(
    useCallback(() => {
      if (!openSheet) return;
      if (openSheet === 'pay') {
        setTab('pay');
        setPayOpen(true);
      } else {
        setEditOpen(true);
      }
      navigation.setParams({ openSheet: undefined });
    }, [navigation, openSheet]),
  );

  const emp: EmployeeDetailView | null = useMemo(
    () => (rawEmp ? mapApiEmployeeToDetail(rawEmp) : null),
    [rawEmp],
  );

  const checklist: HrDocChecklistRow[] = useMemo(
    () => mapHrDocumentChecklist(rawEmp),
    [rawEmp],
  );

  const leaveRows = useMemo(
    () =>
      leaveBalances.map((b) => {
        const lt = b.leaveType as { name?: string } | undefined;
        return {
          id: String(b.id),
          name: lt?.name ?? 'Leave',
          remaining: Number(b.remaining ?? 0),
          allotted: Number(b.allotted ?? 0),
        };
      }),
    [leaveBalances],
  );

  const runUpload = async (docType: DocType, source: 'camera' | 'gallery' | 'pdf') => {
    setUploadDocType(null);
    setUploadingKey(docType);
    try {
      const ok = await uploadHrEmployeeDocument(employeeId, docType, source);
      if (ok) {
        toast(docType === 'PHOTO' ? 'Profile photo saved for ID card' : 'Document saved');
        await load();
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploadingKey(null);
    }
  };

  const openIdCard = () => {
    const pr = rawEmp?.primaryRetailBranch as { id?: string } | null | undefined;
    const retailBranchId = pr?.id ? String(pr.id) : undefined;
    promptEmployeeIdCardShare(employeeId, {
      employeeName: emp?.fullName,
      retailBranchId,
      onError: (msg) => toast(msg),
      onPreview: () =>
        navigateHrStack(navigation, 'EmployeeIdCardPreview', {
          employeeId,
          employeeName: emp?.fullName,
          retailBranchId,
        }),
    });
  };

  const openLetter = (letterType: 'offer' | 'appointment') => {
    const pr = rawEmp?.primaryRetailBranch as { id?: string } | null | undefined;
    const retailBranchId = pr?.id ? String(pr.id) : undefined;
    navigateEmployeeLetterFlow(navigation, {
      employeeId,
      letterType,
      employeeName: emp?.fullName,
      retailBranchId,
    });
  };

  const previewDoc = (row: HrDocChecklistRow) => {
    if (!row.fileUrl) return;
    void Linking.openURL(row.fileUrl).catch(() => toast('Could not open document'));
  };

  const reviewFace = async (decision: 'APPROVED' | 'REJECTED') => {
    const id = emp?.pendingFaceEnrollmentId;
    if (!id) return;
    try {
      await manufacturingApi.hrmReviewFaceEnrollment(id, decision);
      toast(decision === 'APPROVED' ? 'Face attendance approved' : 'Face enrollment rejected');
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Review failed');
    }
  };

  const goFaceEnroll = () => {
    navigateHrStack(navigation, 'BranchEmployeeFace', {
      employeeId,
      employeeName: emp?.fullName ?? 'Employee',
      employeeCode: emp?.employeeCode ?? '',
    });
  };

  if (loading && !emp) {
    return (
      <HrShell>
        <View style={{ flex: 1, padding: 16 }}>
          <HrEmployeeDetailNav onBack={() => navigation.goBack()} />
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color={B.green} size="large" />
          </View>
        </View>
      </HrShell>
    );
  }

  if (!emp || !rawEmp) {
    return (
      <HrShell>
        <View style={{ padding: 16 }}>
          <HrEmployeeDetailNav onBack={() => navigation.goBack()} />
        </View>
      </HrShell>
    );
  }

  return (
    <HrShell>
      <ScrollView contentContainerStyle={{ padding: 16, ...scrollPad }} keyboardShouldPersistTaps="handled">
        <HrEmployeeDetailNav onBack={() => navigation.goBack()} />
        <HrEmployeeHero
          emp={emp}
          canEdit={canEdit}
          onPhotoPress={() => setUploadDocType('PHOTO')}
          onIdCard={canIdCard && emp.isActive !== false ? openIdCard : undefined}
        />
        <ChipRow
          items={[
            { key: 'overview', label: 'Overview' },
            { key: 'pay', label: 'Pay' },
            { key: 'leave', label: 'Leave' },
            { key: 'docs', label: 'Documents' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'overview' ? (
          <>
            <HrEmployeeOverviewTab emp={emp} />
            <HrEmployeeFaceSection
              emp={emp}
              canManageFace={canManageFace}
              canReviewFace={canReviewFace}
              onFaceEnroll={canManageFace ? goFaceEnroll : undefined}
              onApproveFace={() => void reviewFace('APPROVED')}
              onRejectFace={() => void reviewFace('REJECTED')}
            />
            <HrEmployeeActions
              canEdit={canEdit}
              onEdit={() => setEditOpen(true)}
              onInvite={() => void manufacturingApi.hrmInviteEmployee(employeeId).then(() => toast('Invite sent'))}
              onIdCard={canIdCard ? openIdCard : undefined}
              onExit={() => setExitOpen(true)}
              onDeactivate={() => setDeactivateOpen(true)}
            />
          </>
        ) : null}

        {tab === 'pay' ? (
          <HrEmployeePayTab
            emp={emp}
            canEdit={canEdit}
            onEdit={() => setPayOpen(true)}
            onRecordAdvance={canEdit ? () => setAdvanceOpen(true) : undefined}
            canLetters={canIdCard}
            onOfferLetter={canIdCard ? () => openLetter('offer') : undefined}
            onAppointmentLetter={canIdCard ? () => openLetter('appointment') : undefined}
          />
        ) : null}

        {tab === 'leave' ? <HrEmployeeLeaveTab balances={leaveRows} /> : null}

        {tab === 'docs' ? (
          <HrEmployeeDocsTab
            checklist={checklist}
            canEdit={canEdit}
            uploadingKey={uploadingKey}
            onUploadDoc={(key) => setUploadDocType(key)}
            onRemoveDoc={(id) =>
              void manufacturingApi
                .hrmDeleteEmployeeDocument(employeeId, id)
                .then(() => load())
                .then(() => toast('Removed'))
            }
            onPreviewDoc={previewDoc}
            onIdCard={canIdCard ? openIdCard : undefined}
          />
        ) : null}
      </ScrollView>

      <HrEmployeeUploadSheet
        visible={Boolean(uploadDocType)}
        docType={uploadDocType}
        onClose={() => setUploadDocType(null)}
        onPick={(source) => {
          if (uploadDocType) void runUpload(uploadDocType, source);
        }}
      />

      {editOpen ? (
        <FormSheet
          visible
          title="Edit employee"
          sub="Offer and appointment letters use these fields from the employee record."
          fields={[
            { key: 'fullName', label: 'Full name', required: true, initial: String(rawEmp.fullName ?? '') },
            { key: 'mobile', label: 'Mobile', initial: String(rawEmp.mobile ?? '') },
            {
              key: 'department',
              label: 'Department',
              initial: String(rawEmp.departmentName ?? rawEmp.department ?? ''),
            },
            {
              key: 'designation',
              label: 'Designation',
              initial: String(rawEmp.designationName ?? rawEmp.designation ?? ''),
            },
            {
              key: 'email',
              label: 'Email',
              initial: String(rawEmp.email ?? ''),
            },
            {
              key: 'workLocation',
              label: 'Work location',
              initial: String(rawEmp.workLocation ?? ''),
            },
            {
              key: 'joinedAt',
              label: 'Date joined (YYYY-MM-DD)',
              initial: rawEmp.joinedAt ? String(rawEmp.joinedAt).slice(0, 10) : '',
              placeholder: '2026-04-01',
            },
            {
              key: 'address',
              label: 'Postal address (for letters)',
              type: 'area',
              initial: String(rawEmp.address ?? ''),
            },
          ]}
          cta="Save"
          onClose={() => setEditOpen(false)}
          onSubmit={async (v) => {
            const joined = v.joinedAt.trim();
            let joinedAt: string | undefined;
            if (joined) {
              if (/^\d{4}-\d{2}-\d{2}$/.test(joined)) joinedAt = joined;
              else {
                const d = new Date(joined);
                if (Number.isNaN(d.getTime())) {
                  toast('Use date joined as YYYY-MM-DD');
                  return;
                }
                joinedAt = d.toISOString().slice(0, 10);
              }
            }
            await manufacturingApi.hrmUpdateEmployee(employeeId, {
              fullName: v.fullName.trim(),
              mobile: v.mobile.trim() || undefined,
              department: v.department.trim() || undefined,
              designation: v.designation.trim() || undefined,
              email: v.email.trim() || undefined,
              workLocation: v.workLocation.trim() || undefined,
              address: v.address.trim() || undefined,
              joinedAt,
            });
            setEditOpen(false);
            toast('Saved');
            await load();
          }}
        />
      ) : null}

      {payOpen ? (
        <FormSheet
          visible
          title="Compensation"
          sub="Monthly gross drives annual CTC on offer and appointment letters."
          fields={[
            { key: 'salaryBasic', label: 'Basic', type: 'number', initial: String(rawEmp.salaryBasic ?? 0) },
            { key: 'salaryHra', label: 'HRA', type: 'number', initial: String(rawEmp.salaryHra ?? 0) },
            { key: 'salaryTa', label: 'TA', type: 'number', initial: String(rawEmp.salaryTa ?? 0) },
            { key: 'monthlySalary', label: 'Monthly gross', type: 'number', initial: String(rawEmp.monthlySalary ?? 0) },
            { key: 'tdsRatePct', label: 'TDS %', type: 'number', initial: String(rawEmp.tdsRatePct ?? 0) },
          ]}
          cta="Save pay structure"
          onClose={() => setPayOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmUpdateEmployee(employeeId, {
              salaryBasic: Number(v.salaryBasic),
              salaryHra: Number(v.salaryHra),
              salaryTa: Number(v.salaryTa),
              monthlySalary: Number(v.monthlySalary),
              tdsRatePct: Number(v.tdsRatePct),
            });
            setPayOpen(false);
            toast('Pay updated');
            await load();
          }}
        />
      ) : null}

      {advanceOpen ? (
        <FormSheet
          visible
          title="Salary advance"
          fields={[
            { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, initial: '' },
            { key: 'reason', label: 'Reason', type: 'area', initial: '' },
          ]}
          cta="Record advance"
          onClose={() => setAdvanceOpen(false)}
          onSubmit={async (v) => {
            const amount = Number(v.amount);
            if (!amount || amount <= 0) {
              toast('Enter a valid amount');
              return;
            }
            await manufacturingApi.hrmCreateAdvance({
              employeeId,
              amount,
              reason: v.reason.trim() || undefined,
              advanceDate: todayIso(),
            });
            setAdvanceOpen(false);
            toast('Advance recorded — recovery in payroll');
            await load();
          }}
        />
      ) : null}

      {exitOpen ? (
        <FormSheet
          visible
          title="Start exit clearance"
          fields={[
            { key: 'resignedAt', label: 'Resigned on', required: true, initial: todayIso() },
            { key: 'lastWorkingDate', label: 'Last working day', required: true, initial: todayIso() },
            { key: 'notes', label: 'Reason / notes', type: 'area' },
          ]}
          cta="Start exit"
          onClose={() => setExitOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmStartExit({
              employeeId,
              resignedAt: v.resignedAt,
              lastWorkingDate: v.lastWorkingDate,
              notes: v.notes,
            });
            setExitOpen(false);
            toast('Resignation started — open More → Resignation & F&F for checklist');
            await load();
            navigateHrStack(navigation, 'HrExitDesk');
          }}
        />
      ) : null}

      {deactivateOpen ? (
        <ConfirmSheet
          visible
          title={`Deactivate ${emp.fullName}?`}
          sub="They will not appear in active lists. Payroll and login may stop."
          warning="Re-activate from web employee edit if needed."
          label="Slide to deactivate"
          onClose={() => setDeactivateOpen(false)}
          onConfirm={async () => {
            await manufacturingApi.hrmDeactivateEmployee(employeeId);
            toast('Employee deactivated');
            navigation.goBack();
          }}
        />
      ) : null}
    </HrShell>
  );
}
