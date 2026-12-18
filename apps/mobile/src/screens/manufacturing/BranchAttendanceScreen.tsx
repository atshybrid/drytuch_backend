import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AttendanceDeskHeader,
  AttendanceEmployeeCard,
  AttendanceSearch,
  AttendanceSummaryStrip,
  AttendanceTabs,
  type AttendanceTab,
} from '../../components/branch-attendance-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../theme/mfg-tokens';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';
import { useBranchAttendanceDesk, type BranchAttendanceRow } from '../../hooks/use-branch-attendance-desk';
import { useBranch } from '../../lib/branch-context';
import {
  getUserPermissions,
  mfgCanBranchTeam,
  mfgCanReviewFaceEnrollment,
  mfgIsBranchManager,
} from '../../lib/branch-permissions';
import { FaceEnrollmentApprovalsCard } from '../../components/manufacturing/face-enrollment-approvals-card';
import { usePendingFaceEnrollments } from '../../hooks/use-pending-face-enrollments';
import { todayIso } from '../../lib/format';
import { nextPunchFromTodayPunches } from '../../lib/attendance-punch-flow';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { billerCheckoutBlockedMessage } from '../../lib/biller-counter-attendance-order';
import { useAuth } from '../../lib/auth-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState, PrimaryButton, Screen } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';

