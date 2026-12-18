'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { MfgPageHeader, MfgCard, MfgBtn, MfgInput, MfgField } from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { FleetVehiclePhoto } from '@/features/manufacturing/fleet/fleet-vehicle-photo';
import { ApiError } from '@/lib/api/client';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';

type VehicleRow = {
  id: string;
  registrationNo: string;
  nickname?: string | null;
  currentOdometerKm?: number;
  photoUrl?: string | null;
  primaryRetailBranchId?: string | null;
  branches?: Array<{ id?: string; name?: string }>;
  serviceIntervalKm?: number;
};

export default function FleetAdminPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reg, setReg] = useState('');
  const [nickname, setNickname] = useState('');
  const [branchId, setBranchId] = useState('');
  const [serviceIntervalKm, setServiceIntervalKm] = useState('10000');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branchOptions =
    (branchesQ.data as { branches?: Array<{ id: string; name: string; code: string }> })?.branches?.map(
      (b) => ({ value: b.id, label: b.name, description: b.code }),
    ) ?? [];

  const vehiclesQ = useQuery({
    queryKey: ['mfg-fleet-vehicles'],
    queryFn: () => manufacturingApi.fleetListVehicles(),
  });
  const vehicles = ((vehiclesQ.data as { vehicles?: VehicleRow[] })?.vehicles ?? []) as VehicleRow[];

  const logsQ = useQuery({
    queryKey: ['mfg-fleet-logs-pending'],
    queryFn: () => manufacturingApi.fleetListLogs({ status: 'FLAGGED' }),
  });
  const flagged =
    (logsQ.data as { logs?: Array<Record<string, unknown>> })?.logs ?? [];

  const resetForm = () => {
    setEditingId(null);
    setReg('');
    setNickname('');
    setBranchId('');
    setServiceIntervalKm('10000');
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const startEdit = (v: VehicleRow) => {
    setEditingId(v.id);
    setReg(v.registrationNo);
    setNickname(v.nickname ?? '');
    const linkedBranch = v.branches?.find((b) => b.id)?.id;
    setBranchId(v.primaryRetailBranchId ?? linkedBranch ?? '');
    setServiceIntervalKm(String(v.serviceIntervalKm ?? 10000));
    setPhotoFile(null);
    setPhotoPreview(v.photoUrl ? resolveUploadMediaUrl(v.photoUrl) : null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const onPickPhoto = (file: File | undefined) => {
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const saveM = useMutation({
    mutationFn: async () => {
      const interval = Number(serviceIntervalKm);
      const body = {
        registrationNo: reg.trim(),
        nickname: nickname.trim() || undefined,
        serviceIntervalKm: Number.isFinite(interval) && interval >= 1000 ? interval : 10000,
        ...(branchId
          ? { primaryRetailBranchId: branchId, retailBranchIds: [branchId] }
          : {}),
      };
      let vehicleId = editingId;
      let createMessage: string | undefined;
      if (editingId) {
        await manufacturingApi.fleetUpdateVehicle(editingId, body);
      } else {
        const created = await manufacturingApi.fleetCreateVehicle(body);
        vehicleId = String((created as { vehicle?: { id?: string } }).vehicle?.id ?? '');
        createMessage = (created as { message?: string }).message;
      }
      if (photoFile && vehicleId) {
        await manufacturingApi.fleetUploadVehiclePhoto(vehicleId, photoFile);
      }
      return { createMessage, wasEdit: Boolean(editingId) };
    },
    onSuccess: (result) => {
      toast.success(
        result.createMessage ?? (result.wasEdit ? 'Vehicle updated' : 'Vehicle added'),
      );
      resetForm();
      qc.invalidateQueries({ queryKey: ['mfg-fleet-vehicles'] });
      qc.invalidateQueries({ queryKey: ['mfg-fleet-overview'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => manufacturingApi.fleetRetireVehicle(id),
    onSuccess: () => {
      toast.success('Removed from fleet — same reg no. can be added again');
      if (editingId) resetForm();
      qc.invalidateQueries({ queryKey: ['mfg-fleet-vehicles'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  const reviewM = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      manufacturingApi.fleetReviewLog(id, { action }),
    onSuccess: () => {
      toast.success('Review saved');
      qc.invalidateQueries({ queryKey: ['mfg-fleet-logs-pending'] });
    },
  });

  const reportFrom = new Date();
  reportFrom.setDate(1);
  const reportTo = new Date().toISOString().slice(0, 10);
  const reportFromStr = reportFrom.toISOString().slice(0, 10);
  const reportQ = useQuery({
    queryKey: ['mfg-fleet-km-report', reportFromStr, reportTo],
    queryFn: () => manufacturingApi.fleetKmReport(reportFromStr, reportTo),
  });
  const report = reportQ.data as { totalKm?: number };

  const overviewQ = useQuery({
    queryKey: ['mfg-fleet-overview'],
    queryFn: () => manufacturingApi.fleetOverviewReport(),
  });
  const overview = overviewQ.data as {
    fleetKmMtd?: number;
    vehiclesWithExpiredDocs?: number;
    vehiclesWithExpiringDocs?: number;
    vehicles?: Array<{
      id: string;
      registrationNo: string;
      nickname?: string | null;
      kmMtd?: number;
      lastServiceDate?: string | null;
      expiredDocs?: number;
      expiringDocs?: number;
    }>;
  };

  const vehicleForm = (
    <div className="grid gap-3">
      <MfgInput placeholder="Registration no." value={reg} onChange={(e) => setReg(e.target.value)} />
      <MfgInput placeholder="Nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} />
      <WebSearchSelect
        value={branchId}
        onChange={setBranchId}
        options={[{ value: '', label: 'No primary branch' }, ...branchOptions]}
        placeholder="Primary outlet"
      />
      <MfgField label="Service every (km)" hint="Daily odometer readings update total km — reminder when due">
        <MfgInput
          type="number"
          min={1000}
          step={500}
          value={serviceIntervalKm}
          onChange={(e) => setServiceIntervalKm(e.target.value)}
          placeholder="10000"
        />
      </MfgField>
      <MfgField label="Vehicle photo">
        <div className="flex flex-wrap items-center gap-3">
          {photoPreview ? (
            <img
              src={photoPreview}
              alt="Vehicle"
              className="h-20 w-28 rounded-lg object-cover border border-stone-200"
            />
          ) : (
            <div className="h-20 w-28 rounded-lg bg-stone-100 border border-dashed border-stone-300 flex items-center justify-center text-xs text-stone-500">
              No photo
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => onPickPhoto(e.target.files?.[0])}
          />
          <MfgBtn type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            {photoPreview ? 'Change photo' : 'Upload photo'}
          </MfgBtn>
        </div>
      </MfgField>
      <div className="flex flex-wrap gap-2">
        <MfgBtn onClick={() => saveM.mutate()} disabled={!reg.trim() || saveM.isPending}>
          {editingId ? 'Save changes' : 'Save vehicle'}
        </MfgBtn>
        {editingId ? (
          <MfgBtn type="button" variant="secondary" onClick={resetForm}>
            Cancel
          </MfgBtn>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Operations"
        title="Fleet & odometer"
        subtitle="RC & compliance docs · service history · daily km · fleet reports"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Fleet' },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <MfgCard>
          <h2 className="text-base font-bold text-stone-900 mb-4">Add vehicle</h2>
          {editingId ? (
            <p className="text-sm text-stone-600">
              Finish editing in the panel below, or{' '}
              <button type="button" className="font-semibold text-emerald-800 underline" onClick={resetForm}>
                cancel edit
              </button>
              .
            </p>
          ) : (
            vehicleForm
          )}
        </MfgCard>

        <MfgCard>
          <h2 className="text-base font-bold text-stone-900 mb-2">Km this month (all branches)</h2>
          <p className="text-3xl font-bold text-emerald-800 tabular-nums">{report?.totalKm ?? 0} km</p>
          <p className="text-xs text-stone-500 mt-2">{reportFromStr} → {reportTo}</p>
          {(overview?.vehiclesWithExpiredDocs ?? 0) > 0 || (overview?.vehiclesWithExpiringDocs ?? 0) > 0 ? (
            <p className="text-xs text-amber-900 mt-3 font-medium">
              Docs: {overview?.vehiclesWithExpiredDocs ?? 0} vehicles expired ·{' '}
              {overview?.vehiclesWithExpiringDocs ?? 0} expiring in 30 days
            </p>
          ) : null}
        </MfgCard>
      </div>

      {overview?.vehicles?.length ? (
        <MfgCard>
          <h2 className="text-base font-bold text-stone-900 mb-3">Fleet report (MTD)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-stone-500 border-b text-2xs uppercase">
                  <th className="py-2">Vehicle</th>
                  <th className="py-2">Km MTD</th>
                  <th className="py-2">Last service</th>
                  <th className="py-2">Next service</th>
                  <th className="py-2">Documents</th>
                  <th className="py-2 text-right">Open</th>
                </tr>
              </thead>
              <tbody>
                {overview.vehicles.map((v) => (
                  <tr key={v.id} className="border-b border-stone-100">
                    <td className="py-2 font-mono">{v.registrationNo}</td>
                    <td className="py-2 tabular-nums">{v.kmMtd ?? 0} km</td>
                    <td className="py-2 text-stone-600">{v.lastServiceDate ?? '—'}</td>
                    <td className="py-2 text-xs tabular-nums">
                      {(v as { serviceStatus?: string }).serviceStatus === 'overdue' ? (
                        <span className="text-red-700 font-semibold">
                          Overdue {(v as { serviceKmRemaining?: number }).serviceKmRemaining ?? 0} km
                        </span>
                      ) : (v as { serviceStatus?: string }).serviceStatus === 'due_soon' ? (
                        <span className="text-amber-800 font-semibold">
                          {(v as { serviceKmRemaining?: number }).serviceKmRemaining ?? 0} km left
                        </span>
                      ) : (v as { nextServiceDueKm?: number }).nextServiceDueKm ? (
                        <span className="text-stone-600">
                          @ {(v as { nextServiceDueKm?: number }).nextServiceDueKm} km
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2 text-xs">
                      {(v.expiredDocs ?? 0) > 0 ? (
                        <span className="text-red-700 font-semibold">{v.expiredDocs} expired</span>
                      ) : (v.expiringDocs ?? 0) > 0 ? (
                        <span className="text-amber-800">{v.expiringDocs} expiring</span>
                      ) : (
                        <span className="text-stone-500">OK</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <Link href={`/manufacturing/fleet/${v.id}`} className="text-emerald-800 font-semibold text-xs">
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MfgCard>
      ) : null}

      <MfgCard>
        <h2 className="text-base font-bold text-stone-900 mb-4">Vehicles</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-stone-500 border-b">
                <th className="py-2 pr-2">Photo</th>
                <th className="py-2">Reg</th>
                <th>Name</th>
                <th>Odometer</th>
                <th>Branches</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => (
                <tr key={v.id} className="border-b border-stone-100">
                  <td className="py-2 pr-2">
                    <FleetVehiclePhoto photoUrl={v.photoUrl} />
                  </td>
                  <td className="py-2 font-mono">{v.registrationNo}</td>
                  <td>{v.nickname ?? '—'}</td>
                  <td>{v.currentOdometerKm ?? 0} km</td>
                  <td>
                    {v.branches?.map((b) => b.name).filter(Boolean).join(', ') || '—'}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <Link
                      href={`/manufacturing/fleet/${v.id}`}
                      className="text-emerald-800 font-semibold mr-3 hover:underline text-sm"
                    >
                      Docs
                    </Link>
                    <button
                      type="button"
                      className="text-emerald-800 font-semibold mr-3 hover:underline"
                      onClick={() => startEdit(v)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-red-700 font-semibold hover:underline"
                      disabled={deleteM.isPending}
                      onClick={() => {
                        if (window.confirm(`Remove ${v.registrationNo} from active fleet?`)) {
                          deleteM.mutate(v.id);
                        }
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </MfgCard>

      {flagged.length > 0 ? (
        <MfgCard>
          <h2 className="text-base font-bold text-amber-900 mb-4">Flagged readings — review</h2>
          <ul className="space-y-3">
            {flagged.map((l) => (
              <li key={String(l.id)} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
                <span>
                  {String(l.vehicleRegistrationNo)} · {String(l.readingType)} · {String(l.odometerKm)} km
                </span>
                <div className="flex gap-2">
                  <MfgBtn size="sm" onClick={() => reviewM.mutate({ id: String(l.id), action: 'approve' })}>
                    Approve
                  </MfgBtn>
                  <MfgBtn size="sm" variant="secondary" onClick={() => reviewM.mutate({ id: String(l.id), action: 'reject' })}>
                    Reject
                  </MfgBtn>
                </div>
              </li>
            ))}
          </ul>
        </MfgCard>
      ) : null}

      <p className="text-sm text-stone-500">
        Branch managers log readings in the mobile app under <strong>Fleet / odometer</strong>. Link a vehicle to a
        branch from the outlet page:{' '}
        <Link href="/manufacturing/branches" className="text-emerald-800 underline">Branches</Link>.
      </p>

      <MfgSheet
        open={Boolean(editingId)}
        onClose={resetForm}
        title={reg ? `Edit ${reg}` : 'Edit vehicle'}
        description="Update branch, service interval, or photo — then Save changes."
        side="bottom"
      >
        {vehicleForm}
      </MfgSheet>
    </div>
  );
}
