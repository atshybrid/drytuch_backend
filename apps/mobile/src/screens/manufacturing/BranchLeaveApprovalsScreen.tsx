import React, { useCallback, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { HrmChipRow, HrmScreenHeader } from '../../components/branch-hrm-ui';
import { LeaveRequestCard, type LeaveRequestRow } from '../../components/branch-leave-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState, Screen } from '../../components/ui';

type Filter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

function mapLeaveRow(r: Record<string, unknown>): LeaveRequestRow {
  const emp = r.employee as { fullName?: string; employeeCode?: string } | undefined;
  const lt = r.leaveType as { name?: string } | undefined;
  return {
    id: String(r.id),
    status: String(r.status ?? 'PENDING'),
    fromDate: String(r.fromDate ?? ''),
    toDate: String(r.toDate ?? ''),
    days: Number(r.days ?? 0),
    reason: r.reason != null ? String(r.reason) : null,
    leaveTypeName: lt?.name,
    employeeName: emp?.fullName,
    employeeCode: emp?.employeeCode,
  };
}

export function BranchLeaveApprovalsScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [rows, setRows] = useState<LeaveRequestRow[]>([]);

  const load = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const status = filter === 'ALL' ? undefined : filter;
      const res = await manufacturingApi.hrmLeaveRequests(status, branch.id);
      const data = unwrapData<{ requests?: Array<Record<string, unknown>> }>(res.data);
      setRows((data.requests ?? []).map(mapLeaveRow));
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branch?.id, filter]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    void load();
  }, [load]));

  const review = (row: LeaveRequestRow, status: 'APPROVED' | 'REJECTED', rejectionReason?: string) => {
    if (!branch?.id) return;
    void (async () => {
      try {
        await manufacturingApi.reviewHrmLeaveRequest(row.id, {
          status,
          rejectionReason,
          retailBranchId: branch.id,
        });
        Alert.alert(status === 'APPROVED' ? 'Approved' : 'Rejected', `${row.employeeName ?? 'Staff'} — ${row.leaveTypeName ?? 'leave'}`);
        await load();
      } catch (e) {
        Alert.alert('Failed', e instanceof Error ? e.message : 'Could not update request');
      }
    })();
  };

  const onReview = (row: LeaveRequestRow) => {
    if (row.status !== 'PENDING') return;
    Alert.alert(
      row.employeeName ?? 'Leave request',
      `${row.leaveTypeName ?? 'Leave'} · ${row.fromDate.slice(0, 10)} → ${row.toDate.slice(0, 10)} (${row.days}d)${row.reason ? `\n\n${row.reason}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: () => review(row, 'REJECTED', 'Rejected by branch manager'),
        },
        { text: 'Approve', onPress: () => review(row, 'APPROVED') },
      ],
    );
  };

  if (loading && !rows.length) return <LoadingState message="Loading team leave…" />;

  return (
    <Screen
      scroll
      style={tradeDeskScreenStyle()}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={TRADE_DESK.forest} />}
    >
      <HrmScreenHeader
        title="Team leave"
        subtitle={`${branch?.name ?? 'Branch'} · approve or reject`}
        onBack={() => navigation.goBack()}
      />

      <View style={{ marginBottom: 12 }}>
        <HrmChipRow
          options={['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const}
          value={filter}
          onChange={(v) => setFilter(v)}
        />
      </View>

      {rows.length ? (
        rows.map((r) => (
          <LeaveRequestCard
            key={r.id}
            row={r}
            showEmployee
            onPress={r.status === 'PENDING' ? () => onReview(r) : undefined}
          />
        ))
      ) : (
        <EmptyState message={filter === 'PENDING' ? 'No pending leave for this branch' : 'No requests in this filter'} />
      )}
    </Screen>
  );
}
