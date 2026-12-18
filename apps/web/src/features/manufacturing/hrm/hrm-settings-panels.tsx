'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { HrmFactoryGeoConfig } from '@/components/manufacturing/hrm-advanced-panels';
import { MfgBtn, MfgCard, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';

function toastErr(e: unknown) {
  toast.error(e instanceof ApiError ? e.message : 'Request failed');
}

/** Company-wide shift templates — assign to each employee on their profile. */
export function HrmCompanyShiftsPanel({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const shiftQ = useQuery({ queryKey: ['mfg-hrm-shifts'], queryFn: () => manufacturingApi.hrmShifts() });
  const shifts =
    (shiftQ.data as { shifts?: { id: string; name: string; startTime: string; endTime: string }[] })?.shifts ?? [];
  const [form, setForm] = useState({ name: '', startTime: '09:00', endTime: '18:00' });

  const add = useMutation({
    mutationFn: () => manufacturingApi.createHrmShift(form),
    onSuccess: () => {
      toast.success('Shift added');
      setForm({ name: '', startTime: '09:00', endTime: '18:00' });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-shifts'] });
    },
    onError: toastErr,
  });
  const del = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteHrmShift(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-hrm-shifts'] }),
    onError: toastErr,
  });

  return (
    <MfgCard className="space-y-4">
      <div>
        <h3 className="font-semibold text-stone-900">Company shifts (templates)</h3>
        <p className="text-sm text-stone-500 mt-1">
          Create names like <strong>Morning 9–6</strong> or <strong>Outlet 10–8</strong>. When you add an employee, pick
          one shift. For <strong>retail outlets</strong>, also set branch day start/end under each outlet below — that
          controls half-day / full-day pay from mobile punch hours.
        </p>
      </div>
      {canManage ? (
        <div className="grid gap-2 sm:grid-cols-4 items-end">
          <MfgField label="Shift name">
            <MfgInput
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Outlet standard"
            />
          </MfgField>
          <MfgField label="Start">
            <MfgInput type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
          </MfgField>
          <MfgField label="End">
            <MfgInput type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
          </MfgField>
          <MfgBtn onClick={() => add.mutate()} disabled={!form.name.trim() || add.isPending}>
            <Plus size={14} className="inline mr-1" /> Add shift
          </MfgBtn>
        </div>
      ) : null}
      <ul className="divide-y divide-stone-100 text-sm">
        {shifts.map((s) => (
          <li key={s.id} className="flex justify-between py-2">
            <span>
              <span className="font-medium">{s.name}</span>
              <span className="text-stone-500 ml-2">{s.startTime} – {s.endTime}</span>
            </span>
            {canManage ? (
              <MfgBtn size="sm" variant="ghost" onClick={() => del.mutate(s.id)}>
                <Trash2 size={14} />
              </MfgBtn>
            ) : null}
          </li>
        ))}
        {!shifts.length ? <li className="py-4 text-stone-500">No shifts yet — add one above.</li> : null}
      </ul>
    </MfgCard>
  );
}

type BranchRow = {
  id: string;
  name: string;
  status?: string;
  branchProfile?: Record<string, unknown>;
  companyBranch?: { name?: string; code?: string };
};

function branchAttendanceSummary(profile: Record<string, unknown> | undefined) {
  const p = profile ?? {};
  const geo = p.attendanceGeoEnabled === true;
  const face = p.attendanceFaceRequired === true;
  const radius = p.attendanceGeofenceRadiusM ?? '—';
  const hours =
    p.branchWorkStart && p.branchWorkEnd
      ? `${p.branchWorkStart}–${p.branchWorkEnd}`
      : 'Not set';
  return { geo, face, radius, hours };
}

/** All retail outlets — quick view + link to face / GPS / radius / work hours. */
export function HrmBranchAttendanceOverview() {
  const q = useQuery({
    queryKey: ['mfg-retail-branches-active'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branches = (q.data?.branches ?? []) as BranchRow[];

  return (
    <MfgCard className="space-y-4">
      <div>
        <h3 className="font-semibold text-stone-900">Outlet attendance (per branch)</h3>
        <p className="text-sm text-stone-500 mt-1">
          Each shop has its own <strong>GPS point</strong>, <strong>radius (meters)</strong>, <strong>face on/off</strong>,
          and <strong>work hours</strong> for salary. Tap <strong>Set up</strong> to open that outlet&apos;s settings.
        </p>
      </div>
      {q.isLoading ? <p className="text-sm text-stone-500">Loading outlets…</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b">
              <th className="py-2 pr-3">Outlet</th>
              <th className="py-2 pr-3">Company</th>
              <th className="py-2 pr-3">Work hours</th>
              <th className="py-2 pr-3">GPS</th>
              <th className="py-2 pr-3">Face</th>
              <th className="py-2 pr-3">Radius</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => {
              const s = branchAttendanceSummary(b.branchProfile);
              return (
                <tr key={b.id} className="border-b border-stone-50">
                  <td className="py-2.5 pr-3 font-medium">{b.name}</td>
                  <td className="py-2.5 pr-3 text-stone-600 text-xs">
                    {b.companyBranch?.name ?? '—'}
                  </td>
                  <td className="py-2.5 pr-3 text-xs">{s.hours}</td>
                  <td className="py-2.5 pr-3">{s.geo ? 'On' : 'Off'}</td>
                  <td className="py-2.5 pr-3">{s.face ? 'On' : 'Off'}</td>
                  <td className="py-2.5 pr-3">{s.geo ? `${s.radius} m` : '—'}</td>
                  <td className="py-2.5">
                    <Link
                      href={`/manufacturing/branches/${b.id}/settings?tab=attendance`}
                      className="text-emerald-800 font-semibold text-xs hover:underline"
                    >
                      Set up
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!branches.length && !q.isLoading ? (
          <p className="py-6 text-center text-stone-500 text-sm">
            No active outlets.{' '}
            <Link href="/manufacturing/branches/new" className="text-emerald-800 font-semibold underline">
              Create a branch
            </Link>{' '}
            first.
          </p>
        ) : null}
      </div>
      <p className="text-xs text-stone-500 flex items-start gap-1">
        <MapPin size={14} className="shrink-0 mt-0.5" />
        Tip: stand at the shop counter, open Set up → <strong>Use my current location</strong>, set radius 80–150 m for small
        outlets.
      </p>
    </MfgCard>
  );
}

export function HrmPlantGeoPanel({ canManage }: { canManage: boolean }) {
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-stone-900">Factory / plant GPS</h3>
      <p className="text-sm text-stone-500">
        For <strong>plant staff</strong> only — not retail outlets. Outlet staff use the table above.
      </p>
      <HrmFactoryGeoConfig canManage={canManage} />
    </div>
  );
}
