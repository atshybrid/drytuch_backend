import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ApprovalCard, Btn, ChipRow, EmptyState, FormSheet, PageHeader, Row, RowGroup, Section, toast } from '../ui';
import { ConfirmSheet } from '../ui/sheets';
import { hrEmployeesListQuery } from '../hr-employee-query';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { useBranch } from '../../../lib/branch-context';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type Tab = 'pending' | 'all' | 'balances';

export function HrLeaveDeskScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { branch } = useBranch();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const [tab, setTab] = useState<Tab>('pending');
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [balances, setBalances] = useState<Array<Record<string, unknown>>>([]);
  const [types, setTypes] = useState<Array<{ id: string; name: string }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; label: string }>>([]);
  const [applyOpen, setApplyOpen] = useState(false);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [adjust, setAdjust] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const status = tab === 'pending' ? 'PENDING' : undefined;
      const [reqRes, balRes, typeRes] = await Promise.all([
        manufacturingApi.hrmLeaveRequests(status, tab === 'pending' ? branch?.id : undefined),
        tab === 'balances' ? manufacturingApi.hrmLeaveBalances() : Promise.resolve(null),
        manufacturingApi.hrmLeaveTypes(),
      ]);
      setRequests(unwrapData<{ requests?: Array<Record<string, unknown>> }>(reqRes.data)?.requests ?? []);
      if (balRes) {
        setBalances(unwrapData<{ balances?: Array<Record<string, unknown>> }>(balRes.data)?.balances ?? []);
      }
      const t = unwrapData<{ types?: Array<Record<string, unknown>> }>(typeRes.data)?.types ?? [];
      setTypes(t.map((x) => ({ id: String(x.id), name: String(x.name) })));
    } finally {
      setLoading(false);
    }
  }, [tab, branch?.id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const openApply = async () => {
    try {
      const res = await manufacturingApi.hrmEmployees(
        hrEmployeesListQuery({ activeOnly: true }) as Record<string, unknown>,
      );
      const emps = unwrapData<{ employees?: Array<Record<string, unknown>> }>(res.data)?.employees ?? [];
      setEmployees(
        emps.map((e) => ({
          id: String(e.id),
          label: `${String(e.fullName ?? 'Employee')} · ${String(e.employeeCode ?? '')}`.trim(),
        })),
      );
    } catch {
      setEmployees([]);
    }
    setApplyOpen(true);
  };

  const reviewLeave = async (id: string, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    await manufacturingApi.reviewHrmLeaveRequest(id, {
      status,
      rejectionReason: reason,
      retailBranchId: branch?.id,
    });
    toast(status === 'APPROVED' ? 'Approved' : 'Declined');
    await load();
  };

  const revoke = async (id: string, reason: string) => {
    await manufacturingApi.hrmRevokeLeave(id, reason);
    toast('Leave revoked');
    await load();
  };

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <PageHeader title="Leave" sub="Company requests & balances" onBack={() => navigation.goBack()} />
        <Row
          title="Leave policies"
          sub="Role rules & init balances"
          chevron
          onPress={() => {
            const parent = navigation.getParent();
            if (parent) parent.navigate('HrLeavePolicies' as never);
          }}
        />
        <ChipRow
          items={[
            { key: 'pending', label: 'Pending' },
            { key: 'all', label: 'All requests' },
            { key: 'balances', label: 'Balances' },
          ]}
          value={tab}
          onChange={(k) => setTab(k as Tab)}
        />
        {canEdit && tab !== 'balances' ? (
          <Btn kind="primary" label="Apply on behalf" onPress={() => void openApply()} />
        ) : null}

        {tab === 'balances' ? (
          <>
            {!balances.length && !loading ? <EmptyState title="No balances" body="Init balances from web or init action." /> : null}
            <RowGroup>
              {balances.map((b) => {
                const lt = b.leaveType as { name?: string } | undefined;
                const emp = b.employee as { fullName?: string } | undefined;
                return (
                  <Row
                    key={String(b.id)}
                    title={emp?.fullName ?? 'Employee'}
                    sub={lt?.name ?? 'Leave type'}
                    right={`${b.remaining ?? 0} left`}
                    chevron={canEdit}
                    onPress={
                      canEdit
                        ? () => setAdjust({ id: String(b.id), name: `${emp?.fullName} · ${lt?.name}` })
                        : undefined
                    }
                  />
                );
              })}
            </RowGroup>
          </>
        ) : (
          <>
            {!requests.length && !loading ? <EmptyState /> : null}
            {tab === 'pending' &&
              requests.map((r) => {
                const emp = r.employee as { fullName?: string } | undefined;
                const lt = r.leaveType as { name?: string } | undefined;
                return (
                  <ApprovalCard
                    key={String(r.id)}
                    avatar={emp?.fullName?.[0]}
                    title={emp?.fullName ?? 'Request'}
                    lines={[`${lt?.name} · ${String(r.fromDate ?? '').slice(0, 10)} → ${String(r.toDate ?? '').slice(0, 10)}`]}
                    onApprove={() => void reviewLeave(String(r.id), 'APPROVED')}
                    onReject={() => void reviewLeave(String(r.id), 'REJECTED', 'Declined on leave desk')}
                  />
                );
              })}
            {tab === 'all' &&
              requests.map((r) => {
                const emp = r.employee as { fullName?: string } | undefined;
                return (
                  <Row
                    key={String(r.id)}
                    title={emp?.fullName ?? 'Request'}
                    sub={`${String(r.status)} · ${String(r.fromDate ?? '').slice(0, 10)}`}
                    chevron={canEdit && r.status === 'APPROVED'}
                    onPress={canEdit && r.status === 'APPROVED' ? () => setRevokeId(String(r.id)) : undefined}
                  />
                );
              })}
          </>
        )}
      </ScrollView>

      {applyOpen ? (
        <FormSheet
          visible
          title="Leave on behalf"
          fields={[
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: employees.map((e) => ({ value: e.id, label: e.label })),
              initial: employees[0]?.id,
            },
            {
              key: 'leaveTypeId',
              label: 'Leave type',
              type: 'select',
              required: true,
              selectItems: types.map((t) => ({ value: t.id, label: t.name })),
              initial: types[0]?.id,
            },
            { key: 'fromDate', label: 'From (YYYY-MM-DD)', required: true },
            { key: 'toDate', label: 'To (YYYY-MM-DD)', required: true },
            { key: 'days', label: 'Days', type: 'number', required: true, initial: '1' },
            { key: 'reason', label: 'Reason', type: 'area' },
          ]}
          cta="Submit request"
          onClose={() => setApplyOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmApplyLeaveOnBehalf({
              employeeId: v.employeeId.trim(),
              leaveTypeId: v.leaveTypeId,
              fromDate: v.fromDate,
              toDate: v.toDate,
              days: Number(v.days),
              reason: v.reason,
            });
            setApplyOpen(false);
            toast('Leave submitted');
            await load();
          }}
        />
      ) : null}

      {revokeId ? (
        <ConfirmSheet
          visible
          title="Revoke approved leave?"
          sub="Employee balance will be restored."
          label="Slide to revoke"
          onClose={() => setRevokeId(null)}
          onConfirm={async () => {
            await revoke(revokeId, 'Revoked by HR on mobile');
            setRevokeId(null);
          }}
        />
      ) : null}

      {adjust ? (
        <FormSheet
          visible
          title={`Adjust balance · ${adjust.name}`}
          fields={[{ key: 'allotted', label: 'Allotted days', type: 'number', required: true }]}
          cta="Save balance"
          onClose={() => setAdjust(null)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmAdjustLeaveBalance(adjust.id, Number(v.allotted));
            setAdjust(null);
            toast('Balance updated');
            await load();
          }}
        />
      ) : null}
    </HrShell>
  );
}
