import React from 'react';
import { Text, View } from 'react-native';
import { LEAVE_T } from './leave-tokens';
import type { LeaveBalanceView } from './types';
import { BalanceRing } from './BalanceRing';

export function BalanceCard({ balance }: { balance: LeaveBalanceView }) {
  const { isLop, remaining, used, allotted, pendingDays, name } = balance;
  const ringValue = isLop ? used : remaining;
  const progress = isLop || allotted <= 0 ? 0 : remaining / allotted;

  return (
    <View
      style={{
        flex: 1,
        minWidth: '46%',
        backgroundColor: LEAVE_T.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: LEAVE_T.line,
        padding: 14,
        gap: 8,
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: '700', color: LEAVE_T.ink }} numberOfLines={2}>
        {name}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <BalanceRing value={ringValue} progress={progress} active={!isLop && allotted > 0} />
        <View style={{ flex: 1 }}>
          {pendingDays > 0 && !isLop ? (
            <Text style={{ fontSize: 11, fontWeight: '700', color: LEAVE_T.pending, marginBottom: 4 }}>
              {pendingDays}d pending
            </Text>
          ) : null}
          {isLop ? (
            <Text style={{ fontSize: 12, color: LEAVE_T.muted, lineHeight: 17 }}>
              {used} days taken{'\n'}Unpaid
            </Text>
          ) : (
            <Text style={{ fontSize: 12, color: LEAVE_T.muted, lineHeight: 17 }}>
              days left of {allotted}{'\n'}used {used}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
