import React from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppScreen } from '../../components/ui/AppScreen';
import { CafeStackParamList } from '../../navigation/types';
import {
  cafeCanEmployeeRosterOps,
  cafeCanPayrollOps,
  cafeCanTeam,
  cafeIsShiftManager,
  cafeIsOwner,
} from '../../lib/cafe-permissions';
import { useAuth } from '../../lib/auth-context';
import {
  CafeInfoBanner,
  CafeNavCard,
  CafeNavRow,
  CafeScreenHeader,
} from '../../components/cafe/CafeUiKit';

export function CafeStaffScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const owner = cafeIsOwner(user);
  const managerOnly = cafeIsShiftManager(user) && !owner;
  const roster = cafeCanEmployeeRosterOps(user);
  const payroll = cafeCanPayrollOps(user);
  const team = cafeCanTeam(user);

  const rows: Array<{
    key: string;
    icon: string;
    title: string;
    subtitle: string;
    onPress: () => void;
    audience?: 'Owner' | 'Manager';
  }> = [];

  if (managerOnly || roster) {
    rows.push({
      key: 'attendance',
      icon: 'calendar-check',
      title: "Today's attendance",
      subtitle: 'Check-in and check-out for staff on shift',
      onPress: () => navigation.navigate('CafeStaffAttendance'),
      audience: managerOnly ? 'Manager' : 'Owner',
    });
  }
  if (roster) {
    rows.push({
      key: 'employees',
      icon: 'account-group',
      title: 'Employee roster',
      subtitle: 'Wages, roles, contact details',
      onPress: () => navigation.navigate('CafeStaffEmployees'),
      audience: 'Owner',
    });
  }
  if (payroll) {
    rows.push({
      key: 'payroll',
      icon: 'cash-multiple',
      title: 'Payroll runs',
      subtitle: 'Preview, approve, and pay salary',
      onPress: () => navigation.navigate('CafePayroll'),
      audience: 'Owner',
    });
  }
  if (team) {
    rows.push({
      key: 'team',
      icon: 'shield-account',
      title: 'Team & app logins',
      subtitle: 'Add, edit, or remove Manager · Counter · Kitchen · admin',
      onPress: () => navigation.navigate('CafeTeam'),
      audience: 'Owner',
    });
  }

  return (
    <AppScreen scroll padded>
      <CafeScreenHeader
        eyebrow="People"
        title={owner ? 'Staff & HR' : 'Staff attendance'}
        subtitle={
          owner
            ? 'Roster, daily attendance, payroll, and who can log into the app.'
            : 'Mark attendance for today. Payroll and team setup are owner-only.'
        }
      />

      {managerOnly ? (
        <CafeInfoBanner
          icon="information"
          title="Manager access"
          body="You can only mark attendance. Ask the owner for payroll or new app users."
        />
      ) : null}

      <CafeNavCard>
        {rows.map((row, i) => (
          <CafeNavRow
            key={row.key}
            icon={row.icon}
            title={row.title}
            subtitle={row.subtitle}
            audience={row.audience}
            onPress={row.onPress}
            isLast={i === rows.length - 1}
          />
        ))}
      </CafeNavCard>
    </AppScreen>
  );
}
