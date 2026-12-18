'use client';

import { useState } from 'react';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass, formSelectClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';
import { ATTENDANCE_STATUS_OPTIONS } from './attendance.types';
import type { AttendanceRecord } from './attendance.types';
import { useMarkAttendance } from './queries/use-mark-attendance';

export function AttendanceMarkPanel({
  employeeOptions,
  editing,
  onDone,
}: {
  employeeOptions: SelectOption[];
  editing?: AttendanceRecord | null;
  onDone?: () => void;
}) {
  const mark = useMarkAttendance();
  const [employeeId, setEmployeeId] = useState(editing?.employeeId ?? '');
  const [workDate, setWorkDate] = useState(String(editing?.workDate ?? '').slice(0, 10));
  const [status, setStatus] = useState(String(editing?.status ?? 'PRESENT'));
  const [checkIn, setCheckIn] = useState(editing?.checkIn ? String(editing.checkIn).slice(0, 16) : '');
  const [checkOut, setCheckOut] = useState(editing?.checkOut ? String(editing.checkOut).slice(0, 16) : '');
  const [notes, setNotes] = useState(editing?.notes ?? '');

  const submit = () => {
    if (!employeeId || !workDate) return;
    mark.mutate(
      {
        employeeId,
        workDate,
        status,
        checkIn: checkIn ? new Date(checkIn).toISOString() : undefined,
        checkOut: checkOut ? new Date(checkOut).toISOString() : undefined,
        notes: notes || undefined,
      },
      { onSuccess: () => onDone?.() },
    );
  };

  return (
    <WebFormSection title={editing ? 'Edit attendance' : 'Mark attendance'} description="Manual correction for HR/admin">
      <WebFormField label="Employee" required id="markEmployeeId">
        <WebSearchSelect
          id="markEmployeeId"
          value={employeeId}
          onChange={setEmployeeId}
          options={employeeOptions}
          placeholder="Select employee"
          searchPlaceholder="Search employees…"
        />
      </WebFormField>
      <WebFormField label="Date" required id="markWorkDate">
        <input
          id="markWorkDate"
          type="date"
          className={formInputClass()}
          value={workDate}
          onChange={(e) => setWorkDate(e.target.value)}
        />
      </WebFormField>
      <WebFormField label="Status" id="markStatus">
        <select id="markStatus" className={formSelectClass()} value={status} onChange={(e) => setStatus(e.target.value)}>
          {ATTENDANCE_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </WebFormField>
      <WebFormField label="Check in" id="markCheckIn">
        <input
          id="markCheckIn"
          type="datetime-local"
          className={formInputClass()}
          value={checkIn}
          onChange={(e) => setCheckIn(e.target.value)}
        />
      </WebFormField>
      <WebFormField label="Check out" id="markCheckOut">
        <input
          id="markCheckOut"
          type="datetime-local"
          className={formInputClass()}
          value={checkOut}
          onChange={(e) => setCheckOut(e.target.value)}
        />
      </WebFormField>
      <WebFormField label="Notes" id="markNotes" className="md:col-span-2">
        <textarea
          id="markNotes"
          className={formInputClass()}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </WebFormField>
      <div className="md:col-span-2 flex gap-2">
        <MfgBtn onClick={submit} disabled={!employeeId || !workDate || mark.isPending}>
          {mark.isPending ? 'Saving…' : 'Save attendance'}
        </MfgBtn>
        {onDone ? (
          <MfgBtn variant="secondary" onClick={onDone}>Cancel</MfgBtn>
        ) : null}
      </div>
    </WebFormSection>
  );
}
