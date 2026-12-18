import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  ApprovalCard,
  Btn,
  ChipRow,
  EmptyState,
  FormSheet,
  PageHeader,
  Row,
  RowGroup,
  toast,
} from '../ui';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { useHrPickLists } from '../hooks/useHrPickLists';
import { HrShell, useHrStackScrollPadding } from '../HrShell';
import { todayIso } from '../../../lib/format';

type Status = 'PENDING' | 'APPROVED' | 'REJECTED';

export function HrMovementsScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const [status, setStatus] = useState<Status>('PENDING');
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const { employees, branches, loadEmployees, loadBranches } = useHrPickLists();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.hrmEmployeeMovements(status);
      setRows(unwrapData<{ movements?: Array<Record<string, unknown>> }>(res.data)?.movements ?? []);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openCreate = async () => {
    await Promise.all([loadEmployees(), loadBranches()]);
    setCreateOpen(true);
  };

  const review = async (id: string, ok: boolean, reason?: string) => {
    if (ok) await manufacturingApi.hrmApproveMovement(id);
    else await manufacturingApi.hrmRejectMovement(id, reason ?? 'Rejected');
    toast(ok ? 'Movement approved' : 'Movement rejected');
    await load();
  };

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <PageHeader title="Employee movements" sub="Transfer & deputation" onBack={() => navigation.goBack()} />
        {canEdit ? <Btn kind="primary" label="New movement" onPress={() => void openCreate()} /> : null}
        <ChipRow
          items={[
            { key: 'PENDING', label: 'Pending' },
            { key: 'APPROVED', label: 'Approved' },
            { key: 'REJECTED', label: 'Rejected' },
          ]}
          value={status}
          onChange={(k) => setStatus(k as Status)}
        />
        {!rows.length && !loading ? <EmptyState title="No movements" body="Create a transfer or deputation." /> : null}
        {status === 'PENDING'
          ? rows.map((m) => {
              const emp = m.employee as { fullName?: string; employeeCode?: string } | undefined;
              const to = m.toRetailBranch as { name?: string } | undefined;
              return (
                <ApprovalCard
                  key={String(m.id)}
                  title={emp?.fullName ?? 'Employee'}
                  lines={[
                    `${String(m.movementType)} → ${to?.name ?? 'branch'}`,
                    `From ${String(m.startDate ?? '').slice(0, 10)}`,
                    emp?.employeeCode ?? '',
                  ].filter(Boolean)}
                  onApprove={() => void review(String(m.id), true)}
                  onReject={() => void review(String(m.id), false, 'Rejected on mobile')}
                />
              );
            })
          : (
            <RowGroup>
              {rows.map((m) => {
                const emp = m.employee as { fullName?: string } | undefined;
                return (
                  <Row
                    key={String(m.id)}
                    title={emp?.fullName ?? 'Movement'}
                    sub={`${String(m.status)} · ${String(m.movementType)}`}
                  />
                );
              })}
            </RowGroup>
          )}
      </ScrollView>

      {createOpen ? (
        <FormSheet
          visible
          title="New movement"
          fields={[
            {
              key: 'movementType',
              label: 'Type',
              type: 'select',
              required: true,
              options: ['TRANSFER', 'DEPUTATION'],
              initial: 'TRANSFER',
            },
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: employees,
              initial: employees[0]?.value,
            },
            {
              key: 'toRetailBranchId',
              label: 'To outlet',
              type: 'select',
              required: true,
              selectItems: branches,
              initial: branches[0]?.value,
            },
            {
              key: 'fromRetailBranchId',
              label: 'From outlet (optional)',
              type: 'select',
              selectItems: [{ value: '', label: '—' }, ...branches],
              initial: '',
            },
            {
              key: 'staffRole',
              label: 'Role at outlet',
              type: 'select',
              options: ['MANAGER', 'SALES', 'ASSISTANT'],
              initial: 'SALES',
            },
            { key: 'startDate', label: 'Start date', required: true, initial: todayIso() },
            { key: 'endDate', label: 'End date (deputation)', initial: '' },
            { key: 'notes', label: 'Notes', type: 'area' },
          ]}
          cta="Submit for approval"
          onClose={() => setCreateOpen(false)}
          onSubmit={async (v) => {
            await manufacturingApi.hrmCreateEmployeeMovement({
              movementType: v.movementType,
              employeeId: v.employeeId,
              toRetailBranchId: v.toRetailBranchId,
              ...(v.fromRetailBranchId ? { fromRetailBranchId: v.fromRetailBranchId } : {}),
              staffRole: v.staffRole,
              startDate: v.startDate,
              ...(v.movementType === 'DEPUTATION' && v.endDate ? { endDate: v.endDate } : {}),
              ...(v.notes?.trim() ? { notes: v.notes.trim() } : {}),
            });
            setCreateOpen(false);
            toast('Movement submitted');
            setStatus('PENDING');
            await load();
          }}
        />
      ) : null}
    </HrShell>
  );
}
