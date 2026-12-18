'use client';

import { MobileShell } from '@/components/mobile/MobileShell';
import { AttendanceMobileHome } from '@/features/manufacturing/attendance/attendance-mobile-home';

export default function ManufacturingMobileAttendancePage() {
  return (
    <MobileShell title="Attendance" subtitle="Check in & review your day">
      <AttendanceMobileHome />
    </MobileShell>
  );
}
