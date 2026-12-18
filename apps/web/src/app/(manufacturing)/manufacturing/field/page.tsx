'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { MfgPageHeader, MfgCard, MfgBtn, MfgField } from '@/components/manufacturing/manufacturing-ui';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { FieldRoutesPanel } from '@/features/manufacturing/field/field-routes-panel';
import { HrmFieldShopsPanel } from '@/features/manufacturing/hrm/hrm-field-shops-panel';
import { mfgCanManageHrm } from '@/lib/mfg-permissions';

function inr(n: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
}

export default function FieldOpsPage() {
  const qc = useQueryClient();
  const canManageShops = mfgCanManageHrm();
  const [assignEmployeeId, setAssignEmployeeId] = useState('');
  const [assignVehicleId, setAssignVehicleId] = useState('');
  const overviewQ = useQuery({
    queryKey: ['mfg-field-overview'],
    queryFn: () => manufacturingApi.fieldAdminOverview(),
  });
  const overview = (overviewQ.data as { summary?: Record<string, number>; recentVisits?: Array<Record<string, unknown>> }) ?? {};

  const handoversQ = useQuery({
    queryKey: ['mfg-field-handovers'],
    queryFn: () => manufacturingApi.fieldListCashHandovers(),
  });
  const handovers =
    (handoversQ.data as { handovers?: Array<Record<string, unknown>> })?.handovers ?? [];

  const ownerPayQ = useQuery({
    queryKey: ['mfg-field-owner-payments'],
    queryFn: () => manufacturingApi.fieldPendingOwnerPayments(),
  });
  const ownerPayments =
    (ownerPayQ.data as { payments?: Array<Record<string, unknown>> })?.payments ?? [];

  const accountsPayQ = useQuery({
    queryKey: ['mfg-field-accounts-payments'],
    queryFn: () => manufacturingApi.fieldPendingAccountsPayments(),
  });
  const accountsPayments =
    (accountsPayQ.data as { payments?: Array<Record<string, unknown>> })?.payments ?? [];

  const repsQ = useQuery({
    queryKey: ['mfg-field-reps', 'all'],
    queryFn: () => manufacturingApi.fieldListReps({ allActive: true }),
  });
  const reps = (repsQ.data as { reps?: Array<Record<string, unknown>> })?.reps ?? [];

  const vehiclesQ = useQuery({
    queryKey: ['mfg-fleet-vehicles'],
    queryFn: () => manufacturingApi.fleetListVehicles(),
  });
  const vehicles =
    (vehiclesQ.data as { vehicles?: Array<{ id: string; registrationNo: string; nickname?: string }> })?.vehicles ?? [];

  const repOptions = reps.map((r) => ({
    value: String(r.id),
    label: String(r.fullName),
    description: `${r.employeeCode}${r.roleCode ? ` · ${r.roleCode}` : ''}${
      r.vehicle ? ` · ${(r.vehicle as { registrationNo?: string }).registrationNo}` : ''
    }`,
  }));
  const vehicleOptions = vehicles.map((v) => ({
    value: v.id,
    label: v.registrationNo,
    description: v.nickname ?? '',
  }));

  const approveAcctM = useMutation({
    mutationFn: (id: string) => manufacturingApi.fieldApproveCashHandoverAccountant(id),
    onSuccess: () => {
      toast.success('Accounts approved');
      qc.invalidateQueries({ queryKey: ['mfg-field-handovers'] });
      qc.invalidateQueries({ queryKey: ['mfg-field-overview'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const approveOwnerM = useMutation({
    mutationFn: (id: string) => manufacturingApi.fieldApproveCashHandoverOwner(id),
    onSuccess: () => {
      toast.success('Owner signed off — posted to cash book');
      qc.invalidateQueries({ queryKey: ['mfg-field-handovers'] });
      qc.invalidateQueries({ queryKey: ['mfg-field-overview'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const approvePayOwnerM = useMutation({
    mutationFn: (id: string) => manufacturingApi.fieldApproveOwnerPayment(id),
    onSuccess: () => {
      toast.success('Cash collection posted');
      qc.invalidateQueries({ queryKey: ['mfg-field-owner-payments'] });
      qc.invalidateQueries({ queryKey: ['mfg-field-overview'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const approvePayAcctM = useMutation({
    mutationFn: (id: string) => manufacturingApi.fieldApproveAccountsPayment(id),
    onSuccess: () => {
      toast.success('Payment approved');
      qc.invalidateQueries({ queryKey: ['mfg-field-accounts-payments'] });
      qc.invalidateQueries({ queryKey: ['mfg-field-owner-payments'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const assignM = useMutation({
    mutationFn: () =>
      manufacturingApi.fieldAssignFleetVehicle({
        employeeId: assignEmployeeId,
        vehicleId: assignVehicleId,
      }),
    onSuccess: () => {
      toast.success('Vehicle assigned');
      setAssignEmployeeId('');
      setAssignVehicleId('');
      qc.invalidateQueries({ queryKey: ['mfg-field-reps'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const s = overview.summary ?? {};

  return (
    <div className="space-y-8 pb-16">
      <MfgPageHeader
        title="Field ops"
        subtitle="Route reps · visits · collections · cash handover · fleet"
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {[
          { label: 'Visits today', value: s.visitsToday ?? 0 },
          { label: 'Active routes', value: s.activeRoutes ?? 0 },
          { label: 'Field reps', value: s.activeFieldReps ?? 0 },
          { label: 'Open handovers', value: s.openHandovers ?? 0 },
          { label: 'Pay · accounts', value: s.paymentsPendingAccounts ?? 0 },
          { label: 'Pay · owner', value: s.paymentsPendingOwner ?? 0 },
        ].map((k) => (
          <MfgCard key={k.label} className="p-4">
            <p className="text-xs font-semibold uppercase text-stone-500">{k.label}</p>
            <p className="mt-1 text-2xl font-bold text-stone-900">{k.value}</p>
          </MfgCard>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/manufacturing/hrm" className="text-emerald-700 underline">HR — Field rep role & legal entity</Link>
        <Link href="/manufacturing/fleet" className="text-emerald-700 underline">Fleet vehicles</Link>
        <Link href="/manufacturing/partners" className="text-emerald-700 underline">Partners (dealers / distributors)</Link>
      </div>

      <HrmFieldShopsPanel canManage={canManageShops} variant="field" />

      <MfgCard className="p-6">
        <FieldRoutesPanel repOptions={repOptions} />
      </MfgCard>

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900">Assign vehicle to rep</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <MfgField label="Field rep">
            <WebSearchSelect
              options={repOptions}
              value={assignEmployeeId}
              onChange={setAssignEmployeeId}
              placeholder="Select employee"
              emptyLabel={repsQ.isLoading ? 'Loading…' : 'No employees in HR'}
            />
          </MfgField>
          <MfgField label="Vehicle">
            <WebSearchSelect
              options={vehicleOptions}
              value={assignVehicleId}
              onChange={setAssignVehicleId}
              placeholder="Select vehicle"
              emptyLabel={vehiclesQ.isLoading ? 'Loading…' : 'No vehicles — add under Fleet'}
            />
          </MfgField>
        </div>
        <MfgBtn
          className="mt-4"
          disabled={!assignEmployeeId || !assignVehicleId || assignM.isPending}
          onClick={() => assignM.mutate()}
        >
          Assign vehicle
        </MfgBtn>
      </MfgCard>

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900">Today&apos;s shop visits</h2>
        <ul className="mt-3 max-h-64 overflow-y-auto text-sm divide-y divide-stone-100">
          {(overview.recentVisits ?? []).length === 0 ? (
            <li className="py-4 text-stone-500">No visits logged today.</li>
          ) : (
            (overview.recentVisits ?? []).map((v) => (
              <li key={String(v.id)} className="py-2 flex justify-between gap-2">
                <span>
                  <span className="font-medium">{String(v.employeeName)}</span>
                  <span className="text-stone-500"> @ {String(v.workSiteName ?? '—')}</span>
                </span>
                <span className="text-stone-400 shrink-0">{new Date(String(v.punchedAt)).toLocaleTimeString()}</span>
              </li>
            ))
          )}
        </ul>
      </MfgCard>

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900">Collections — accounts approval</h2>
        <ul className="mt-3 space-y-2">
          {accountsPayments.length === 0 ? (
            <li className="text-sm text-stone-500">None pending.</li>
          ) : (
            accountsPayments.map((p) => (
              <li key={String(p.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div>
                  <p className="font-medium">{String(p.billNo)} · {String(p.customerName)}</p>
                  <p className="text-stone-500">{inr(Number(p.amount))} · {String(p.paymentMode)}</p>
                </div>
                <MfgBtn size="sm" onClick={() => approvePayAcctM.mutate(String(p.id))} disabled={approvePayAcctM.isPending}>
                  Approve
                </MfgBtn>
              </li>
            ))
          )}
        </ul>
      </MfgCard>

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900">Collections — owner (field cash)</h2>
        <ul className="mt-3 space-y-2">
          {ownerPayments.length === 0 ? (
            <li className="text-sm text-stone-500">None pending.</li>
          ) : (
            ownerPayments.map((p) => (
              <li key={String(p.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div>
                  <p className="font-medium">{String(p.billNo)} · {String(p.customerName)}</p>
                  <p className="text-stone-500">{inr(Number(p.amount))} · {String(p.paymentMode)}</p>
                </div>
                <MfgBtn size="sm" onClick={() => approvePayOwnerM.mutate(String(p.id))} disabled={approvePayOwnerM.isPending}>
                  Owner approve & post
                </MfgBtn>
              </li>
            ))
          )}
        </ul>
      </MfgCard>

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900">Physical cash handovers</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-stone-500">
                <th className="py-2 pr-4">Rep</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {handovers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-stone-500">No handovers yet.</td>
                </tr>
              ) : (
                handovers.map((h) => {
                  const id = String(h.id);
                  const status = String(h.status);
                  return (
                    <tr key={id} className="border-b border-stone-100">
                      <td className="py-3 pr-4 font-medium">{String(h.employeeName)}</td>
                      <td className="py-3 pr-4">{String(h.businessDate).slice(0, 10)}</td>
                      <td className="py-3 pr-4">{inr(Number(h.amountInr))}</td>
                      <td className="py-3 pr-4">{status}</td>
                      <td className="py-3 flex flex-wrap gap-2">
                        {status === 'SUBMITTED' ? (
                          <MfgBtn size="sm" onClick={() => approveAcctM.mutate(id)} disabled={approveAcctM.isPending}>
                            Accounts
                          </MfgBtn>
                        ) : null}
                        {status === 'ACCOUNTANT_APPROVED' ? (
                          <MfgBtn size="sm" onClick={() => approveOwnerM.mutate(id)} disabled={approveOwnerM.isPending}>
                            Owner
                          </MfgBtn>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </MfgCard>
    </div>
  );
}
