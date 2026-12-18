import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { inclusiveLeaveDays } from '../../lib/leave-days.util';
import { LEAVE_T } from './leave-tokens';
import { formatLeaveDay } from './leave-format';
import { RangeCalendar, pickRangeTap } from './RangeCalendar';
import type { ApplyLeaveInput, LeaveBalanceView, LeaveTypeOption } from './types';

function availabilityLabel(
  type: LeaveTypeOption,
  balance: LeaveBalanceView | undefined,
  pendingDays: number,
): string {
  if (type.isLop) return 'Unpaid — no limit';
  const left = balance ? Math.max(0, balance.remaining - pendingDays) : 0;
  const total = balance?.allotted ?? left;
  return `${left} days available`;
}

export function ApplyLeaveSheet({
  visible,
  onClose,
  types,
  balances,
  pendingByType,
  submitting,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  types: LeaveTypeOption[];
  balances: LeaveBalanceView[];
  pendingByType: Record<string, number>;
  submitting: boolean;
  onSubmit: (input: ApplyLeaveInput) => void;
}) {
  const insets = useSafeAreaInsets();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [typeId, setTypeId] = useState('');
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const selectedType = types.find((t) => t.id === typeId);
  const balance = balances.find((b) => b.typeId === typeId);
  const isLop = selectedType?.isLop ?? false;

  const effectiveEnd = end ?? start;
  const days = start && effectiveEnd ? inclusiveLeaveDays(start, effectiveEnd) : 0;

  const availableAfterPending = balance
    ? Math.max(0, balance.remaining - (pendingByType[typeId] ?? 0))
    : 0;

  const overBalance = !isLop && days > 0 && days > availableAfterPending;
  const canSend = Boolean(typeId && start && reason.trim() && !overBalance && !submitting);

  const summaryStart = start ? formatLeaveDay(start) : 'Pick start date';
  const summaryEnd = end ? formatLeaveDay(end) : '—';

  const reset = () => {
    setTypeId('');
    setStart(null);
    setEnd(null);
    setReason('');
    setYear(now.getFullYear());
    setMonth(now.getMonth());
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const onSelectDate = (iso: string) => {
    const next = pickRangeTap(start, end, iso);
    setStart(next.start);
    setEnd(next.end);
  };

  const typeRows = useMemo(() => types, [types]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: LEAVE_T.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 20,
            paddingTop: insets.top + 12,
            paddingBottom: 12,
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: '800', color: LEAVE_T.ink }}>Apply for leave</Text>
          <Pressable
            onPress={handleClose}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: LEAVE_T.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityLabel="Close"
          >
            <Text style={{ fontSize: 18, color: LEAVE_T.muted, fontWeight: '600' }}>×</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={sectionLabel}>LEAVE TYPE</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {typeRows.map((t) => {
              const on = typeId === t.id;
              const bal = balances.find((b) => b.typeId === t.id);
              const sub = availabilityLabel(t, bal, pendingByType[t.id] ?? 0);
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setTypeId(t.id)}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    padding: 14,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: on ? LEAVE_T.leafBorder : LEAVE_T.line,
                    backgroundColor: on ? LEAVE_T.leafSoft : LEAVE_T.surface,
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '800', color: LEAVE_T.ink }}>{t.name}</Text>
                  <Text style={{ fontSize: 12, color: LEAVE_T.muted, marginTop: 4 }}>({sub})</Text>
                </Pressable>
              );
            })}
          </View>
          {!typeRows.length ? (
            <Text style={{ color: LEAVE_T.muted, marginBottom: 12 }}>No leave types — ask HR to configure on web.</Text>
          ) : null}

          <Text style={[sectionLabel, { marginTop: 20 }]}>DATES</Text>
          <View
            style={{
              backgroundColor: LEAVE_T.surface,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: LEAVE_T.line,
              padding: 14,
            }}
          >
            <RangeCalendar
              year={year}
              month={month}
              onMonthChange={(y, m) => {
                setYear(y);
                setMonth(m);
              }}
              start={start}
              end={end}
              onSelect={onSelectDate}
            />
          </View>

          <View
            style={{
              marginTop: 16,
              backgroundColor: LEAVE_T.surface,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: LEAVE_T.line,
              padding: 14,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: LEAVE_T.muted, fontWeight: '600' }}>Selected</Text>
              <Text style={{ fontWeight: '700', color: LEAVE_T.ink }}>
                {start && end ? `${summaryStart} → ${summaryEnd}` : summaryStart}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: LEAVE_T.muted, fontWeight: '600' }}>Days</Text>
              <Text style={{ fontWeight: '800', color: LEAVE_T.ink }}>{days > 0 ? days : '—'}</Text>
            </View>
            {overBalance ? (
              <Text style={{ fontSize: 12, color: LEAVE_T.rejected, fontWeight: '600' }}>
                Only {availableAfterPending} day(s) available (pending requests counted).
              </Text>
            ) : null}
          </View>

          <Text style={[sectionLabel, { marginTop: 20 }]}>REASON</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Why you need leave"
            placeholderTextColor={LEAVE_T.muted}
            multiline
            style={{
              minHeight: 88,
              borderWidth: 1,
              borderColor: LEAVE_T.line,
              borderRadius: 14,
              padding: 14,
              fontSize: 15,
              color: LEAVE_T.ink,
              textAlignVertical: 'top',
              backgroundColor: LEAVE_T.surface,
            }}
          />

          <Pressable
            disabled={!canSend}
            onPress={() => {
              if (!start || !typeId) return;
              const to = end ?? start;
              onSubmit({
                leaveTypeId: typeId,
                fromDate: start,
                toDate: to,
                days,
                reason: reason.trim(),
              });
            }}
            style={{
              marginTop: 24,
              backgroundColor: LEAVE_T.leaf,
              borderRadius: 16,
              paddingVertical: 16,
              alignItems: 'center',
              opacity: canSend ? 1 : 0.45,
            }}
          >
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>
              {submitting ? 'Sending…' : 'Send request'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const sectionLabel = {
  fontSize: 11,
  fontWeight: '800' as const,
  letterSpacing: 0.8,
  color: LEAVE_T.muted,
  marginBottom: 10,
};
