import React, { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../../components/mfg-icons';
import { LoadingState } from '../../components/ui';
import { LEAVE_T } from './leave-tokens';
import { BalanceCard } from './BalanceCard';
import { LeaveCard } from './LeaveCard';
import { ApplyLeaveSheet } from './ApplyLeaveSheet';
import { pendingByTypeFromData } from './useLeaveAdapter';
import type { ApplyLeaveInput, LeaveFilter, LeaveScreenData } from './types';

const FILTERS: Array<{ key: LeaveFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'cancelled', label: 'Cancelled' },
];

export function MyLeaveScreen({
  data,
  loading,
  refreshing,
  onRefresh,
  onBack,
  onApply,
  onCancel,
}: {
  data: LeaveScreenData | null;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onBack?: () => void;
  onApply: (input: ApplyLeaveInput) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<LeaveFilter>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const counts = useMemo(() => {
    const reqs = data?.requests ?? [];
    return {
      all: reqs.length,
      pending: reqs.filter((r) => r.status === 'pending').length,
      approved: reqs.filter((r) => r.status === 'approved').length,
      rejected: reqs.filter((r) => r.status === 'rejected').length,
      cancelled: reqs.filter((r) => r.status === 'cancelled').length,
    };
  }, [data?.requests]);

  const filtered = useMemo(() => {
    const reqs = data?.requests ?? [];
    if (filter === 'all') return reqs;
    return reqs.filter((r) => r.status === filter);
  }, [data?.requests, filter]);

  const pendingByType = pendingByTypeFromData(data);

  const submit = async (input: ApplyLeaveInput) => {
    setSubmitting(true);
    try {
      await onApply(input);
      setSheetOpen(false);
      Alert.alert('Submitted', 'HR will review your leave request.');
    } catch (e) {
      Alert.alert('Could not submit', e instanceof Error ? e.message : 'Try again');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) {
    return <LoadingState message="Loading leave…" />;
  }

  const balances = data?.balances ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: LEAVE_T.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={10} style={{ marginBottom: 8, alignSelf: 'flex-start' }}>
            <View style={{ transform: [{ rotate: '90deg' }] }}>
              <MfgIcon name="chevron-down" size={22} color={LEAVE_T.ink} />
            </View>
          </Pressable>
        ) : null}
        <Text style={{ fontSize: 32, fontWeight: '800', color: LEAVE_T.ink, letterSpacing: -0.5 }}>My leave</Text>
        <Text style={{ fontSize: 14, color: LEAVE_T.muted, marginTop: 4 }}>
          {data?.employeeLabel ?? 'Employee'} · balances & requests
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={sectionLabel}>BALANCES</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          {balances.length ? (
            balances.map((b) => <BalanceCard key={b.balanceId} balance={b} />)
          ) : (
            <Text style={{ color: LEAVE_T.muted, fontSize: 13 }}>No leave balance yet — HR may allot annual days on web.</Text>
          )}
        </View>

        <Text style={sectionLabel}>LEAVE HISTORY</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            const n = counts[f.key];
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 20,
                  backgroundColor: on ? LEAVE_T.leaf : LEAVE_T.surface,
                  borderWidth: 1,
                  borderColor: on ? LEAVE_T.leaf : LEAVE_T.line,
                }}
              >
                <Text style={{ fontWeight: '700', fontSize: 13, color: on ? '#fff' : LEAVE_T.ink }}>
                  {f.label} ({n})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filtered.length ? (
          filtered.map((r, i) => (
            <LeaveCard
              key={r.id}
              row={r}
              index={i}
              onCancel={
                r.status === 'pending'
                  ? async (id) => {
                      try {
                        await onCancel(id);
                      } catch (e) {
                        Alert.alert('Could not cancel', e instanceof Error ? e.message : 'Try again');
                      }
                    }
                  : undefined
              }
            />
          ))
        ) : (
          <Text style={{ color: LEAVE_T.muted, textAlign: 'center', marginTop: 24 }}>No requests in this filter.</Text>
        )}
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 20,
          right: 20,
          bottom: insets.bottom + 16,
        }}
      >
        <Pressable
          onPress={() => setSheetOpen(true)}
          style={{
            backgroundColor: LEAVE_T.leaf,
            borderRadius: 16,
            paddingVertical: 16,
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>+ Apply for leave</Text>
        </Pressable>
      </View>

      <ApplyLeaveSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        types={data?.types ?? []}
        balances={data?.balances ?? []}
        pendingByType={pendingByType}
        submitting={submitting}
        onSubmit={(input) => void submit(input)}
      />
    </View>
  );
}

const sectionLabel = {
  fontSize: 11,
  fontWeight: '800' as const,
  letterSpacing: 0.8,
  color: LEAVE_T.muted,
  marginBottom: 10,
};