export function BranchAttendanceScreen() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const permissions = getUserPermissions(user);
  const isManagerDesk = mfgIsBranchManager(permissions) || mfgCanBranchTeam(permissions);
  const [workDate] = useState(todayIso());
  const [tab, setTab] = useState<AttendanceTab>('all');
  const [search, setSearch] = useState('');

  const desk = useBranchAttendanceDesk(branch?.id, workDate);
  const { reload: reloadMyCounter } = useBillerCounterGate(branch?.id);
  const canReviewFace = mfgCanReviewFaceEnrollment(permissions);
  const pendingFaces = usePendingFaceEnrollments();

  useFocusEffect(
    useCallback(() => {
      void desk.reload();
      if (canReviewFace) void pendingFaces.reload();
    }, [desk.reload, canReviewFace, pendingFaces.reload]),
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return desk.rows
      .filter((r) => tab === 'all' || r.status === tab)
      .filter(
        (r) =>
          !q ||
          r.fullName.toLowerCase().includes(q) ||
          r.employeeCode.toLowerCase().includes(q),
      );
  }, [desk.rows, tab, search]);

  const goEnroll = (row: BranchAttendanceRow) => {
    navigation.navigate('BranchEmployeeFace', {
      employeeId: row.employeeId,
      employeeName: row.fullName,
      employeeCode: row.employeeCode,
    });
  };

  const voidCheckout = (row: BranchAttendanceRow) => {
    if (!branch?.id || !row.checkOutAt) return;
    Alert.alert(
      'Undo check-out?',
      `${row.fullName} tapped check-out by mistake? Remove today’s check-out so they can punch again after shift end.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo check-out',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                const api = manufacturingApi as typeof manufacturingApi & {
                  branchVoidAttendanceCheckout?: (
                    branchId: string,
                    body: { employeeId: string; workDate?: string },
                  ) => Promise<unknown>;
                };
                if (!api.branchVoidAttendanceCheckout) {
                  Alert.alert('Update app', 'This build cannot undo check-out. Rebuild mobile after API update.');
                  return;
                }
                await api.branchVoidAttendanceCheckout(branch.id, {
                  employeeId: row.employeeId,
                  workDate,
                });
                await desk.reload();
                Alert.alert('Done', 'Check-out removed. Employee can check out again after shift end.');
              } catch (e) {
                Alert.alert('Failed', e instanceof Error ? e.message : 'Could not undo check-out');
              }
            })();
          },
        },
      ],
    );
  };

  const goPunch = (row: BranchAttendanceRow, opts?: { self?: boolean }) => {
    if (row.nextPunch === 'DONE') {
      if (isManagerDesk && row.checkOutAt) {
        voidCheckout(row);
        return;
      }
      Alert.alert(row.fullName, 'Check-in and check-out already recorded for today.');
      return;
    }
    if (!row.punchReady) {
      Alert.alert(row.fullName, 'Face not set up. Enroll face photo first.', [
        { text: 'Enroll now', onPress: () => goEnroll(row) },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    const punchType = row.nextPunch === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN';
    const run = async () => {
      if (opts?.self && punchType === 'CHECK_OUT' && branch?.id) {
        const fresh = await reloadMyCounter();
        const block = billerCheckoutBlockedMessage(fresh);
        if (block) {
          if (fresh.billingStatus === 'OPEN' || fresh.billingStatus === 'OPEN_STALE') {
            navigation.navigate('BranchCounterHandover');
            return;
          }
          Alert.alert(
            fresh.billingStatus === 'CLOSED_PENDING' ? 'Handover pending' : 'Cannot check out',
            block,
          );
          return;
        }
      }
      navigation.navigate('BranchFacePunch', {
        employeeId: row.employeeId,
        employeeName: row.fullName,
        employeeCode: row.employeeCode,
        punchType,
      });
    };
    if (punchType === 'CHECK_OUT') {
      Alert.alert(
        'Check-out',
        'Before shift end, check-out may count as half day. You will hear a voice note and must tap Ready on the next screen. Mistake? Ask manager for Undo out.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Continue', onPress: () => void run() },
        ],
      );
      return;
    }
    void run();
  };

  const openSelfFace = async () => {
    try {
      const me = await manufacturingApi.hrmMyEmployee();
      const emp = unwrapData<{ employee?: { id?: string; fullName?: string; employeeCode?: string } }>(me.data)
        .employee;
      if (!emp?.id) {
        Alert.alert('Not linked', 'Your login is not linked to an employee record.');
        return;
      }
      const myRow = desk.rows.find((r) => r.employeeId === String(emp.id));
      if (myRow) {
        goPunch(myRow, { self: true });
        return;
      }
      const today = todayIso();
      const punchRes = await manufacturingApi.hrmAttendancePunches(today, today, String(emp.id));
      const punches = unwrapData<{ punches?: Array<{ punchType: string }> }>(punchRes.data).punches ?? [];
      const next = nextPunchFromTodayPunches(punches);
      if (next === 'DONE') {
        Alert.alert('Done', 'Check-in and check-out already recorded for today.');
        return;
      }
      const face = await manufacturingApi.hrmFaceEnrollment(String(emp.id));
      const ready = unwrapData<{ punchReady?: boolean }>(face.data).punchReady;
      if (!ready) {
        navigation.navigate('BranchEmployeeFace', {
          employeeId: String(emp.id),
          employeeName: String(emp.fullName ?? 'Me'),
          employeeCode: String(emp.employeeCode ?? ''),
        });
        return;
      }
      const pseudoRow: BranchAttendanceRow = {
        employeeId: String(emp.id),
        fullName: String(emp.fullName ?? 'Me'),
        employeeCode: String(emp.employeeCode ?? ''),
        department: 'Branch',
        staffRole: 'MANAGER',
        nextPunch: next,
        punchReady: true,
        status: 'absent',
        faceStatus: 'ACTIVE',
      };
      goPunch(pseudoRow, { self: true });
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not open attendance');
    }
  };

  if (!isManagerDesk) {
    return (
      <TradeDeskSafeScreen>
        <Screen scroll style={tradeDeskScreenStyle()}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, marginBottom: 8 }}>
            My attendance
          </Text>
          <Text style={{ color: TRADE_DESK.muted, marginBottom: 20 }}>
            Face + GPS at your branch outlet.
          </Text>
          <PrimaryButton label="Mark attendance" onPress={() => void openSelfFace()} />
        </Screen>
      </TradeDeskSafeScreen>
    );
  }

  if (desk.loading && !desk.rows.length) return <LoadingState message="Loading attendance…" />;

  return (
    <TradeDeskSafeScreen>
      <Screen
        scroll
        style={tradeDeskScreenStyle()}
        refreshControl={<RefreshControl refreshing={desk.loading} onRefresh={() => void desk.reload()} />}
      >
        <AttendanceDeskHeader
          branchName={branch?.name ?? 'Branch'}
          workDate={workDate}
          onBack={() => navigation.goBack()}
          onSettings={() => navigation.navigate('BranchAttendanceSettings')}
        />
        <PrimaryButton
          label="My check-in / check-out"
          onPress={() => void openSelfFace()}
          style={{ marginBottom: 12 }}
        />
        {desk.error ? <Text style={{ color: TRADE_DESK.alert, marginBottom: 8 }}>{desk.error}</Text> : null}
        {canReviewFace ? (
          <FaceEnrollmentApprovalsCard
            rows={pendingFaces.rows}
            loading={pendingFaces.loading}
            onRefresh={() => void pendingFaces.reload()}
            onReview={pendingFaces.review}
            onReEnroll={(row) => {
              if (!row.employeeId) return;
              navigation.navigate('BranchEmployeeFace', {
                employeeId: row.employeeId,
                employeeName: row.employeeName,
                employeeCode: row.employeeCode,
              });
            }}
          />
        ) : null}
        <AttendanceSummaryStrip summary={desk.summary} />
        <AttendanceTabs summary={desk.summary} active={tab} onChange={setTab} />
        <AttendanceSearch value={search} onChangeText={setSearch} />
        <View style={{ backgroundColor: TRADE_DESK.surface, borderRadius: 12, paddingHorizontal: 12, marginBottom: 8 }}>
          {!filtered.length ? (
            <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, paddingVertical: 28 }}>
              No employees for this filter.
            </Text>
          ) : (
            filtered.map((row) => (
              <AttendanceEmployeeCard
                key={row.employeeId}
                row={row}
                onPress={() => goPunch(row)}
                onFaceEnroll={() => goEnroll(row)}
                onVoidCheckout={
                  isManagerDesk && row.checkOutAt ? () => voidCheckout(row) : undefined
                }
              />
            ))
          )}
        </View>
        <Pressable onPress={() => navigation.navigate('BranchTeam')} style={{ paddingVertical: 16 }}>
          <Text style={{ textAlign: 'center', color: TRADE_DESK.primary, fontWeight: '700' }}>
            Manage team & add employees →
          </Text>
        </Pressable>
      </Screen>
    </TradeDeskSafeScreen>
  );
}
