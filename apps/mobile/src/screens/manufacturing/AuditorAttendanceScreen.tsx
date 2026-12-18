import React from 'react';
import { BranchSelfAttendanceScreen } from './BranchSelfAttendanceScreen';

export function AuditorAttendanceScreen() {
  return <BranchSelfAttendanceScreen roaming leaveRoute="AuditorMyLeave" />;
}
