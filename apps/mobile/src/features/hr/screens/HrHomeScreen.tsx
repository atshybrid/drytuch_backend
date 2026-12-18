import React, { useCallback, useMemo } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  Banner,
  BranchPresentList,
  Card,
  HrHomeHeader,
  HrShortcutGrid,
  Pill,
  Row,
  RowGroup,
  Section,
  Stepper3,
  TodayOverviewCard,
} from '../ui';
import { useHrHomeSnapshot } from '../adapters/useHrHomeSnapshot';
import { HrShell, useHrTabScrollPadding } from '../HrShell';
import { navigateHrStack } from '../nav';
import { B } from '../theme';
import { todayIso } from '../../../lib/format';
import { useAuth } from '../../../lib/auth-context';

function todayHeading() {
  const d = new Date(`${todayIso()}T12:00:00+05:30`);
  const day = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  return `Today · ${day}`;
}

function payrollStatusLabel(status: string) {
  const s = status.toUpperCase();
  if (s === 'PAID') return 'Paid';
  if (s === 'APPROVED') return 'Approved';
  return 'Draft';
}

export function HrHomeScreen() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const scrollPad = useHrTabScrollPadding();
  const {
    loading,
    counts,
    inboxDetail,
    staffCount,
    todayStats,
    branchPresent,
    payrollHighlight,
    thisWeek,
    myProfile,
    refresh,
  } = useHrHomeSnapshot();

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const openInbox = useCallback(() => {
    navigateHrStack(navigation, 'HrInbox');
  }, [navigation]);

  const todayLabel = useMemo(() => todayHeading(), []);
  const headerName = myProfile.fullName.trim() || user?.fullName?.trim() || 'HR';

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
      >
        <HrHomeHeader
          staffCount={staffCount}
          inboxCount={counts.total}
          onInbox={openInbox}
          displayName={headerName}
          photoUrl={myProfile.photoUrl}
        />

        <TodayOverviewCard heading={todayLabel} stats={todayStats} />

        {counts.total > 0 ? (
          <Banner
            title={`${counts.total} items need you`}
            body={inboxDetail || 'Open inbox to approve or decline.'}
            onPress={openInbox}
          />
        ) : null}

        {branchPresent.length > 0 ? (
          <>
            <Section title="Present by branch" />
            <BranchPresentList
              rows={branchPresent}
              onBranch={() => navigation.navigate('BranchAttendance' as never)}
            />
          </>
        ) : null}

        {payrollHighlight ? (
          <>
            <Section title="Payroll" right={payrollHighlight.periodTitle} />
            <Card onPress={() => navigateHrStack(navigation, 'HrPayrollRun', { runId: payrollHighlight.id })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={{ fontWeight: '800', color: B.ink, flex: 1 }}>{payrollHighlight.runLabel}</Text>
                <Pill tone={payrollHighlight.status === 'PAID' ? 'ok' : payrollHighlight.status === 'APPROVED' ? 'warn' : 'mute'}>
                  {payrollStatusLabel(payrollHighlight.status)}
                </Pill>
              </View>
              <Stepper3 at={payrollHighlight.step} />
              {payrollHighlight.hint ? <Text style={{ color: B.muted, fontSize: 12, marginTop: 10 }}>{payrollHighlight.hint}</Text> : null}
            </Card>
          </>
        ) : null}

        {thisWeek.length > 0 ? (
          <>
            <Section title="This week" />
            <RowGroup>
              {thisWeek.map((it) => (
                <Row
                  key={it.id}
                  title={it.title}
                  sub={it.sub}
                  avatar={it.sub.slice(0, 1).toUpperCase()}
                  chevron
                  onPress={() => navigateHrStack(navigation, 'HrEmployeeDetail', { employeeId: it.employeeId })}
                />
              ))}
            </RowGroup>
          </>
        ) : null}

        <Section title="Shortcuts" />
        <HrShortcutGrid
          items={[
            {
              key: 'leave',
              title: 'All leave',
              sub: `${counts.leave} pending · balances`,
              onPress: () => navigateHrStack(navigation, 'HrLeaveDesk'),
            },
            {
              key: 'face',
              title: 'Face enrolment',
              sub: `${counts.face} to review`,
              onPress: openInbox,
            },
            {
              key: 'shifts',
              title: 'Shifts',
              sub: 'Times and grace',
              onPress: () => navigateHrStack(navigation, 'HrMasterShifts'),
            },
            {
              key: 'reports',
              title: 'Reports',
              sub: 'Attendance · payroll',
              onPress: () => navigateHrStack(navigation, 'HrReports'),
            },
          ]}
        />
      </ScrollView>
    </HrShell>
  );
}
