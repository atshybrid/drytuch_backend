'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';

type Props = {
  retailBranchId: string;
};

/** Shows branch GPS / face rules from Settings → Attendance (not on employee form). */
export function RetailBranchAttendanceHint({ retailBranchId }: Props) {
  const q = useQuery({
    queryKey: ['mfg-retail-branch', retailBranchId],
    queryFn: () => manufacturingApi.getRetailBranch(retailBranchId),
    enabled: Boolean(retailBranchId),
  });

  if (!retailBranchId) return null;
  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const profile = (branch?.branchProfile ?? {}) as Record<string, unknown>;
  const geoOn = profile.attendanceGeoEnabled === true;
  const faceOn = profile.attendanceFaceRequired === true;
  const lat = profile.attendanceLatitude;
  const lng = profile.attendanceLongitude;
  const radius = profile.attendanceGeofenceRadiusM ?? 100;
  const settingsHref = `/manufacturing/branches/${retailBranchId}/settings`;

  return (
    <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700 col-span-full space-y-1">
      <p className="font-semibold text-stone-900">Attendance at this outlet (from branch settings)</p>
      {q.isLoading ? <p>Loading branch rules…</p> : null}
      <ul className="list-disc ml-4 space-y-0.5">
        <li>
          GPS geofence:{' '}
          {geoOn
            ? lat != null && lng != null
              ? `ON — ${radius}m radius around branch coordinates`
              : 'ON but lat/lng missing — configure in branch settings'
            : 'OFF (any location allowed)'}
        </li>
        <li>Face on punch: {faceOn ? 'ON — enroll face at first punch (camera)' : 'OFF'}</li>
      </ul>
      <p>
        <strong>Face:</strong> HR / branch manager captures employee face → active immediately. Staff self-upload →{' '}
        <strong>pending until HR or manager approves</strong> (HRM → Attendance). Daily punch = live selfie + GPS above.
      </p>
      <Link href={settingsHref} className="inline-block text-emerald-800 font-semibold underline">
        Edit GPS radius &amp; face rules for this branch
      </Link>
    </div>
  );
}
