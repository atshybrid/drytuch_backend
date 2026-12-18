import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { prefetchAttendanceGps, resolveAttendanceGps } from '../../lib/attendance-gps';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranchOptional } from '../../lib/branch-context';
import { haversineMeters } from '../../lib/geo-distance';
import { formatIstTime, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState, PrimaryButton, Screen } from '../../components/ui';
import type { AuditorStackParamList, BranchStackParamList, FieldStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { nextPunchFromTodayPunches } from '../../lib/attendance-punch-flow';

type PunchRow = { punchType: string; punchedAt: string };

type FaceState = 'ACTIVE' | 'PENDING' | 'NONE';

type SelfAttendanceLeaveRoute = 'BranchMyLeave' | 'FieldMyLeave' | 'AuditorMyLeave';

type SelfAttendanceProps = {
  roaming?: boolean;
  leaveRoute?: SelfAttendanceLeaveRoute;
};

type SelfAttendanceNav = BranchStackParamList & FieldStackParamList & AuditorStackParamList;

export function BranchSelfAttendanceScreen({ roaming, leaveRoute = 'BranchMyLeave' }: SelfAttendanceProps = {}) {
  const branch = useBranchOptional()?.branch ?? null;
  const navigation = useNavigation<NativeStackNavigationProp<SelfAttendanceNav>>();
  const roamingDesk = roaming ?? !branch;
  const [loading, setLoading] = useState(true);
  const [employee, setEmployee] = useState<{ id: string; fullName: string; employeeCode: string } | null>(null);
  const [punches, setPunches] = useState<PunchRow[]>([]);
  const [faceState, setFaceState] = useState<FaceState>('NONE');
  const [geo, setGeo] = useState<{ enabled: boolean; radiusM: number; lat: number | null; lng: number | null } | null>(
    null,
  );
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [gpsOk, setGpsOk] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshGps = useCallback(
    async (geoRules: { enabled: boolean; radiusM: number; lat: number | null; lng: number | null } | null) => {
      const pos = await resolveAttendanceGps();
      if (!pos) {
        setGpsOk(false);
        return;
      }
      setGpsOk(true);
      if (geoRules?.enabled && geoRules.lat != null && geoRules.lng != null) {
        setDistanceM(haversineMeters(pos.latitude, pos.longitude, geoRules.lat, geoRules.lng));
      }
    },
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    let geoRules: {
      enabled: boolean;
      radiusM: number;
      lat: number | null;
      lng: number | null;
    } | null = null;
    try {
      const meRes = await manufacturingApi.hrmMyEmployee();
      const me = unwrapData<{ employee?: Record<string, unknown> }>(meRes.data).employee;
      if (!me) {
        setLoadError('Your login is not linked to an employee. Ask HR on web to link mobile number.');
        setEmployee(null);
        return;
      }
      const emp = {
        id: String(me.id),
        fullName: String(me.fullName ?? 'Employee'),
        employeeCode: String(me.employeeCode ?? ''),
      };
      setEmployee(emp);

      const today = todayIso();
      try {
        const punchRes = await manufacturingApi.hrmAttendancePunches(today, today, emp.id);
        const punchData = unwrapData<{ punches?: PunchRow[] }>(punchRes.data);
        setPunches(punchData.punches ?? []);
      } catch (e) {
        setPunches([]);
        setLoadError(e instanceof Error ? e.message : 'Could not load today’s punches');
      }

      try {
        const faceRes = await manufacturingApi.hrmFaceEnrollment(emp.id);
        const face = unwrapData<{ punchReady?: boolean; enrollment?: { status?: string } | null }>(faceRes.data);
        const enrollStatus = face.enrollment?.status;
        if (enrollStatus === 'ACTIVE' || (face.punchReady && enrollStatus !== 'REJECTED')) {
          setFaceState(enrollStatus === 'PENDING' ? 'PENDING' : 'ACTIVE');
        } else if (enrollStatus === 'PENDING') {
          setFaceState('PENDING');
        } else {
          setFaceState('NONE');
        }
      } catch {
        setFaceState('NONE');
      }

      if (branch?.id) {
        const geoApi = manufacturingApi as typeof manufacturingApi & {
          branchAttendanceGeo?: (id: string) => ReturnType<typeof manufacturingApi.hrmMyEmployee>;
        };
        const geoRes = geoApi.branchAttendanceGeo
          ? await geoApi.branchAttendanceGeo(branch.id)
          : await manufacturingApi.branchAttendanceDesk(branch.id, today);
        const g = unwrapData<{ geo?: Record<string, unknown> }>(geoRes.data).geo;
        if (g) {
          geoRules = {
            enabled: g.enabled === true,
            radiusM: Number(g.radiusM ?? 100),
            lat: g.latitude != null ? Number(g.latitude) : null,
            lng: g.longitude != null ? Number(g.longitude) : null,
          };
          setGeo(geoRules);
        }
      }
    } catch (e) {
      setEmployee(null);
      setLoadError(e instanceof Error ? e.message : 'Could not load profile');
    } finally {
      setLoading(false);
    }
    try {
      await refreshGps(geoRules);
    } catch {
      setGpsOk(false);
    }
  }, [branch?.id, refreshGps]);

  useFocusEffect(
    useCallback(() => {
      prefetchAttendanceGps();
      void load();
    }, [load]),
  );

  const nextPunchRaw = nextPunchFromTodayPunches(punches);
  const nextPunch = nextPunchRaw === 'DONE' ? null : nextPunchRaw;

  const goFacePunch = () => {
    if (!employee || !nextPunch) return;
    if (faceState === 'NONE') {
      navigation.navigate('BranchEmployeeFace', {
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeCode: employee.employeeCode,
        selfEnroll: true,
      });
      return;
    }
    if (geo?.enabled && distanceM != null && distanceM > geo.radiusM) {
      Alert.alert('Outside branch', `Move within ${geo.radiusM}m (you are ~${Math.round(distanceM)}m away).`);
      return;
    }
    if (geo?.enabled && !gpsOk) {
      Alert.alert('GPS required', 'Enable location and wait for GPS lock.');
      return;
    }
    navigation.navigate('BranchFacePunch', {
      employeeId: employee.id,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      punchType: nextPunch,
    });
  };

  if (loading) return <LoadingState message="Loading…" />;
  if (!employee) {
    return (
      <Screen scroll style={tradeDeskScreenStyle()}>
        <HrmScreenHeader title="My attendance" subtitle="Self punch" onBack={() => navigation.goBack()} />
        <EmptyState message={loadError ?? 'No employee profile on this login'} />
      </Screen>
    );
  }

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title="My attendance"
        subtitle={roamingDesk ? 'Company HRM · face punch' : `${branch?.name ?? 'Branch'} · face + GPS`}
        onBack={() => navigation.goBack()}
      />

      {loadError ? (
        <Text style={{ color: TRADE_DESK.alert, marginBottom: spacing.md, fontSize: 13 }}>{loadError}</Text>
      ) : null}

      <View style={cardStyle}>
        <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{employee.fullName}</Text>
        <Text style={{ color: TRADE_DESK.muted, fontSize: 12 }}>{employee.employeeCode}</Text>
        {faceState === 'NONE' ? (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.alert }}>
            Face not enrolled — tap below to capture your photo (manager approves before punch).
          </Text>
        ) : faceState === 'PENDING' ? (
          <Text style={{ marginTop: 8, fontSize: 12, color: '#B45309' }}>
            Face saved — you can punch; manager may still review the photo.
          </Text>
        ) : (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.forest }}>Face enrolled · ready to punch</Text>
        )}
        {punches.length ? (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.text }}>
            Today:{' '}
            {punches
              .map((p) => `${p.punchType === 'CHECK_IN' ? 'In' : 'Out'} ${formatIstTime(p.punchedAt)}`)
              .join(' · ')}
          </Text>
        ) : null}
        {geo?.enabled ? (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.muted }}>
            Geofence {geo.radiusM}m
            {distanceM != null ? ` · you are ${Math.round(distanceM)}m from branch point` : ''}
          </Text>
        ) : roamingDesk ? (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.muted }}>
            No branch geofence — travelling staff punch at HRM
          </Text>
        ) : (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.muted }}>GPS not enforced at this branch</Text>
        )}
      </View>

      {faceState === 'NONE' ? (
        <PrimaryButton
          label="Enroll my face"
          onPress={() =>
            navigation.navigate('BranchEmployeeFace', {
              employeeId: employee.id,
              employeeName: employee.fullName,
              employeeCode: employee.employeeCode,
              selfEnroll: true,
            })
          }
        />
      ) : !nextPunch ? (
        <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, marginVertical: spacing.lg }}>
          Today&apos;s attendance is complete.
        </Text>
      ) : (
        <PrimaryButton
          label={nextPunch === 'CHECK_IN' ? 'Check in (face)' : 'Check out (face)'}
          onPress={goFacePunch}
          disabled={false}
        />
      )}

      <Pressable onPress={() => void refreshGps(geo)} style={{ alignSelf: 'center', marginTop: spacing.md }}>
        <Text style={{ color: TRADE_DESK.forest, fontWeight: '600' }}>Refresh GPS</Text>
      </Pressable>

      <Pressable
        onPress={() => navigation.navigate(leaveRoute)}
        style={{ marginTop: spacing.lg, alignItems: 'center', padding: 12 }}
      >
        <Text style={{ color: TRADE_DESK.forest, fontWeight: '700' }}>Apply for leave →</Text>
      </Pressable>
    </Screen>
  );
}

const cardStyle = {
  backgroundColor: TRADE_DESK.card,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
  padding: spacing.lg,
  marginBottom: spacing.lg,
} as const;
