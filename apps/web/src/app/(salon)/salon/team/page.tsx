'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';
import {
  SalonCard,
  SalonFieldLabel,
  SalonPageHeader,
  SalonTouchButton,
  SalonTouchInput,
  SalonTouchSelect,
} from '@/components/salon/salon-ui';

type Tab = 'today' | 'staff' | 'payroll' | 'attendance';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1)
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function SalonTeamPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('today');
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [payFrom, setPayFrom] = useState(defaultFrom);
  const [payTo, setPayTo] = useState(defaultTo);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const { data: daily, isLoading } = useQuery({
    queryKey: ['salon-staff-daily'],
    queryFn: () => salonApi.staffDailyStats(),
    refetchInterval: 60000,
  });

  const { data: staffData } = useQuery({
    queryKey: ['salon-staff'],
    queryFn: salonApi.staff,
  });

  const { data: payrollPreview } = useQuery({
    queryKey: ['salon-payroll-preview', payFrom, payTo],
    queryFn: () => salonApi.payrollPreview(payFrom, payTo),
    enabled: tab === 'payroll',
  });

  const { data: payrollRuns } = useQuery({
    queryKey: ['salon-payroll-runs'],
    queryFn: salonApi.payrollRuns,
    enabled: tab === 'payroll',
  });

  const staff = daily?.staff ?? [];
  const staffList = staffData?.staff ?? [];

  const [staffForm, setStaffForm] = useState({
    name: '',
    role: 'THERAPIST',
    mobile: '',
    commissionPct: 15,
    baseSalary: 15000,
    color: '#1F4D3A',
  });
  const [editStaffId, setEditStaffId] = useState<string | null>(null);

  const createStaff = useMutation({
    mutationFn: () =>
      editStaffId
        ? salonApi.updateStaff(editStaffId, staffForm)
        : salonApi.createStaff(staffForm),
    onSuccess: () => {
      toast.success(editStaffId ? 'Staff updated' : 'Therapist added');
      qc.invalidateQueries({ queryKey: ['salon-staff'] });
      qc.invalidateQueries({ queryKey: ['salon-staff-daily'] });
      setEditStaffId(null);
      setStaffForm({
        name: '',
        role: 'THERAPIST',
        mobile: '',
        commissionPct: 15,
        baseSalary: 15000,
        color: '#1F4D3A',
      });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const toggleStaffActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      salonApi.updateStaff(id, { isActive }),
    onSuccess: (_, vars) => {
      toast.success(vars.isActive ? 'Staff activated' : 'Staff suspended');
      qc.invalidateQueries({ queryKey: ['salon-staff'] });
      qc.invalidateQueries({ queryKey: ['salon-staff-daily'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteStaffMut = useMutation({
    mutationFn: (id: string) => salonApi.deleteStaff(id),
    onSuccess: () => {
      toast.success('Staff removed');
      qc.invalidateQueries({ queryKey: ['salon-staff'] });
      qc.invalidateQueries({ queryKey: ['salon-staff-daily'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approvePayroll = useMutation({
    mutationFn: (id: string) => salonApi.approvePayroll(id),
    onSuccess: () => {
      toast.success('Payroll approved');
      qc.invalidateQueries({ queryKey: ['salon-payroll-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const markPaidPayroll = useMutation({
    mutationFn: (id: string) => salonApi.markPayrollPaid(id),
    onSuccess: () => {
      toast.success('Marked paid — salary & tips settled');
      qc.invalidateQueries({ queryKey: ['salon-payroll-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createPayroll = useMutation({
    mutationFn: () =>
      salonApi.createPayrollRun({ from: payFrom, to: payTo, notes: 'Monthly payroll' }),
    onSuccess: () => {
      toast.success('Payroll run created');
      qc.invalidateQueries({ queryKey: ['salon-payroll-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const markPresent = useMutation({
    mutationFn: (staffId: string) =>
      salonApi.markAttendance({ staffId, date: today, status: 'PRESENT' }),
    onSuccess: () => {
      toast.success('Marked present');
      qc.invalidateQueries({ queryKey: ['salon-staff-daily'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const tabs: { id: Tab; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'staff', label: 'Staff HRM' },
    { id: 'payroll', label: 'Payroll' },
    { id: 'attendance', label: 'Attendance' },
  ];

  const previewLines = (payrollPreview?.lines ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-6">
      <SalonPageHeader
        eyebrow="HRM · Payroll"
        title="Therapist HRM"
        subtitle="Staff · commission · tips · salary · attendance · payroll runs"
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              tab === t.id
                ? 'bg-[#1F4D3A] text-[#F7F3EC]'
                : 'bg-white text-[#5C6B63] border border-[#1F4D3A]/12'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'today' && (
        <>
          <p className="text-sm text-[#5C6B63]">
            Today · {String(daily?.date ?? today)} · live earnings board
          </p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {staff.map((s) => {
              const row = s as Record<string, unknown>;
              const tday = row.today as Record<string, number>;
              return (
                <SalonCard key={String(row.id)} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ background: String(row.color ?? '#1F4D3A') }}
                    />
                    <h2 className="font-semibold">{String(row.name)}</h2>
                    <span className="text-xs uppercase text-[#5C6B63]">{String(row.role)}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-[#5C6B63]">Billed</dt>
                      <dd className="font-semibold">{tday?.services ?? 0}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5C6B63]">Room</dt>
                      <dd className="font-semibold">{tday?.visitServices ?? 0}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5C6B63]">Revenue</dt>
                      <dd className="font-semibold">{formatInr(tday?.revenue ?? 0)}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5C6B63]">Comm ({Number(row.commissionPct)}%)</dt>
                      <dd className="font-semibold">{formatInr(tday?.commission ?? 0)}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5C6B63]">Tips</dt>
                      <dd className="font-semibold">{formatInr(tday?.tips ?? 0)}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5C6B63]">Today total</dt>
                      <dd className="text-lg font-semibold text-[#1F4D3A]">
                        {formatInr(Number(row.earningsToday ?? 0))}
                      </dd>
                    </div>
                  </dl>
                </SalonCard>
              );
            })}
          </div>
          {isLoading && <p className="text-sm text-[#5C6B63]">Loading…</p>}
        </>
      )}

      {tab === 'staff' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SalonCard>
            <h2 className="mb-3 font-semibold text-[#1F4D3A]">
              {editStaffId ? 'Edit therapist' : 'Add therapist / stylist'}
            </h2>
            <form
              className="space-y-3"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (!staffForm.name) return toast.error('Name required');
                createStaff.mutate();
              }}
            >
              <SalonTouchInput
                placeholder="Full name"
                value={staffForm.name}
                onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              />
              <SalonTouchSelect
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
              >
                <option value="THERAPIST">Therapist</option>
                <option value="STYLIST">Stylist</option>
                <option value="NAIL_TECH">Nail tech</option>
                <option value="RECEPTION">Reception</option>
                <option value="MANAGER">Manager</option>
              </SalonTouchSelect>
              <SalonTouchInput
                placeholder="Mobile (optional)"
                value={staffForm.mobile}
                onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-[#5C6B63]">
                  Commission %
                  <SalonTouchInput
                    type="number"
                    value={staffForm.commissionPct}
                    onChange={(e) =>
                      setStaffForm({ ...staffForm, commissionPct: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="text-xs text-[#5C6B63]">
                  Base salary ₹/mo
                  <SalonTouchInput
                    type="number"
                    value={staffForm.baseSalary}
                    onChange={(e) =>
                      setStaffForm({ ...staffForm, baseSalary: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <SalonTouchButton type="submit" disabled={createStaff.isPending}>
                {createStaff.isPending
                  ? 'Saving…'
                  : editStaffId
                    ? 'Update staff'
                    : 'Add staff'}
              </SalonTouchButton>
              {editStaffId && (
                <button
                  type="button"
                  className="text-sm text-[#5C6B63] underline"
                  onClick={() => {
                    setEditStaffId(null);
                    setStaffForm({
                      name: '',
                      role: 'THERAPIST',
                      mobile: '',
                      commissionPct: 15,
                      baseSalary: 15000,
                      color: '#1F4D3A',
                    });
                  }}
                >
                  Cancel edit
                </button>
              )}
            </form>
          </SalonCard>
          <SalonCard>
            <h2 className="mb-3 font-semibold text-[#1F4D3A]">Team roster</h2>
            <ul className="divide-y divide-[#1F4D3A]/10">
              {staffList.map((s) => {
                const active = s.isActive !== false && !s.deletedAt;
                return (
                  <li key={String(s.id)} className="py-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {String(s.name)}
                          {!active && (
                            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-2xs uppercase text-amber-900">
                              Suspended
                            </span>
                          )}
                        </p>
                        <p className="text-[#5C6B63]">
                          {String(s.role)} · {Number(s.commissionPct ?? 0)}% · ₹
                          {Number(s.baseSalary ?? 0)}/mo
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="rounded-lg bg-[#1F4D3A]/10 px-2 py-1 text-xs text-[#1F4D3A]"
                          onClick={() => {
                            setEditStaffId(String(s.id));
                            setStaffForm({
                              name: String(s.name),
                              role: String(s.role ?? 'THERAPIST'),
                              mobile: String(s.mobile ?? ''),
                              commissionPct: Number(s.commissionPct ?? 15),
                              baseSalary: Number(s.baseSalary ?? 15000),
                              color: String(s.color ?? '#1F4D3A'),
                            });
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900"
                          onClick={() =>
                            toggleStaffActive.mutate({
                              id: String(s.id),
                              isActive: !active,
                            })
                          }
                        >
                          {active ? 'Suspend' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="rounded-lg bg-red-50 px-2 py-1 text-xs text-red-800"
                          onClick={() => {
                            if (confirm(`Remove ${String(s.name)} from team?`)) {
                              deleteStaffMut.mutate(String(s.id));
                            }
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SalonCard>
        </div>
      )}

      {tab === 'payroll' && (
        <div className="space-y-4">
          <SalonCard className="grid gap-3 md:grid-cols-4">
            <label className="text-xs text-[#5C6B63]">
              From
              <SalonTouchInput
                type="date"
                value={payFrom}
                onChange={(e) => setPayFrom(e.target.value)}
              />
            </label>
            <label className="text-xs text-[#5C6B63]">
              To
              <SalonTouchInput
                type="date"
                value={payTo}
                onChange={(e) => setPayTo(e.target.value)}
              />
            </label>
            <div className="md:col-span-2 flex items-end">
              <SalonTouchButton
                type="button"
                onClick={() => createPayroll.mutate()}
                disabled={createPayroll.isPending || previewLines.length === 0}
              >
                Generate payroll run · {formatInr(Number(payrollPreview?.totalNet ?? 0))}
              </SalonTouchButton>
            </div>
          </SalonCard>

          <SalonCard>
            <h2 className="mb-3 font-semibold">Preview · {payFrom} → {payTo}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-[#5C6B63]">
                    <th className="py-2">Staff</th>
                    <th>Services</th>
                    <th>Revenue</th>
                    <th>Commission</th>
                    <th>Tips</th>
                    <th>Base</th>
                    <th>Net pay</th>
                  </tr>
                </thead>
                <tbody>
                  {previewLines.map((l) => (
                    <tr key={String(l.staffId)} className="border-b border-[#1F4D3A]/8">
                      <td className="py-2 font-medium">{String(l.name)}</td>
                      <td>{Number(l.servicesCount)}</td>
                      <td>{formatInr(Number(l.revenue))}</td>
                      <td>{formatInr(Number(l.commission))}</td>
                      <td>{formatInr(Number(l.tips))}</td>
                      <td>{formatInr(Number(l.baseSalary))}</td>
                      <td className="font-semibold text-[#1F4D3A]">
                        {formatInr(Number(l.netPay))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SalonCard>

          <SalonCard>
            <h2 className="mb-3 font-semibold">Payroll history</h2>
            <ul className="divide-y divide-[#1F4D3A]/10">
              {(payrollRuns?.runs ?? []).map((r) => (
                <li
                  key={String(r.id)}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {String(r.periodFrom).slice(0, 10)} → {String(r.periodTo).slice(0, 10)}
                    </p>
                    <p className="text-[#5C6B63]">
                      {String(r.status)} · {Number(r.staffCount)} staff
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#1F4D3A]">
                      {formatInr(Number(r.totalNet))}
                    </span>
                    {r.status === 'DRAFT' && (
                      <SalonTouchButton
                        type="button"
                        variant="ghost"
                        className="!w-auto !min-h-9 !px-3 !text-xs"
                        disabled={approvePayroll.isPending}
                        onClick={() => approvePayroll.mutate(String(r.id))}
                      >
                        Approve
                      </SalonTouchButton>
                    )}
                    {r.status === 'APPROVED' && (
                      <SalonTouchButton
                        type="button"
                        variant="accent"
                        className="!w-auto !min-h-9 !px-3 !text-xs"
                        disabled={markPaidPayroll.isPending}
                        onClick={() => markPaidPayroll.mutate(String(r.id))}
                      >
                        Mark paid
                      </SalonTouchButton>
                    )}
                    {r.status === 'PAID' && (
                      <span className="text-xs font-medium text-emerald-700">Paid ✓</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </SalonCard>
        </div>
      )}

      {tab === 'attendance' && (
        <SalonCard>
          <h2 className="mb-3 font-semibold">Mark attendance · {today}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {staffList.map((s) => (
              <li
                key={String(s.id)}
                className="flex items-center justify-between rounded-xl border border-[#1F4D3A]/10 p-3"
              >
                <span className="font-medium">{String(s.name)}</span>
                <SalonTouchButton
                  type="button"
                  variant="primary"
                  className="!w-auto !min-h-9 !px-3 !text-xs"
                  onClick={() => markPresent.mutate(String(s.id))}
                >
                  Present
                </SalonTouchButton>
              </li>
            ))}
          </ul>
        </SalonCard>
      )}
    </div>
  );
}
