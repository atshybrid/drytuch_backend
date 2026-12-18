'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MfgBtn, MfgCard, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';

type Props = {
  branchId: string;
  profile: Record<string, unknown>;
  onSaved?: () => void;
};

export function BranchAttendanceSettingsPanel({ branchId, profile, onSaved }: Props) {
  const [geoEnabled, setGeoEnabled] = useState(false);
  const [faceRequired, setFaceRequired] = useState(false);
  const [quickPunch, setQuickPunch] = useState(true);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radiusM, setRadiusM] = useState('100');
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('18:00');
  const [halfDayHours, setHalfDayHours] = useState('4');
  const [fullDayHours, setFullDayHours] = useState('7');

  useEffect(() => {
    setGeoEnabled(profile.attendanceGeoEnabled === true);
    setFaceRequired(profile.attendanceFaceRequired === true);
    setQuickPunch(profile.attendanceQuickPunch !== false);
    setLat(profile.attendanceLatitude != null ? String(profile.attendanceLatitude) : '');
    setLng(profile.attendanceLongitude != null ? String(profile.attendanceLongitude) : '');
    setRadiusM(profile.attendanceGeofenceRadiusM != null ? String(profile.attendanceGeofenceRadiusM) : '100');
    setWorkStart(profile.branchWorkStart != null ? String(profile.branchWorkStart) : '09:00');
    setWorkEnd(profile.branchWorkEnd != null ? String(profile.branchWorkEnd) : '18:00');
    setHalfDayHours(profile.branchHalfDayHours != null ? String(profile.branchHalfDayHours) : '4');
    setFullDayHours(profile.branchFullDayHours != null ? String(profile.branchFullDayHours) : '7');
  }, [profile]);

  const captureGps = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported in this browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(String(pos.coords.latitude));
        setLng(String(pos.coords.longitude));
        toast.success('GPS captured — set radius and save');
      },
      () => toast.error('Could not get location — allow GPS or enter lat/lng manually'),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const saveM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchProfile(branchId, {
        attendanceGeoEnabled: geoEnabled,
        attendanceFaceRequired: faceRequired,
        attendanceQuickPunch: quickPunch,
        attendanceLatitude: lat.trim() ? Number(lat) : undefined,
        attendanceLongitude: lng.trim() ? Number(lng) : undefined,
        attendanceGeofenceRadiusM: Number(radiusM) || 100,
        branchWorkStart: workStart.trim() || undefined,
        branchWorkEnd: workEnd.trim() || undefined,
        branchHalfDayHours: Number(halfDayHours) || undefined,
        branchFullDayHours: Number(fullDayHours) || undefined,
      }),
    onSuccess: () => {
      toast.success('Attendance rules saved');
      onSaved?.();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  return (
    <MfgCard className="p-4 space-y-4">
      <div>
        <h3 className="font-semibold text-stone-900">Attendance — face & GPS</h3>
        <p className="text-sm text-stone-500 mt-1">
          Mobile punches use face match when enabled. GPS radius blocks check-in outside the outlet (meters). All outlets
          are listed under{' '}
          <a href="/manufacturing/hrm/settings" className="text-emerald-800 font-medium underline">
            HRM → HR settings
          </a>
          .
        </p>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1 rounded border-stone-300"
          checked={geoEnabled}
          onChange={(e) => setGeoEnabled(e.target.checked)}
        />
        <span>
          <span className="font-medium text-stone-800">Require GPS geofence</span>
          <span className="block text-xs text-stone-500">Staff must be within radius of branch coordinates to punch.</span>
        </span>
      </label>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1 rounded border-stone-300"
          checked={faceRequired}
          onChange={(e) => setFaceRequired(e.target.checked)}
        />
        <span>
          <span className="font-medium text-stone-800">Require face verification</span>
          <span className="block text-xs text-stone-500">Enroll face once, then selfie on each punch (web kiosk or mobile).</span>
        </span>
      </label>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1 rounded border-stone-300"
          checked={quickPunch}
          onChange={(e) => setQuickPunch(e.target.checked)}
        />
        <span>
          <span className="font-medium text-stone-800">Quick punch on mobile</span>
          <span className="block text-xs text-stone-500">
            One selfie — skip blink, head turn, and voice prompts (still matches enrolled face when verification is on).
          </span>
        </span>
      </label>

      <div className="border-t border-stone-100 pt-4 space-y-3">
        <h4 className="font-semibold text-stone-800">Working hours (payroll)</h4>
        <p className="text-xs text-stone-500">
          Used with employee shift on HR → Shifts. Check-in/out duration decides half-day vs full-day for salary preview.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MfgField label="Day starts">
            <MfgInput type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} />
          </MfgField>
          <MfgField label="Day ends">
            <MfgInput type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} />
          </MfgField>
          <MfgField label="Half day (hours)">
            <MfgInput type="number" step="0.5" min="1" value={halfDayHours} onChange={(e) => setHalfDayHours(e.target.value)} />
          </MfgField>
          <MfgField label="Full day (hours)">
            <MfgInput type="number" step="0.5" min="1" value={fullDayHours} onChange={(e) => setFullDayHours(e.target.value)} />
          </MfgField>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <MfgField label="Latitude">
          <MfgInput value={lat} onChange={(e) => setLat(e.target.value)} placeholder="12.9716" />
        </MfgField>
        <MfgField label="Longitude">
          <MfgInput value={lng} onChange={(e) => setLng(e.target.value)} placeholder="77.5946" />
        </MfgField>
        <MfgField label="Radius (meters)">
          <MfgInput type="number" min={25} max={2000} value={radiusM} onChange={(e) => setRadiusM(e.target.value)} />
        </MfgField>
      </div>

      <div className="flex flex-wrap gap-2">
        <MfgBtn type="button" variant="secondary" onClick={captureGps}>
          Use my current location
        </MfgBtn>
        <MfgBtn type="button" onClick={() => saveM.mutate()} disabled={saveM.isPending}>
          {saveM.isPending ? 'Saving…' : 'Save attendance rules'}
        </MfgBtn>
      </div>
    </MfgCard>
  );
}
