import React, { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import { ApiError } from '@gumasta/mobile-api';
import { AppScreen } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useCafeCounterGate } from '../../lib/cafe-counter-gate-context';
import { CafeCapabilityGuard } from '../../components/cafe/CafeRouteGuard';
import { CafeFaceAttendanceCamera } from '../../components/cafe/CafeFaceAttendanceCamera';
import type { CafeFaceCaptureResult } from '../../lib/cafe-face-attendance/types';
import { submitSelfFaceEnrollment } from '../../lib/cafe-staff-face-photo';

type AttendanceCtx = {
  staff?: {
    name?: string;
    hasFaceEnrollment?: boolean;
    faceEnrollmentStatus?: string;
    facePendingApproval?: boolean;
    faceRejected?: boolean;
  };
  attendance?: { checkIn?: string | null; checkOut?: string | null } | null;
  geo?: { enabled?: boolean; radiusM?: number };
};

export function CafeSelfAttendanceScreen() {
  return (
    <CafeCapabilityGuard capability="route.CafeSelfAttendance">
      <CafeSelfAttendanceInner />
    </CafeCapabilityGuard>
  );
}

function CafeSelfAttendanceInner() {
  const { refresh: refreshGate, attendanceStatus } = useCafeCounterGate();
  const [loading, setLoading] = useState(true);
  const [ctx, setCtx] = useState<AttendanceCtx | null>(null);
  const [capture, setCapture] = useState<CafeFaceCaptureResult | null>(null);
  const [acting, setActing] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.attendanceMe();
      setCtx(unwrapData<AttendanceCtx>(res.data));
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not load attendance';
      Alert.alert('Attendance', msg);
      setCtx(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const punchType =
    attendanceStatus === 'CHECKED_IN' ? 'CHECK_OUT' : ('CHECK_IN' as 'CHECK_IN' | 'CHECK_OUT');

  const submit = async (photo: CafeFaceCaptureResult) => {
    if (!ctx?.staff?.hasFaceEnrollment) {
      if (ctx?.staff?.facePendingApproval) {
        Alert.alert(
          'Waiting for admin',
          'Your face photo is with the cafe owner for approval. Check-in unlocks after approve.',
        );
      } else {
        Alert.alert(
          'Face not approved',
          'Submit your face photo below. Cafe admin (not shift manager) must approve first.',
        );
      }
      return;
    }
    setActing(true);
    try {
      await cafeApi.attendancePunch(punchType, photo);
      setCapture(null);
      await load();
      await refreshGate();
      Alert.alert('Done', punchType === 'CHECK_IN' ? 'Checked in.' : 'Checked out.');
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Punch failed';
      Alert.alert('Could not punch', msg);
    } finally {
      setActing(false);
    }
  };

  if (loading) return <LoadingState />;

  const name = ctx?.staff?.name ?? 'Staff';
  const checkedIn = Boolean(ctx?.attendance?.checkIn && !ctx?.attendance?.checkOut);
  const geoOn = Boolean(ctx?.geo?.enabled);
  const punchLabel = punchType === 'CHECK_IN' ? 'Check in' : 'Check out';

  return (
    <AppScreen scroll padded>
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
        {name}
      </Text>
      <Text variant="bodyMedium" style={{ opacity: 0.75, marginBottom: 12 }}>
        {checkedIn
          ? 'Live face verify to check out. Close the counter first if it is still open.'
          : 'Live face verify before opening the counter or billing.'}
      </Text>
      {geoOn ? (
        <Text variant="bodySmall" style={{ marginBottom: 12, color: '#b45309' }}>
          Location check is on — punch from the cafe premises (within {ctx?.geo?.radiusM ?? 100}m).
        </Text>
      ) : null}
      {!ctx?.staff?.hasFaceEnrollment ? (
        <View
          style={{
            padding: 12,
            borderRadius: 12,
            backgroundColor: ctx?.staff?.facePendingApproval ? '#fffbeb' : '#fef2f2',
            marginBottom: 16,
          }}
        >
          <Text style={{ color: ctx?.staff?.facePendingApproval ? '#b45309' : '#b91c1c', fontWeight: '700' }}>
            {ctx?.staff?.facePendingApproval
              ? 'Waiting for cafe admin'
              : ctx?.staff?.faceRejected
                ? 'Face rejected — submit again'
                : 'Face photo required'}
          </Text>
          <Text style={{ marginTop: 4, color: '#57534e', fontSize: 13 }}>
            {ctx?.staff?.facePendingApproval
              ? 'Owner will approve on their app. Managers cannot approve face enrollments.'
              : 'Take a front-facing photo. Only cafe admin can approve for check-in.'}
          </Text>
          {!ctx?.staff?.facePendingApproval ? (
            <Button
              mode="contained"
              icon="face-recognition"
              loading={enrolling}
              disabled={enrolling}
              style={{ marginTop: 12, borderRadius: 12 }}
              onPress={() => {
                setEnrolling(true);
                void submitSelfFaceEnrollment()
                  .then((ok) => {
                    if (ok) void load();
                  })
                  .finally(() => setEnrolling(false));
              }}
            >
              Submit face for approval
            </Button>
          ) : null}
        </View>
      ) : null}

      {!capture && ctx?.staff?.hasFaceEnrollment ? (
        <CafeFaceAttendanceCamera
          punchLabel={punchLabel}
          onCaptured={(result) => setCapture(result)}
        />
      ) : ctx?.staff?.hasFaceEnrollment && capture ? (
        <>
          <Text variant="bodySmall" style={{ marginBottom: 8, color: '#15803d', fontWeight: '700' }}>
            Liveness OK ({capture.provider}) — confirm punch
          </Text>
          <Button
            mode="contained"
            loading={acting}
            disabled={acting}
            icon={punchType === 'CHECK_IN' ? 'login' : 'logout'}
            onPress={() => void submit(capture)}
            style={{ marginBottom: 8, borderRadius: 12 }}
          >
            {punchType === 'CHECK_IN' ? 'Submit check-in' : 'Submit check-out'}
          </Button>
          <Button mode="outlined" disabled={acting} onPress={() => setCapture(null)}>
            Retake
          </Button>
        </>
      ) : null}
    </AppScreen>
  );
}
