'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';
const DOC_TYPES = ['RC', 'INSURANCE', 'PUCC', 'PERMIT', 'FITNESS', 'OTHER'] as const;

type DocRow = {
  id: string;
  docType: string;
  documentNo?: string | null;
  issuedOn?: string | null;
  expiresOn?: string | null;
  fileUrl?: string | null;
  expiryStatus?: string;
  notes?: string | null;
};

export default function FleetVehicleDetailPage() {
  const params = useParams();
  const vehicleId = String(params.id ?? '');
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<string>('RC');
  const [documentNo, setDocumentNo] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [notes, setNotes] = useState('');
  const [svcDate, setSvcDate] = useState(new Date().toISOString().slice(0, 10));
  const [svcKm, setSvcKm] = useState('');
  const [svcVendor, setSvcVendor] = useState('');
  const [svcDesc, setSvcDesc] = useState('');

  const reportQ = useQuery({
    queryKey: ['mfg-fleet-vehicle-report', vehicleId],
    queryFn: () => manufacturingApi.fleetVehicleReport(vehicleId),
    enabled: Boolean(vehicleId),
  });

  const data = reportQ.data as {
    vehicle?: { registrationNo?: string; nickname?: string | null; currentOdometerKm?: number };
    lastMaintenance?: {
      serviceDate?: string;
      odometerKm?: number;
      vendorName?: string | null;
      nextDueDate?: string | null;
      nextDueKm?: number | null;
    } | null;
    documents?: DocRow[];
    kmMtd?: number;
    kmYtd?: number;
    expiredDocs?: number;
    expiringDocs?: number;
    serviceReminder?: {
      nextDueKm: number;
      kmRemaining: number;
      status: 'ok' | 'due_soon' | 'overdue';
    };
  };

  const saveDocM = useMutation({
    mutationFn: async () => {
      const res = await manufacturingApi.fleetUpsertVehicleDocument(vehicleId, {
        docType,
        documentNo: documentNo.trim() || undefined,
        issuedOn: issuedOn || undefined,
        expiresOn: expiresOn || undefined,
        notes: notes.trim() || undefined,
      });
      const doc = (res as { document?: DocRow }).document;
      const file = fileRef.current?.files?.[0];
      if (file && doc?.id) {
        await manufacturingApi.fleetUploadVehicleDocumentFile(vehicleId, doc.id, file);
      }
    },
    onSuccess: () => {
      toast.success('Document saved');
      setDocumentNo('');
      setIssuedOn('');
      setExpiresOn('');
      setNotes('');
      if (fileRef.current) fileRef.current.value = '';
      qc.invalidateQueries({ queryKey: ['mfg-fleet-vehicle-report', vehicleId] });
      qc.invalidateQueries({ queryKey: ['mfg-fleet-overview'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const serviceM = useMutation({
    mutationFn: () =>
      manufacturingApi.fleetCreateMaintenance({
        vehicleId,
        serviceDate: svcDate,
        odometerKm: Number(svcKm),
        vendorName: svcVendor.trim() || undefined,
        description: svcDesc.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Service recorded — next due km updated');
      setSvcVendor('');
      setSvcDesc('');
      qc.invalidateQueries({ queryKey: ['mfg-fleet-vehicle-report', vehicleId] });
      qc.invalidateQueries({ queryKey: ['mfg-fleet-overview'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const uploadM = useMutation({
    mutationFn: async ({ docId, file }: { docId: string; file: File }) =>
      manufacturingApi.fleetUploadVehicleDocumentFile(vehicleId, docId, file),
    onSuccess: () => {
      toast.success('File uploaded');
      qc.invalidateQueries({ queryKey: ['mfg-fleet-vehicle-report', vehicleId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Upload failed'),
  });

  const reg = data?.vehicle?.registrationNo ?? 'Vehicle';

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Fleet"
        title={reg}
        subtitle={data?.vehicle?.nickname ?? 'Documents, service & km'}
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Fleet', href: '/manufacturing/fleet' },
          { label: reg },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Odometer</p>
          <p className="text-xl font-bold tabular-nums">{data?.vehicle?.currentOdometerKm ?? 0} km</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Km MTD / YTD</p>
          <p className="text-xl font-bold tabular-nums">
            {data?.kmMtd ?? 0} / {data?.kmYtd ?? 0}
          </p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Documents</p>
          <p className="text-sm text-stone-700">
            {(data?.expiredDocs ?? 0) > 0 ? (
              <span className="text-red-700 font-semibold">{data?.expiredDocs} expired · </span>
            ) : null}
            {(data?.expiringDocs ?? 0) > 0 ? (
              <span className="text-amber-800 font-semibold">{data?.expiringDocs} expiring soon</span>
            ) : (
              <span className="text-emerald-800">OK</span>
            )}
          </p>
        </MfgCard>
      </div>

      <MfgCard padding="sm" className="space-y-3">
        <p className="text-sm font-semibold text-stone-800">Service reminder</p>
        {data?.serviceReminder ? (
          <p
            className={`text-sm font-medium ${
              data.serviceReminder.status === 'overdue'
                ? 'text-red-700'
                : data.serviceReminder.status === 'due_soon'
                  ? 'text-amber-800'
                  : 'text-emerald-800'
            }`}
          >
            {data.serviceReminder.status === 'overdue'
              ? `Service overdue by ${Math.abs(data.serviceReminder.kmRemaining)} km`
              : `${data.serviceReminder.kmRemaining} km until next service`}
            {' '}
            <span className="text-stone-500 font-normal">
              (due @ {data.serviceReminder.nextDueKm} km odometer)
            </span>
          </p>
        ) : (
          <p className="text-sm text-stone-500">Loading…</p>
        )}
        <p className="text-xs text-stone-500">
          Branch staff daily odometer (mobile) updates total km. System compares to last service + interval
          (set on fleet list → Edit vehicle).
        </p>
        {data?.lastMaintenance ? (
          <p className="text-xs text-stone-600">
            Last service: {data.lastMaintenance.serviceDate} @ {data.lastMaintenance.odometerKm} km
            {data.lastMaintenance.vendorName ? ` · ${data.lastMaintenance.vendorName}` : ''}
          </p>
        ) : (
          <p className="text-xs text-amber-800">No service logged yet — record first service below.</p>
        )}
        <h3 className="text-sm font-semibold text-stone-800 pt-1">Record service done</h3>
        <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
          <MfgField label="Service date">
            <MfgInput type="date" value={svcDate} onChange={(e) => setSvcDate(e.target.value)} />
          </MfgField>
          <MfgField label="Odometer at service (km)">
            <MfgInput
              type="number"
              value={svcKm}
              onChange={(e) => setSvcKm(e.target.value)}
              placeholder={String(data?.vehicle?.currentOdometerKm ?? '')}
            />
          </MfgField>
          <MfgField label="Workshop / vendor">
            <MfgInput value={svcVendor} onChange={(e) => setSvcVendor(e.target.value)} />
          </MfgField>
          <MfgField label="Work done">
            <MfgInput value={svcDesc} onChange={(e) => setSvcDesc(e.target.value)} placeholder="Oil, chain, general…" />
          </MfgField>
        </div>
        <MfgBtn
          onClick={() => serviceM.mutate()}
          disabled={!svcKm || serviceM.isPending}
        >
          Save service
        </MfgBtn>
      </MfgCard>

      <MfgCard>
        <h2 className="text-base font-bold text-stone-900 mb-4">Compliance documents</h2>
        <ul className="divide-y divide-stone-100 mb-6">
          {(data?.documents ?? []).length === 0 ? (
            <li className="py-4 text-sm text-stone-500">No documents yet — add RC, insurance, PUCC, etc.</li>
          ) : (
            (data?.documents ?? []).map((d) => (
              <li key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-800">
                    {d.docType}
                    {d.documentNo ? ` · ${d.documentNo}` : ''}
                  </p>
                  <p className="text-xs text-stone-500">
                    Expires: {d.expiresOn ?? '—'}
                    {d.expiryStatus === 'expired' ? ' · Expired' : ''}
                    {d.expiryStatus === 'expiring' ? ' · Expiring soon' : ''}
                  </p>
                </div>
                <div className="flex gap-2 items-center">
                  {d.fileUrl ? (
                    <a
                      href={resolveUploadMediaUrl(d.fileUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-emerald-800 underline"
                    >
                      View file
                    </a>
                  ) : (
                    <label className="text-xs font-semibold text-emerald-800 cursor-pointer underline">
                      Upload
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadM.mutate({ docId: d.id, file: f });
                        }}
                      />
                    </label>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>

        <h3 className="text-sm font-semibold text-stone-800 mb-3">Add / update document</h3>
        <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
          <MfgField label="Type">
            <MfgSelect value={docType} onChange={(e) => setDocType(e.target.value)}>
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Document no.">
            <MfgInput value={documentNo} onChange={(e) => setDocumentNo(e.target.value)} />
          </MfgField>
          <MfgField label="Issued on">
            <MfgInput type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />
          </MfgField>
          <MfgField label="Expires on">
            <MfgInput type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
          </MfgField>
          <MfgField label="Notes" className="sm:col-span-2">
            <MfgInput value={notes} onChange={(e) => setNotes(e.target.value)} />
          </MfgField>
          <MfgField label="Scan / PDF">
            <input ref={fileRef} type="file" accept="application/pdf,image/*" />
          </MfgField>
        </div>
        <div className="mt-4 flex gap-2">
          <MfgBtn onClick={() => saveDocM.mutate()} disabled={saveDocM.isPending}>
            Save document
          </MfgBtn>
          <Link href="/manufacturing/fleet">
            <MfgBtn variant="secondary">Back to fleet</MfgBtn>
          </Link>
        </div>
      </MfgCard>
    </div>
  );
}
