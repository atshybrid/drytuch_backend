'use client';

import { useState } from 'react';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import type { SelectOption } from '@/lib/forms/form-types';
import { AttendanceFacePunch } from './attendance-face-punch';

type Props = {
  employeeOptions: SelectOption[];
};

/** Web kiosk: enroll face + punch with GPS (uses same APIs as mobile). */
export function AttendanceFaceKioskPanel({ employeeOptions }: Props) {
  const [employeeId, setEmployeeId] = useState('');
  const [punchType, setPunchType] = useState<'CHECK_IN' | 'CHECK_OUT'>('CHECK_IN');

  return (
    <WebFormSection
      title="Face & GPS punch"
      description="Select employee, then enroll face (once) or check in/out. Branch geofence & face rules apply from branch settings."
    >
      <WebFormField label="Employee" required id="kioskEmployeeId">
        <WebSearchSelect
          id="kioskEmployeeId"
          value={employeeId}
          onChange={setEmployeeId}
          options={employeeOptions}
          placeholder="Select employee"
          searchPlaceholder="Search…"
        />
      </WebFormField>
      <WebFormField label="Punch type" id="kioskPunchType">
        <select
          id="kioskPunchType"
          className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
          value={punchType}
          onChange={(e) => setPunchType(e.target.value as 'CHECK_IN' | 'CHECK_OUT')}
        >
          <option value="CHECK_IN">Check in</option>
          <option value="CHECK_OUT">Check out</option>
        </select>
      </WebFormField>
      {employeeId ? (
        <div className="col-span-full max-w-sm">
          <AttendanceFacePunch employeeId={employeeId} punchType={punchType} onSuccess={() => undefined} />
        </div>
      ) : (
        <p className="text-sm text-stone-500 col-span-full">Choose an employee to open the camera.</p>
      )}
    </WebFormSection>
  );
}
