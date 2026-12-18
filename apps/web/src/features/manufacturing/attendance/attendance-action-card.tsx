'use client';

import { Clock, LogIn, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AttendanceRecord, AttendanceUiState } from './attendance.types';
import {
  deriveAttendanceUiState,
  formatAttendanceTime,
  formatWorkingHours,
} from './attendance.utils';

type Props = {
  employeeName: string;
  shiftName?: string | null;
  record?: AttendanceRecord | null;
  loading?: boolean;
  punching?: boolean;
  canPunch: boolean;
  onCheckIn: () => void;
  onCheckOut: () => void;
};

const STATE_LABEL: Record<AttendanceUiState, string> = {
  NOT_CHECKED_IN: 'Not checked in',
  CHECKED_IN: 'Checked in',
  COMPLETED: 'Completed',
};

export function AttendanceActionCard({
  employeeName,
  shiftName,
  record,
  loading,
  punching,
  canPunch,
  onCheckIn,
  onCheckOut,
}: Props) {
  const uiState = deriveAttendanceUiState(record);
  const checkInTime = formatAttendanceTime(record?.checkIn);
  const checkOutTime = formatAttendanceTime(record?.checkOut);
  const hours = formatWorkingHours(record?.hoursWorked, record?.checkIn, record?.checkOut);

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">Today&apos;s attendance</p>
          <h2 className="text-lg font-bold text-stone-900">{employeeName}</h2>
          {shiftName ? <p className="text-sm text-stone-600">Shift: {shiftName}</p> : null}
        </div>
        <div
          className={cn(
            'rounded-full px-3 py-1 text-xs font-semibold',
            uiState === 'COMPLETED' && 'bg-emerald-100 text-emerald-900',
            uiState === 'CHECKED_IN' && 'bg-amber-100 text-amber-900',
            uiState === 'NOT_CHECKED_IN' && 'bg-stone-100 text-stone-600',
          )}
        >
          {loading ? 'Loading…' : STATE_LABEL[uiState]}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-stone-50 p-3">
          <dt className="text-stone-500">Check in</dt>
          <dd className="mt-1 font-semibold tabular-nums">{checkInTime}</dd>
        </div>
        <div className="rounded-xl bg-stone-50 p-3">
          <dt className="text-stone-500">Check out</dt>
          <dd className="mt-1 font-semibold tabular-nums">{checkOutTime}</dd>
        </div>
        <div className="col-span-2 rounded-xl bg-emerald-50/70 p-3 flex items-center gap-2">
          <Clock size={16} className="text-emerald-800" />
          <div>
            <dt className="text-emerald-800/80 text-xs">Working hours</dt>
            <dd className="font-bold text-emerald-950">{hours}</dd>
          </div>
        </div>
      </dl>

      {canPunch ? (
        <div className="mt-5">
          {uiState === 'NOT_CHECKED_IN' ? (
            <button
              type="button"
              onClick={onCheckIn}
              disabled={punching || loading}
              className="flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 text-base font-bold text-white shadow-sm disabled:opacity-60"
            >
              <LogIn size={20} />
              {punching ? 'Checking in…' : 'Check in'}
            </button>
          ) : null}
          {uiState === 'CHECKED_IN' ? (
            <button
              type="button"
              onClick={onCheckOut}
              disabled={punching || loading}
              className="flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 text-base font-bold text-white shadow-sm disabled:opacity-60"
            >
              <LogOut size={20} />
              {punching ? 'Checking out…' : 'Check out'}
            </button>
          ) : null}
          {uiState === 'COMPLETED' ? (
            <p className="text-center text-sm text-stone-500">
              {checkInTime} → {checkOutTime} · {hours}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
