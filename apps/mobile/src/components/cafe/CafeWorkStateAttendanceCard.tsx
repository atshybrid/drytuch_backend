import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import type { AuthenticatedUser } from '@gumasta/types';
import type { CafeStackParamList } from '../../navigation/types';
import { useCafeCounterGate } from '../../lib/cafe-counter-gate-context';
import { cafeCanSelfAttendance } from '../../lib/cafe-permissions';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';

type Props = {
  navigation: NativeStackNavigationProp<CafeStackParamList>;
  user: AuthenticatedUser | null;
};

function attendanceLabel(status: string): { title: string; hint: string; tone: string } {
  switch (status) {
    case 'CHECKED_IN':
      return {
        title: 'Checked in',
        hint: 'You can open the counter and bill.',
        tone: '#15803d',
      };
    case 'CHECKED_OUT':
      return {
        title: 'Checked out',
        hint: 'Shift ended for today.',
        tone: '#64748b',
      };
    case 'NOT_CHECKED_IN':
      return {
        title: 'Not checked in',
        hint: 'Check in with a face photo before counter work.',
        tone: '#c2410c',
      };
    case 'NOT_LINKED':
      return {
        title: 'Attendance not linked',
        hint: 'Your login mobile must match an active employee on the staff roster (with face photo enrolled).',
        tone: '#b45309',
      };
    default:
      return {
        title: 'My attendance',
        hint: 'Check in with face verification for today’s shift.',
        tone: '#64748b',
      };
  }
}

export function CafeWorkStateAttendanceCard({ navigation, user }: Props) {
  const { attendanceStatus, counterUiLabel, workState, loading, refresh } = useCafeCounterGate();
  const [rosterLinked, setRosterLinked] = useState<boolean | null>(null);
  const [faceReady, setFaceReady] = useState<boolean | null>(null);

  const canShow = cafeCanSelfAttendance(user);
  const staffFromWorkState = Boolean(workState?.staff?.id);

  useFocusEffect(
    useCallback(() => {
      if (!canShow) return;
      let cancelled = false;
      void (async () => {
        try {
          const res = await cafeApi.attendanceMe();
          const ctx = unwrapData<{
            staff?: { hasFaceEnrollment?: boolean };
          }>(res.data);
          if (cancelled) return;
          setRosterLinked(true);
          setFaceReady(Boolean(ctx.staff?.hasFaceEnrollment));
        } catch {
          if (!cancelled) {
            setRosterLinked(staffFromWorkState ? true : false);
            setFaceReady(null);
          }
        }
      })();
      void refresh();
      return () => {
        cancelled = true;
      };
    }, [canShow, refresh, staffFromWorkState]),
  );

  if (!canShow) return null;
  if (workState?.role === 'owner') return null;

  const effectiveStatus =
    attendanceStatus === 'NOT_LINKED' && rosterLinked === true
      ? 'NOT_CHECKED_IN'
      : attendanceStatus === 'NOT_LINKED' && rosterLinked === false
        ? 'NOT_LINKED'
        : attendanceStatus;

  const meta = attendanceLabel(effectiveStatus);
  const showCheckIn = effectiveStatus === 'NOT_CHECKED_IN';
  const showCheckOut = effectiveStatus === 'CHECKED_IN';
  const showSetup = effectiveStatus === 'NOT_LINKED' || faceReady === false;

  return (
    <Card mode="elevated" style={{ marginBottom: 12, borderRadius: 14, borderWidth: 1, borderColor: '#e7e5e4' }}>
      <Card.Content>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text variant="titleSmall" style={{ fontWeight: '800', color: meta.tone }}>
              {meta.title}
            </Text>
            <Text variant="bodySmall" style={{ marginTop: 4, opacity: 0.75 }}>
              {loading && effectiveStatus === 'NOT_LINKED'
                ? 'Loading attendance…'
                : meta.hint}
            </Text>
            {faceReady === false ? (
              <Text variant="bodySmall" style={{ marginTop: 6, color: '#b45309' }}>
                Submit face from My attendance — cafe admin approves (not shift manager).
              </Text>
            ) : null}
            {counterUiLabel ? (
              <Text variant="labelMedium" style={{ marginTop: 8, fontWeight: '700', opacity: 0.85 }}>
                {counterUiLabel}
              </Text>
            ) : null}
          </View>
        </View>
        {showCheckIn || showCheckOut ? (
          <Button
            mode={showCheckIn ? 'contained' : 'outlined'}
            icon={showCheckIn ? 'login' : 'logout'}
            style={{ marginTop: 12, borderRadius: 10 }}
            onPress={() => navigation.navigate('CafeSelfAttendance')}
          >
            {showCheckIn ? 'Check in with face' : 'Check out with face'}
          </Button>
        ) : null}
        {showSetup && !showCheckIn && !showCheckOut ? (
          <Button
            mode="outlined"
            icon="account-alert"
            style={{ marginTop: 12, borderRadius: 10 }}
            onPress={() => navigation.navigate('CafeSelfAttendance')}
          >
            Open attendance setup
          </Button>
        ) : null}
      </Card.Content>
    </Card>
  );
}
