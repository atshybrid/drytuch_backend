'use client';

import { Suspense, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { mfgCanManageHrm, mfgCanReadHrm, mfgCanReviewFaceEnrollment } from '@/lib/mfg-permissions';
import type { SelectOption } from '@/lib/forms/form-types';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import { MfgBtn, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import Link from 'next/link';
import { AttendanceFaceApprovalsPanel } from './attendance-face-approvals-panel';
import { AttendanceFaceLogPanel } from './attendance-face-log-panel';
import { AttendanceHrVerifyPanel } from './attendance-hr-verify-panel';
import { AttendanceFaceKioskPanel } from './attendance-face-kiosk-panel';
import { AttendanceMarkPanel } from './attendance-mark-panel';
import { AttendanceWebTable } from './attendance-web-table';
import type { AttendanceRecord } from './attendance.types';

function AttendanceWebPageInner() {
  const canRead = mfgCanReadHrm();
  const canManage = mfgCanManageHrm();
  const canReviewFace = mfgCanReviewFaceEnrollment();
  const [editing, setEditing] = useState<AttendanceRecord | null>(null);
  const [showMark, setShowMark] = useState(false);
  const [tab, setTab] = useState<'records' | 'facelog' | 'face' | 'manual'>('records');

  const employeesQ = useQuery({
    queryKey: ['mfg-employees'],
    queryFn: () => manufacturingApi.employees(false),
    enabled: canManage,
  });

  const employeeOptions: SelectOption[] = useMemo(() => {
    const rows = (employeesQ.data as { employees?: Array<{ id: string; fullName: string; employeeCode: string }> })?.employees ?? [];
    return rows.map((e) => ({
      value: e.id,
      label: e.fullName,
      description: e.employeeCode,
    }));
  }, [employeesQ.data]);

  if (!canRead) {
    return (
      <div className="space-y-6">
        <MfgPageHeader eyebrow="People" title="HR & workforce" subtitle="Attendance" />
        <p className="text-sm text-stone-600">You do not have permission to view attendance records.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="People"
        title="HR & workforce"
        subtitle="Face + GPS punches, daily records, HR corrections"
        action={
          canManage ? (
            <MfgBtn
              onClick={() => {
                setEditing(null);
                setTab('manual');
                setShowMark(true);
              }}
            >
              Manual mark
            </MfgBtn>
          ) : undefined
        }
      />
      <HrmSubNav />

      <p className="text-sm text-stone-600">
        Configure per-outlet GPS radius & face rules under{' '}
        <Link href="/manufacturing/branches" className="font-semibold text-emerald-800 underline">
          Branches → Settings → Attendance
        </Link>
        .
      </p>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'records' as const, label: 'Records' },
            { id: 'facelog' as const, label: 'Face log' },
            { id: 'face' as const, label: 'Face & GPS punch' },
            { id: 'manual' as const, label: 'Manual correction' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              tab === t.id ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {canReviewFace ? <AttendanceFaceApprovalsPanel /> : null}

        {tab === 'facelog' ? (
          <>
            <AttendanceHrVerifyPanel />
            <AttendanceFaceLogPanel
              employeeOptions={employeeOptions}
              canFilterEmployee={canManage}
            />
          </>
        ) : null}

        {tab === 'records' ? <AttendanceHrVerifyPanel /> : null}

        {canManage && tab === 'face' ? (
          <AttendanceFaceKioskPanel employeeOptions={employeeOptions} />
        ) : null}

        {canManage && tab === 'manual' && showMark ? (
          <AttendanceMarkPanel
            employeeOptions={employeeOptions}
            editing={editing}
            onDone={() => { setEditing(null); setShowMark(false); setTab('records'); }}
          />
        ) : null}

        {tab === 'records' ? (
        <AttendanceWebTable
          canManage={canManage}
          employeeOptions={employeeOptions}
          onEdit={(record) => {
            setEditing(record);
            setShowMark(true);
            setTab('manual');
          }}
        />
        ) : null}
      </div>
    </div>
  );
}

export function AttendanceWebPage() {
  return (
    <Suspense fallback={<div className="text-sm text-stone-500">Loading attendance…</div>}>
      <AttendanceWebPageInner />
    </Suspense>
  );
}
