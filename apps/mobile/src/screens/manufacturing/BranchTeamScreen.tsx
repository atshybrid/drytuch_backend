import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HrmEmployeeCard } from '../../components/branch-hrm-ui';
import { MfgIcon } from '../../components/mfg-icons';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { promptEmployeeIdCardShare } from '../../lib/employee-id-card';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState, Screen } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';
import { getUserPermissions, mfgCanLeaveApprove } from '../../lib/branch-permissions';
import { useAuth } from '../../lib/auth-context';

type TeamRow = {
  employeeId: string;
  fullName: string;
  code: string;
  role: string;
  mobile?: string;
  approvalStatus: string;
};

function staffBadge(status: string): { label: string; tone: 'warn' | 'ok' | 'muted' } | undefined {
  if (status === 'PENDING_APPROVAL') return { label: 'Pending HR', tone: 'warn' };
  if (status === 'REJECTED') return { label: 'Rejected', tone: 'muted' };
  return undefined;
}

export function BranchTeamScreen() {
  const { user } = useAuth();
  const canApproveLeave = mfgCanLeaveApprove(getUserPermissions(user));
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<TeamRow[]>([]);

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.getRetailBranch(branch.id);
      const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
      const rows = ((data.branch?.staff as Array<Record<string, unknown>>) ?? []).map((s) => {
        const emp = (s.employee ?? {}) as Record<string, unknown>;
        return {
          employeeId: String(emp.id ?? ''),
          fullName: String(emp.fullName ?? 'Staff'),
          code: String(emp.employeeCode ?? '—'),
          role: String(s.staffRole ?? 'SALES'),
          mobile: emp.mobile ? String(emp.mobile) : undefined,
          approvalStatus: String(s.approvalStatus ?? 'ACTIVE'),
        };
      }).filter((r) => r.employeeId);
      setStaff(rows);
    } catch {
      setStaff([]);
    } finally {
      setLoading(false);
    }
  }, [branch]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const countLabel = useMemo(() => `${staff.length} team member${staff.length === 1 ? '' : 's'}`, [staff.length]);

  const openActions = (s: TeamRow) => {
    Alert.alert(s.fullName, `ID ${s.code}`, [
      {
        text: 'Face attendance',
        onPress: () =>
          navigation.navigate('BranchFacePunch', {
            employeeId: s.employeeId,
            employeeName: s.fullName,
            employeeCode: s.code,
            punchType: 'CHECK_IN',
          }),
      },
      {
        text: 'Face enroll',
        onPress: () =>
          navigation.navigate('BranchEmployeeFace', {
            employeeId: s.employeeId,
            employeeName: s.fullName,
            employeeCode: s.code,
          }),
      },
      {
        text: 'ID card (generate)',
        onPress: () =>
          promptEmployeeIdCardShare(s.employeeId, {
            employeeName: s.fullName,
            retailBranchId: branch?.id,
            onError: (msg) => Alert.alert('ID card', msg),
            onPreview: () =>
              navigation.navigate('EmployeeIdCardPreview', {
                employeeId: s.employeeId,
                employeeName: s.fullName,
                retailBranchId: branch?.id,
              }),
          }),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  if (loading) return <LoadingState />;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <Screen
        scroll
        style={{ ...tradeDeskScreenStyle(), paddingBottom: 90 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <Text style={{ fontSize: 24, fontWeight: '800', color: TRADE_DESK.text }}>Employees</Text>
        <Text style={{ color: TRADE_DESK.muted, marginBottom: 12 }}>{branch?.name}</Text>

        <View style={{ gap: 10, marginBottom: 16 }}>
          <Pressable
            onPress={() => navigation.navigate('BranchAttendance')}
            style={linkCardStyle}
          >
            <MfgIcon name="calendar" size={22} color={TRADE_DESK.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>Today&apos;s attendance</Text>
              <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>Present · absent · leave</Text>
            </View>
            <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
          </Pressable>
          {canApproveLeave ? (
            <Pressable onPress={() => navigation.navigate('BranchLeaveApprovals')} style={linkCardStyle}>
              <MfgIcon name="document" size={22} color={TRADE_DESK.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>Leave requests</Text>
                <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>HR approval queue</Text>
              </View>
              <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => navigation.navigate('BranchEmployeePayroll')} style={linkCardStyle}>
            <MfgIcon name="wallet" size={22} color={TRADE_DESK.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>Payroll summary</Text>
              <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>MTD net pay by employee</Text>
            </View>
            <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate('BranchAttendanceSettings')} style={linkCardStyle}>
            <MfgIcon name="shield" size={22} color={TRADE_DESK.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>Attendance settings</Text>
              <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>GPS radius · face required</Text>
            </View>
            <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate('BranchInvoiceSettings')} style={linkCardStyle}>
            <MfgIcon name="receipt" size={22} color={TRADE_DESK.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>Invoice print header</Text>
              <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>Shop name · GST · FSSAI · address</Text>
            </View>
            <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
          </Pressable>
        </View>

        <Text style={{ fontWeight: '800', color: TRADE_DESK.text, marginBottom: 10 }}>{countLabel}</Text>
        {!staff.length ? (
          <EmptyState message="No staff on this branch yet" />
        ) : (
          staff.map((s) => (
            <Pressable key={s.employeeId} onPress={() => openActions(s)}>
              <HrmEmployeeCard
                name={s.fullName}
                code={s.code}
                meta={s.role}
                badge={staffBadge(s.approvalStatus)}
              />
            </Pressable>
          ))
        )}
      </Screen>
      <Pressable
        onPress={() => navigation.navigate('BranchAddEmployee')}
        style={{
          position: 'absolute',
          right: 20,
          bottom: 24,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: TRADE_DESK.primary,
          paddingHorizontal: 18,
          paddingVertical: 14,
          borderRadius: 28,
        }}
      >
        <MfgIcon name="add" size={22} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '800' }}>Add employee</Text>
      </Pressable>
    </View>
  );
}

const linkCardStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 10,
  backgroundColor: TRADE_DESK.card,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
  padding: 14,
};
