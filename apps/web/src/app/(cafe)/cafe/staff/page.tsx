'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';
import { formatInr } from '@/lib/utils';

type Tab = 'attendance' | 'roster' | 'payroll';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function CafeStaffPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('attendance');
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [payFrom, setPayFrom] = useState(defaultFrom);
  const [payTo, setPayTo] = useState(defaultTo);

  const staffQ = useQuery({ queryKey: ['cafe-staff-roster'], queryFn: cafeApi.listCafeStaff });
  const attQ = useQuery({
    queryKey: ['cafe-staff-attendance'],
    queryFn: cafeApi.staffAttendanceToday,
    refetchInterval: 60000,
  });
  const payrollPreviewQ = useQuery({
    queryKey: ['cafe-payroll-preview', payFrom, payTo],
    queryFn: () => cafeApi.payrollPreview(payFrom, payTo),
    enabled: tab === 'payroll',
  });
  const payrollRunsQ = useQuery({
    queryKey: ['cafe-payroll-runs'],
    queryFn: cafeApi.payrollRuns,
    enabled: tab === 'payroll',
  });

  const [form, setForm] = useState({
    name: '',
    mobile: '',
    role: 'CASHIER',
    wageType: 'MONTHLY' as 'MONTHLY' | 'DAILY',
    baseSalary: 15000,
    dailyWage: 500,
  });

  const create = useMutation({
    mutationFn: () => cafeApi.createCafeStaff(form),
    onSuccess: () => {
      toast.success('Staff added');
      qc.invalidateQueries({ queryKey: ['cafe-staff-roster'] });
      qc.invalidateQueries({ queryKey: ['cafe-staff-attendance'] });
      setForm({ name: '', mobile: '', role: 'CASHIER', wageType: 'MONTHLY', baseSalary: 15000, dailyWage: 500 });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const checkIn = useMutation({
    mutationFn: (staffId: string) => cafeApi.markStaffAttendance({ staffId }),
    onSuccess: () => {
      toast.success('Checked in');
      qc.invalidateQueries({ queryKey: ['cafe-staff-attendance'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const createPayroll = useMutation({
    mutationFn: () =>
      cafeApi.createPayrollRun({ from: payFrom, to: payTo, notes: 'Cafe payroll' }),
    onSuccess: () => {
      toast.success('Payroll run created');
      qc.invalidateQueries({ queryKey: ['cafe-payroll-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approveRun = useMutation({
    mutationFn: (id: string) => cafeApi.approvePayrollRun(id),
    onSuccess: () => {
      toast.success('Approved');
      qc.invalidateQueries({ queryKey: ['cafe-payroll-runs'] });
    },
  });

  const markPaid = useMutation({
    mutationFn: (id: string) => cafeApi.markPayrollPaid(id),
    onSuccess: () => {
      toast.success('Marked paid');
      qc.invalidateQueries({ queryKey: ['cafe-payroll-runs'] });
    },
  });

  const roster = (staffQ.data?.staff ?? []) as Array<{
    id: string;
    name: string;
    mobile?: string;
    role: string;
    wageType?: string;
    baseSalary?: number;
    dailyWage?: number;
  }>;

  const todayStaff = (attQ.data?.staff ?? []) as Array<{
    id: string;
    name: string;
    role: string;
    attendance?: { checkIn?: string } | null;
  }>;

  const preview = payrollPreviewQ.data as {
    totalNet?: number;
    lines?: Array<Record<string, unknown>>;
  };

  const runs = (payrollRunsQ.data?.runs ?? []) as Array<{
    id: string;
    periodFrom: string;
    periodTo: string;
    status: string;
    totalNet: number;
    staffCount?: number;
  }>;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'attendance', label: 'Today' },
    { id: 'roster', label: 'Roster & wages' },
    { id: 'payroll', label: 'Payroll' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">HRM — staff & payroll</h1>
        <p className="text-sm text-stone-500">Attendance · monthly salary · daily wages · payroll runs</p>
      </div>

      <div className="flex gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === t.id ? 'bg-amber-700 text-white' : 'bg-white ring-1 ring-amber-100 text-stone-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'attendance' && (
        <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">Today — {attQ.data?.date ?? '—'}</h2>
          <div className="space-y-2">
            {todayStaff.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-stone-500">{s.role}</p>
                </div>
                {s.attendance?.checkIn ? (
                  <span className="text-xs text-emerald-700">
                    In {new Date(s.attendance.checkIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => checkIn.mutate(s.id)}
                    className="rounded-lg bg-amber-700 px-3 py-1 text-xs font-semibold text-white"
                  >
                    Check in
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'roster' && (
        <>
          <form onSubmit={onSubmit} className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Add staff</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <label>
                Name
                <input required className="mt-1 w-full rounded-xl border px-3 py-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label>
                Mobile
                <input className="mt-1 w-full rounded-xl border px-3 py-2" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
              </label>
              <label>
                Role
                <select className="mt-1 w-full rounded-xl border px-3 py-2" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="CASHIER">Cashier</option>
                  <option value="KITCHEN">Kitchen</option>
                  <option value="MANAGER">Manager</option>
                </select>
              </label>
              <label>
                Wage type
                <select className="mt-1 w-full rounded-xl border px-3 py-2" value={form.wageType} onChange={(e) => setForm({ ...form, wageType: e.target.value as 'MONTHLY' | 'DAILY' })}>
                  <option value="MONTHLY">Monthly salary</option>
                  <option value="DAILY">Daily wage</option>
                </select>
              </label>
              {form.wageType === 'MONTHLY' ? (
                <label>
                  Base salary ₹/mo
                  <input type="number" className="mt-1 w-full rounded-xl border px-3 py-2" value={form.baseSalary} onChange={(e) => setForm({ ...form, baseSalary: Number(e.target.value) })} />
                </label>
              ) : (
                <label>
                  Daily wage ₹/day
                  <input type="number" className="mt-1 w-full rounded-xl border px-3 py-2" value={form.dailyWage} onChange={(e) => setForm({ ...form, dailyWage: Number(e.target.value) })} />
                </label>
              )}
            </div>
            <button type="submit" className="mt-4 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white">Add</button>
          </form>

          <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Roster ({roster.length})</h2>
            <ul className="divide-y text-sm">
              {roster.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-stone-500">
                    {s.role} · {s.wageType === 'DAILY' ? `${formatInr(Number(s.dailyWage ?? 0))}/day` : `${formatInr(Number(s.baseSalary ?? 0))}/mo`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {tab === 'payroll' && (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <label className="text-sm">
              From
              <input type="date" className="ml-2 rounded-lg border px-2 py-1" value={payFrom} onChange={(e) => setPayFrom(e.target.value)} />
            </label>
            <label className="text-sm">
              To
              <input type="date" className="ml-2 rounded-lg border px-2 py-1" value={payTo} onChange={(e) => setPayTo(e.target.value)} />
            </label>
            <button
              type="button"
              onClick={() => createPayroll.mutate()}
              disabled={createPayroll.isPending}
              className="rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Generate run · {formatInr(Number(preview?.totalNet ?? 0))}
            </button>
          </div>

          <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Preview</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-stone-500">
                  <th className="py-2">Staff</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Days</th>
                  <th className="py-2">Net pay</th>
                </tr>
              </thead>
              <tbody>
                {(preview?.lines ?? []).map((l) => (
                  <tr key={String(l.staffId)} className="border-b border-stone-100">
                    <td className="py-2">{String(l.name)}</td>
                    <td className="py-2">{String(l.wageType)}</td>
                    <td className="py-2">{String(l.daysPresent)}</td>
                    <td className="py-2">{formatInr(Number(l.netPay))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Payroll runs</h2>
            <ul className="space-y-2 text-sm">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2">
                  <span>
                    {new Date(r.periodFrom).toLocaleDateString('en-IN')} – {new Date(r.periodTo).toLocaleDateString('en-IN')}
                    · {formatInr(r.totalNet)} · <span className="font-medium">{r.status}</span>
                  </span>
                  <span className="flex gap-2">
                    {r.status === 'DRAFT' && (
                      <button type="button" onClick={() => approveRun.mutate(r.id)} className="text-xs text-amber-800 underline">Approve</button>
                    )}
                    {r.status === 'APPROVED' && (
                      <button type="button" onClick={() => markPaid.mutate(r.id)} className="text-xs text-emerald-800 underline">Mark paid</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
