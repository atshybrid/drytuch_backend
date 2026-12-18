'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { formInputClass, formSelectClass } from '@/lib/forms/input-classes';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';

export function AttendanceMobileLeave() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ leaveTypeId: '', fromDate: '', toDate: '', days: '1', reason: '' });

  const typesQ = useQuery({ queryKey: ['mfg-leave-types'], queryFn: () => manufacturingApi.hrmLeaveTypes() });
  const reqQ = useQuery({ queryKey: ['mfg-my-leave-requests'], queryFn: () => manufacturingApi.myLeaveRequests() });
  const balQ = useQuery({ queryKey: ['mfg-my-leave-balances'], queryFn: () => manufacturingApi.myLeaveBalances() });

  const types = (typesQ.data as { types?: { id: string; name: string }[] })?.types ?? [];
  const requests = (reqQ.data as { requests?: Record<string, unknown>[] })?.requests ?? [];
  const balances = (balQ.data as { balances?: { remaining: number; leaveType: { name: string } }[] })?.balances ?? [];

  const apply = useMutation({
    mutationFn: () =>
      manufacturingApi.applyMyLeave({
        ...form,
        days: Number(form.days),
      }),
    onSuccess: () => {
      toast.success('Leave request submitted');
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['mfg-my-leave-requests'] });
      qc.invalidateQueries({ queryKey: ['mfg-my-leave-balances'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not apply leave'),
  });

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <CalendarDays size={16} className="text-emerald-700" />
          Leave
        </h2>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-9 rounded-lg bg-emerald-800 px-3 text-xs font-semibold text-white"
        >
          Apply leave
        </button>
      </div>

      {balances.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {balances.slice(0, 4).map((b, i) => (
            <div key={i} className="rounded-xl border border-stone-200 bg-white p-3 text-xs">
              <p className="text-stone-500">{b.leaveType.name}</p>
              <p className="text-lg font-bold text-emerald-900">{Number(b.remaining)}</p>
              <p className="text-2xs text-stone-400">days left</p>
            </div>
          ))}
        </div>
      ) : null}

      {requests.length > 0 ? (
        <div className="space-y-2">
          {requests.slice(0, 5).map((r) => (
            <div key={r.id as string} className="rounded-xl border border-stone-200 bg-white p-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">{(r.leaveType as { name?: string })?.name}</span>
                <span className="text-xs font-bold text-stone-500">{r.status as string}</span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                {String(r.fromDate).slice(0, 10)} – {String(r.toDate).slice(0, 10)} · {r.days as number} day(s)
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-stone-500">No leave requests yet.</p>
      )}

      <MobileBottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Apply leave"
        footer={
          <button
            type="button"
            disabled={!form.leaveTypeId || !form.fromDate || apply.isPending}
            onClick={() => apply.mutate()}
            className="flex w-full min-h-11 items-center justify-center rounded-xl bg-emerald-800 text-sm font-bold text-white disabled:opacity-50"
          >
            Submit request
          </button>
        }
      >
        <div className="space-y-3 pb-2">
          <label className="block text-sm font-medium">
            Leave type
            <select className={`${formSelectClass()} mt-1`} value={form.leaveTypeId} onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}>
              <option value="">Select</option>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            From
            <input type="date" className={`${formInputClass()} mt-1`} value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            To
            <input type="date" className={`${formInputClass()} mt-1`} value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Days
            <input type="number" step="0.5" className={`${formInputClass()} mt-1`} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Reason
            <input className={`${formInputClass()} mt-1`} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </label>
        </div>
      </MobileBottomSheet>
    </section>
  );
}
