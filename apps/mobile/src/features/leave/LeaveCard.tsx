import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LEAVE_T } from './leave-tokens';
import { formatLeaveRange, leaveTypeAbbrev } from './leave-format';
import type { LeaveRequestView } from './types';

function statusStyle(status: LeaveRequestView['status']) {
  switch (status) {
    case 'pending':
      return { bg: LEAVE_T.pendingBg, color: LEAVE_T.pending, label: 'PENDING' };
    case 'approved':
      return { bg: LEAVE_T.approvedBg, color: LEAVE_T.approved, label: 'APPROVED' };
    case 'rejected':
      return { bg: LEAVE_T.rejectedBg, color: LEAVE_T.rejected, label: 'REJECTED' };
    case 'cancelled':
      return { bg: LEAVE_T.cancelledBg, color: LEAVE_T.cancelled, label: 'CANCELLED' };
    default:
      return { bg: LEAVE_T.line, color: LEAVE_T.muted, label: status };
  }
}

export function LeaveCard({
  row,
  index,
  onCancel,
}: {
  row: LeaveRequestView;
  index: number;
  onCancel?: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const st = statusStyle(row.status);
  const abbrev = leaveTypeAbbrev(row.typeName, row.typeCode);

  const confirmCancel = () => {
    Alert.alert('Cancel request', 'Withdraw this pending leave request?', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel request',
        style: 'destructive',
        onPress: () => onCancel?.(row.id),
      },
    ]);
  };

  return (
    <Animated.View entering={FadeInDown.delay(index * 40).duration(280)}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={{
          marginBottom: 10,
          backgroundColor: LEAVE_T.surface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: LEAVE_T.line,
          padding: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: LEAVE_T.leafSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontWeight: '800', color: LEAVE_T.leaf, fontSize: 13 }}>{abbrev}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: LEAVE_T.ink }}>
              {formatLeaveRange(row.fromDate, row.toDate, row.days)}
            </Text>
            {open && row.reason ? (
              <Text style={{ fontSize: 13, color: LEAVE_T.muted, marginTop: 8, lineHeight: 18 }}>{row.reason}</Text>
            ) : null}
            {open && row.status === 'pending' && onCancel ? (
              <Pressable
                onPress={confirmCancel}
                style={{
                  marginTop: 12,
                  alignSelf: 'flex-start',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: LEAVE_T.rejected,
                }}
              >
                <Text style={{ fontWeight: '700', color: LEAVE_T.rejected, fontSize: 13 }}>Cancel request</Text>
              </Pressable>
            ) : null}
          </View>
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 8,
              backgroundColor: st.bg,
            }}
          >
            <Text style={{ fontSize: 10, fontWeight: '800', color: st.color, letterSpacing: 0.3 }}>{st.label}</Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}
