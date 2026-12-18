import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SignOutSheet } from '../../more/SignOutSheet';
import { useAuth } from '../../../lib/auth-context';
import type { BranchStackParamList } from '../../../navigation/types';
import { navigateHrStack } from '../nav';
import { HrShell, useHrTabScrollPadding } from '../HrShell';
import { B } from '../theme';
import {
  HrMoreAccountCard,
  HrMoreNotesCard,
  HrMoreScreenLayout,
  type HrMoreSection,
} from '../ui/hr-more-screen-ui';
import { MFG_NOTIFY_TEST_COUNT } from '../../../lib/mfg-desk-notification-test';

type StackName = keyof BranchStackParamList;

/** Mirrors web `HrmSubNav` — every item opens a mobile screen wired to the same APIs. */
export function HrMoreScreen() {
  const navigation = useNavigation();
  const { user, logout } = useAuth();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const scrollPad = useHrTabScrollPadding();
  const displayName = user?.fullName?.trim() || 'HR admin';
  const mobile = (user as { mobile?: string } | null)?.mobile;
  const openStack = useCallback(
    (name: StackName, params?: BranchStackParamList[StackName]) => {
      navigateHrStack(navigation, name, params);
    },
    [navigation],
  );

  const sections: HrMoreSection[] = useMemo(() => {
    const base: HrMoreSection[] = [
      {
        id: 'workflows',
        title: 'People & workflows',
        hint: 'Approvals, leave, moves, incentives',
        items: [
          {
            id: 'inbox',
            title: 'HR inbox',
            sub: 'Leave, face, flags, corrections, exit',
            icon: 'inbox',
            iconBg: '#E8F0EA',
            keywords: 'approval pending',
            onPress: () => openStack('HrInbox'),
          },
          {
            id: 'leave-desk',
            title: 'Leave desk',
            sub: 'Pending, all requests, balances',
            icon: 'calendar',
            keywords: 'apply approve balance',
            onPress: () => openStack('HrLeaveDesk'),
          },
          {
            id: 'leave-policies',
            title: 'Leave policies',
            sub: 'Role rules & sync balances',
            icon: 'document',
            keywords: 'cl sl el role',
            onPress: () => openStack('HrLeavePolicies'),
          },
          {
            id: 'movements',
            title: 'Movements',
            sub: 'Transfer & deputation',
            icon: 'truck',
            keywords: 'branch transfer',
            onPress: () => openStack('HrMovements'),
          },
          {
            id: 'exit',
            title: 'Resignation & F&F',
            sub: 'Checklist · settlement · login cutoff',
            icon: 'logout',
            onPress: () => openStack('HrExitDesk'),
          },
          {
            id: 'incentives',
            title: 'Incentives',
            sub: 'Outlet rules & month-end',
            icon: 'percent',
            iconBg: '#F3E6D2',
            iconColor: B.copper,
            keywords: 'branch sales payroll',
            onPress: () => openStack('HrIncentives'),
          },
          {
            id: 'reports',
            title: 'HR reports',
            sub: 'Headcount & payroll preview',
            icon: 'chart',
            onPress: () => openStack('HrReports'),
          },
        ],
      },
      {
        id: 'masters',
        title: 'HR setup',
        hint: 'Masters used when adding staff',
        items: [
          {
            id: 'dept',
            title: 'Departments',
            sub: 'Org structure',
            icon: 'business',
            onPress: () => openStack('HrMasterDepartments'),
          },
          {
            id: 'desig',
            title: 'Designations',
            sub: 'Job titles & grades',
            icon: 'tag',
            onPress: () => openStack('HrMasterDesignations'),
          },
          {
            id: 'shifts',
            title: 'Shifts',
            sub: 'Times & grace rules',
            icon: 'clock',
            onPress: () => openStack('HrMasterShifts'),
          },
          {
            id: 'sites',
            title: 'Work sites',
            sub: 'Plants, branches, GPS',
            icon: 'map',
            onPress: () => openStack('HrMasterWorkSites'),
          },
          {
            id: 'leave-types',
            title: 'Leave types',
            sub: 'CL, SL, EL masters',
            icon: 'calendar',
            onPress: () => openStack('HrMasterLeaveTypes'),
          },
        ],
      },
      {
        id: 'settings',
        title: 'Company',
        items: [
          {
            id: 'hr-settings',
            title: 'HR settings',
            sub: 'ID card, pay cycle, factory GPS',
            icon: 'shield',
            onPress: () => openStack('HrSettings'),
          },
        ],
      },
    ];
    if (__DEV__) {
      base.push({
        id: 'dev',
        title: 'Developer',
        hint: 'Debug build only',
        items: [
          {
            id: 'notify-test',
            title: 'Test desk notifications',
            sub: `Fire all ${MFG_NOTIFY_TEST_COUNT} local alerts`,
            icon: 'inbox',
            onPress: () => openStack('MfgDeskNotificationTest'),
          },
        ],
      });
    }
    return base;
  }, [openStack]);

  return (
    <HrShell>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <HrMoreScreenLayout
          sections={sections}
          scrollPadBottom={scrollPad.paddingBottom ?? 24}
          ListFooter={
            <View style={{ paddingBottom: 8 }}>
              <HrMoreAccountCard
                displayName={displayName}
                mobile={mobile}
                onSignOut={() => setSignOutOpen(true)}
              />
              <HrMoreNotesCard
                title="Bulk import & PDF letters"
                body="Use web HR for one-time CSV import and offer or appointment letter templates."
              />
              <HrMoreNotesCard
                title="Inbox alerts"
                body="Allow notifications when prompted — new leave, face, and approvals ping while the app is open."
              />
            </View>
          }
        />
      </View>
      <SignOutSheet
        visible={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={() => {
          setSignOutOpen(false);
          void logout();
        }}
      />
    </HrShell>
  );
}
