import { Alert } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BillerAttendanceSummary } from '../hooks/use-biller-self-attendance-summary';
import type { BranchStackParamList } from '../navigation/types';
import { prefetchAttendanceGps } from './attendance-gps';

export function navigateBillerFaceEnroll(
  navigation: NativeStackNavigationProp<BranchStackParamList>,
  attendance: BillerAttendanceSummary,
) {
  if (!attendance.employeeId) {
    Alert.alert('Not linked', 'Ask HR to link your mobile login to your employee profile.');
    return;
  }
  navigation.navigate('BranchEmployeeFace', {
    employeeId: attendance.employeeId,
    employeeName: attendance.employeeName ?? 'You',
    employeeCode: attendance.employeeCode ?? '',
    selfEnroll: true,
  });
}

export function navigateBillerFacePunch(
  navigation: NativeStackNavigationProp<BranchStackParamList>,
  attendance: BillerAttendanceSummary,
  punchType: 'CHECK_IN' | 'CHECK_OUT',
  afterSuccess?: 'open_counter' | 'handover',
) {
  const { employeeId, employeeName, employeeCode, faceReady, facePending } = attendance;
  if (!employeeId) {
    Alert.alert('Not linked', 'Ask HR to link your mobile login to your employee profile.');
    return;
  }
  if (facePending && !faceReady) {
    Alert.alert('Face pending', 'Manager must approve your face photo before punch.');
    return;
  }
  if (!faceReady) {
    Alert.alert('Face not enrolled', 'Enroll your face with the camera. Manager will approve before you can punch.', [
      { text: 'Enroll now', onPress: () => navigateBillerFaceEnroll(navigation, attendance) },
      { text: 'Cancel', style: 'cancel' },
    ]);
    return;
  }
  prefetchAttendanceGps();
  navigation.navigate('BranchFacePunch', {
    employeeId,
    employeeName: employeeName ?? 'Employee',
    employeeCode: employeeCode ?? '',
    punchType,
    afterSuccess,
  });
}
