import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ApprovalCard, Btn, ChipRow, EmptyState, FormSheet, PageHeader, Row, toast } from '../ui';
import { canApproveCorrection } from '../hrRules';
import { manufacturingApi } from '../../../lib/api';
import { useBranch } from '../../../lib/branch-context';
import { getUserPermissions, mfgCanLeaveApprove } from '../../../lib/branch-permissions';
import { useAuth } from '../../../lib/auth-context';
import { permissionsToHrPerms, isHrAdminNavUser } from '../permissions';
import { useHrInboxData } from '../adapters/useHrInboxData';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type Segment = 'leave' | 'face' | 'corrections' | 'flags' | 'movements' | 'staff' | 'exit';

export function HrInboxScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const { branch } = useBranch();
  const { user } = useAuth();
  const perms = getUserPermissions(user);
  const hrPerms = permissionsToHrPerms(perms);
  const canLeave = mfgCanLeaveApprove(perms);
  const canCorrect = canApproveCorrection(hrPerms);
  const canManage = hrPerms.manage || hrPerms.mfgManage;
  const companyWide = isHrAdminNavUser(user, branch?.deskRole ?? null);
  const inboxBranchId = companyWide ? undefined : branch?.id;
  const [seg, setSeg] = useState<Segment>('leave');
  const [declineLeave, setDeclineLeave] = useState<{ id: string } | null>(null);
  const [rejectStaffTarget, setRejectStaffTarget] = useState<{ branchId: string; employeeId: string } | null>(null);

  const {
    loading,
    counts,
    leaveRows,
    faceRows,
    correctionRows,
    flagRows,
    movementRows,
    staffRows,
    exitRows,
    refresh,
    setLeaveRows,
    setFaceRows,
    setCorrectionRows,
    setFlagRows,
    setMovementRows,
    setStaffRows,
    setExitRows,
  } = useHrInboxData(inboxBranchId);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const approveLeave = async (id: string) => {
    const prev = leaveRows;
    setLeaveRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.reviewHrmLeaveRequest(id, { status: 'APPROVED', retailBranchId: branch?.id });
      toast('Leave approved');
      await refresh();
    } catch (e) {
      setLeaveRows(prev);
      toast(e instanceof Error ? e.message : 'Could not approve');
    }
  };

  const rejectLeave = async (id: string, reason: string) => {
    const prev = leaveRows;
    setLeaveRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.reviewHrmLeaveRequest(id, {
        status: 'REJECTED',
        rejectionReason: reason,
        retailBranchId: branch?.id,
      });
      toast('Leave declined');
      await refresh();
    } catch (e) {
      setLeaveRows(prev);
      toast(e instanceof Error ? e.message : 'Could not decline');
    }
  };

  const reviewFace = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    const prev = faceRows;
    setFaceRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.hrmReviewFaceEnrollment(id, decision);
      toast(decision === 'APPROVED' ? 'Face approved' : 'Face rejected');
      await refresh();
    } catch (e) {
      setFaceRows(prev);
      toast(e instanceof Error ? e.message : 'Review failed');
    }
  };

  const reviewCorrection = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const prev = correctionRows;
    setCorrectionRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.hrmReviewAttendanceCorrection(id, { status });
      toast(status === 'APPROVED' ? 'Correction approved' : 'Correction rejected');
      await refresh();
    } catch (e) {
      setCorrectionRows(prev);
      toast(e instanceof Error ? e.message : 'Could not update');
    }
  };

  const dismissFlag = async (id: string) => {
    const prev = flagRows;
    setFlagRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.hrmReviewAttendanceFlag(id);
      toast('Flag reviewed');
      await refresh();
    } catch (e) {
      setFlagRows(prev);
      toast(e instanceof Error ? e.message : 'Could not review');
    }
  };

  const approveMovement = async (id: string) => {
    const prev = movementRows;
    setMovementRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.hrmApproveMovement(id);
      toast('Movement approved');
      await refresh();
    } catch (e) {
      setMovementRows(prev);
      toast(e instanceof Error ? e.message : 'Approve failed');
    }
  };

  const rejectMovement = async (id: string, reason: string) => {
    const prev = movementRows;
    setMovementRows((r) => r.filter((x) => String(x.id) !== id));
    try {
      await manufacturingApi.hrmRejectMovement(id, reason);
      toast('Movement rejected');
      await refresh();
    } catch (e) {
      setMovementRows(prev);
      toast(e instanceof Error ? e.message : 'Reject failed');
    }
  };

  const approveStaff = async (branchId: string, employeeId: string) => {
    const prev = staffRows;
    setStaffRows((r) => r.filter((x) => String(x.branchId) !== branchId || String((x.employee as { id?: string })?.id) !== employeeId));
    try {
      await manufacturingApi.hrmApproveBranchStaff(branchId, employeeId);
      toast('Staff approved');
      await refresh();
    } catch (e) {
      setStaffRows(prev);
      toast(e instanceof Error ? e.message : 'Approve failed');
    }
  };

  const rejectStaff = async (branchId: string, employeeId: string, reason: string) => {
    const prev = staffRows;
    setStaffRows((r) => r.filter((x) => String(x.branchId) !== branchId || String((x.employee as { id?: string })?.id) !== employeeId));
    try {
      await manufacturingApi.hrmRejectBranchStaff(branchId, employeeId, reason);
      toast('Staff rejected');
      await refresh();
    } catch (e) {
      setStaffRows(prev);
      toast(e instanceof Error ? e.message : 'Reject failed');
    }
  };

  const segmentEmpty =
    (seg === 'leave' && !leaveRows.length) ||
    (seg === 'face' && !faceRows.length) ||
    (seg === 'corrections' && !correctionRows.length) ||
    (seg === 'flags' && !flagRows.length) ||
    (seg === 'movements' && !movementRows.length) ||
    (seg === 'staff' && !staffRows.length) ||
    (seg === 'exit' && !exitRows.length);

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
      >
        <PageHeader title="HR inbox" sub={companyWide ? 'All branches · pending approvals' : `${branch?.name ?? 'Branch'} only`} onBack={() => navigation.goBack()} />
        <ChipRow
          items={[
            { key: 'leave', label: 'Leave', count: counts.leave || undefined },
            { key: 'face', label: 'Faces', count: counts.face || undefined },
            { key: 'corrections', label: 'Fix', count: counts.corrections || undefined },
            { key: 'flags', label: 'Flags', count: counts.flags || undefined },
            { key: 'movements', label: 'Moves', count: counts.movements || undefined },
            { key: 'staff', label: 'Staff', count: counts.staff || undefined },
            { key: 'exit', label: 'Exit', count: counts.exit || undefined },
          ]}
          value={seg}
          onChange={(k) => setSeg(k as Segment)}
        />
        {!loading && segmentEmpty ? <EmptyState /> : null}

        {seg === 'leave' &&
          leaveRows.map((r) => {
            const emp = r.employee as { fullName?: string } | undefined;
            const lt = r.leaveType as { name?: string } | undefined;
            return (
              <ApprovalCard
                key={String(r.id)}
                avatar={emp?.fullName?.[0]}
                title={emp?.fullName ?? 'Leave request'}
                lines={[
                  `${lt?.name ?? 'Leave'} · ${String(r.fromDate ?? '').slice(0, 10)} → ${String(r.toDate ?? '').slice(0, 10)}`,
                  `${r.days ?? 0} day(s)`,
                ]}
                locked={!canLeave ? 'Needs approve permission' : undefined}
                onApprove={() => void approveLeave(String(r.id))}
                onReject={() => setDeclineLeave({ id: String(r.id) })}
              />
            );
          })}

        {seg === 'face' &&
          faceRows.map((r) => {
            const emp = r.employee as { fullName?: string } | undefined;
            return (
              <ApprovalCard
                key={String(r.id)}
                avatar={emp?.fullName?.[0]}
                title={emp?.fullName ?? 'Face enrollment'}
                lines={['Pending HR review']}
                locked={!canManage ? 'Needs hrm.manage' : undefined}
                onApprove={() => void reviewFace(String(r.id), 'APPROVED')}
                onReject={() => void reviewFace(String(r.id), 'REJECTED')}
              />
            );
          })}

        {seg === 'corrections' &&
          correctionRows.map((r) => {
            const emp = r.employee as { fullName?: string } | undefined;
            return (
              <ApprovalCard
                key={String(r.id)}
                avatar={emp?.fullName?.[0]}
                title={emp?.fullName ?? 'Correction'}
                lines={[String(r.reason ?? ''), String(r.workDate ?? '').slice(0, 10)]}
                locked={!canCorrect ? 'Needs attendance.approve or HR manage' : undefined}
                onApprove={() => void reviewCorrection(String(r.id), 'APPROVED')}
                onReject={() => void reviewCorrection(String(r.id), 'REJECTED')}
              />
            );
          })}

        {seg === 'flags' &&
          flagRows.map((r) => {
            const emp = r.employee as { fullName?: string } | undefined;
            return (
              <ApprovalCard
                key={String(r.id)}
                avatar={emp?.fullName?.[0]}
                title={emp?.fullName ?? 'Attendance flag'}
                lines={[String(r.flagType ?? ''), String(r.message ?? '')]}
                approveLabel="Mark reviewed"
                rejectLabel="Dismiss"
                locked={!canManage ? 'Needs hrm.manage' : undefined}
                onApprove={() => void dismissFlag(String(r.id))}
                onReject={() => void dismissFlag(String(r.id))}
              />
            );
          })}

        {seg === 'movements' &&
          movementRows.map((r) => {
            const emp = r.employee as { fullName?: string } | undefined;
            return (
              <ApprovalCard
                key={String(r.id)}
                avatar={emp?.fullName?.[0]}
                title={emp?.fullName ?? 'Branch movement'}
                lines={[String(r.movementType ?? ''), String(r.status ?? '')]}
                locked={!canManage ? 'Needs hrm.manage' : undefined}
                onApprove={() => void approveMovement(String(r.id))}
                rejectLabel="Decline"
                onReject={() => void rejectMovement(String(r.id), 'Declined by HR')}
              />
            );
          })}

        {seg === 'staff' &&
          staffRows.map((r) => {
            const emp = (r.employee ?? {}) as { id?: string; fullName?: string };
            const branchId = String(r.branchId ?? r.retailBranchId ?? '');
            return (
              <ApprovalCard
                key={String(r.id ?? `${branchId}-${emp.id}`)}
                avatar={emp.fullName?.[0]}
                title={emp.fullName ?? 'New staff'}
                lines={[String(r.branchName ?? branch?.name ?? 'Branch'), String(r.staffRole ?? '')]}
                locked={!canManage ? 'Needs hrm.manage' : undefined}
                onApprove={() => void approveStaff(branchId, String(emp.id))}
                onReject={() => setRejectStaffTarget({ branchId, employeeId: String(emp.id) })}
              />
            );
          })}

        {seg === 'exit' ? (
          <>
            <Btn
              kind="secondary"
              label="Open exit desk"
              onPress={() => {
                const parent = navigation.getParent();
                if (parent) parent.navigate('HrExitDesk' as never);
              }}
            />
            {exitRows.map((r) => {
              const emp = r.employee as { fullName?: string } | undefined;
              return (
                <Row
                  key={String(r.id)}
                  title={emp?.fullName ?? 'Exit in progress'}
                  sub={`Last day ${String(r.lastWorkingDate ?? '').slice(0, 10)}`}
                  chevron
                  onPress={() => {
                    const parent = navigation.getParent();
                    if (parent) parent.navigate('HrExitDesk' as never);
                  }}
                />
              );
            })}
          </>
        ) : null}
      </ScrollView>

      {declineLeave ? (
        <FormSheet
          visible
          title="Decline leave"
          fields={[{ key: 'reason', label: 'Reason', required: true, type: 'area' }]}
          cta="Decline request"
          onClose={() => setDeclineLeave(null)}
          onSubmit={async (v) => {
            await rejectLeave(declineLeave.id, v.reason.trim());
            setDeclineLeave(null);
          }}
        />
      ) : null}
      {rejectStaffTarget ? (
        <FormSheet
          visible
          title="Reject staff assignment"
          fields={[{ key: 'reason', label: 'Reason', required: true, type: 'area' }]}
          cta="Reject assignment"
          onClose={() => setRejectStaffTarget(null)}
          onSubmit={async (v) => {
            await rejectStaff(rejectStaffTarget.branchId, rejectStaffTarget.employeeId, v.reason.trim());
            setRejectStaffTarget(null);
          }}
        />
      ) : null}
    </HrShell>
  );
}
