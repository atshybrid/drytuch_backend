'use client';

import { MobileDataCard } from '@/components/mobile/MobileDataCard';
import { MobileDataList } from '@/components/mobile/MobileDataList';
import type { AttendanceRecord } from './attendance.types';
import { formatAttendanceTime, formatWorkDate, formatWorkingHours } from './attendance.utils';

export function AttendanceRecentList({
  records,
  loading,
  error,
  onRetry,
}: {
  records: AttendanceRecord[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Recent attendance</h3>
      <MobileDataList
        loading={loading}
        error={error}
        onRetry={onRetry}
        emptyTitle="No attendance records"
        emptyDescription="Your recent attendance will appear here."
      >
        {records.map((record) => (
          <MobileDataCard
            key={record.id}
            title={formatWorkDate(record.workDate)}
            subtitle={record.status.replace(/_/g, ' ')}
            fields={[
              { label: 'Check in', value: formatAttendanceTime(record.checkIn) },
              { label: 'Check out', value: formatAttendanceTime(record.checkOut) },
              { label: 'Hours', value: formatWorkingHours(record.hoursWorked, record.checkIn, record.checkOut) },
            ]}
          />
        ))}
      </MobileDataList>
    </section>
  );
}
