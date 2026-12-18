import React, { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Snackbar } from 'react-native-paper';
import { CafeStaffAttendanceDesk, type AttendanceStaffRow } from '../../../components/cafe/CafeStaffAttendanceDesk';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../lib/auth-context';
import { cafeCanAttendanceOps } from '../../../lib/cafe-permissions';
import { uploadStaffFaceEnrollment } from '../../../lib/cafe-staff-face-photo';

export function CafeStaffAttendanceScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canManage = cafeCanAttendanceOps(user);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState('');
  const [staff, setStaff] = useState<AttendanceStaffRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.todayAttendance();
      const att = unwrapData<{ date?: string; staff?: AttendanceStaffRow[] }>(res.data);
      setDate(att.date ?? '');
      setStaff(att.staff ?? []);
    } catch {
      setStaff([]);
      setSnack('Could not load attendance');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function checkIn(staffId: string) {
    setBusy(staffId);
    try {
      await cafeApi.markAttendance({ staffId });
      setSnack('Checked in');
      await load();
    } catch {
      setSnack('Check-in failed');
    } finally {
      setBusy(null);
    }
  }

  async function checkOut(staffId: string) {
    setBusy(staffId);
    try {
      await cafeApi.markAttendance({ staffId, checkOut: new Date().toISOString() });
      setSnack('Checked out');
      await load();
    } catch {
      setSnack('Check-out failed');
    } finally {
      setBusy(null);
    }
  }

  if (loading && !staff.length) return <LoadingState />;

  return (
    <AppScreen
      scroll={false}
      padded
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
    >
      <CafeStaffAttendanceDesk
        date={date}
        staff={staff}
        busyId={busy}
        canManage={canManage}
        navigation={navigation}
        onRefresh={() => void load()}
        onCheckIn={(id) => void checkIn(id)}
        onCheckOut={(id) => void checkOut(id)}
        onFaceEnroll={(id) => {
          void (async () => {
            setBusy(id);
            try {
              await uploadStaffFaceEnrollment(id);
              setSnack('Face photo saved');
              await load();
            } catch {
              setSnack('Face upload failed');
            } finally {
              setBusy(null);
            }
          })();
        }}
      />
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
