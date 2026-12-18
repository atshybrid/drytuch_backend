'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';

export default function SalonAppointmentsPage() {
  const qc = useQueryClient();
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [date, setDate] = useState(today);

  const { data: clients } = useQuery({
    queryKey: ['salon-clients'],
    queryFn: () => salonApi.clients(),
  });
  const { data: services } = useQuery({
    queryKey: ['salon-services'],
    queryFn: salonApi.services,
  });
  const { data: staff } = useQuery({
    queryKey: ['salon-staff'],
    queryFn: salonApi.staff,
  });
  const { data, isLoading } = useQuery({
    queryKey: ['salon-appts', date],
    queryFn: () =>
      salonApi.appointments({
        from: `${date}T00:00:00.000Z`,
        to: `${date}T23:59:59.999Z`,
      }),
  });

  const [form, setForm] = useState({
    clientId: '',
    serviceId: '',
    staffId: '',
    time: '11:00',
    source: 'WALK_IN',
  });

  const book = useMutation({
    mutationFn: () =>
      salonApi.createAppointment({
        clientId: form.clientId,
        serviceId: form.serviceId,
        staffId: form.staffId || undefined,
        startAt: new Date(`${date}T${form.time}:00`).toISOString(),
        source: form.source,
      }),
    onSuccess: () => {
      toast.success('Booked');
      qc.invalidateQueries({ queryKey: ['salon-appts'] });
      qc.invalidateQueries({ queryKey: ['salon-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const statusMu = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      salonApi.updateAppointmentStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salon-appts'] });
      qc.invalidateQueries({ queryKey: ['salon-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.clientId || !form.serviceId) {
      toast.error('Select client and service');
      return;
    }
    book.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl text-[#1F4D3A]">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-[#5C6B63]">Walk-in, phone, and online bookings</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-2xl border border-[#1F4D3A]/15 bg-white/80 px-3 py-2"
        />
      </div>

      <form
        onSubmit={onSubmit}
        className="grid gap-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5 md:grid-cols-5"
      >
        <select
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.clientId}
          onChange={(e) => setForm({ ...form, clientId: e.target.value })}
        >
          <option value="">Client</option>
          {(clients?.clients ?? []).map((c) => (
            <option key={String(c.id)} value={String(c.id)}>
              {String(c.name)} · {String(c.mobile)}
            </option>
          ))}
        </select>
        <select
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.serviceId}
          onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
        >
          <option value="">Service</option>
          {(services?.services ?? []).map((s) => (
            <option key={String(s.id)} value={String(s.id)}>
              {String(s.name)}
            </option>
          ))}
        </select>
        <select
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.staffId}
          onChange={(e) => setForm({ ...form, staffId: e.target.value })}
        >
          <option value="">Any staff</option>
          {(staff?.staff ?? []).map((s) => (
            <option key={String(s.id)} value={String(s.id)}>
              {String(s.name)}
            </option>
          ))}
        </select>
        <input
          type="time"
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.time}
          onChange={(e) => setForm({ ...form, time: e.target.value })}
        />
        <button
          type="submit"
          className="rounded-xl bg-[#1F4D3A] px-4 py-2.5 text-sm font-semibold text-white"
        >
          Book slot
        </button>
      </form>

      <div className="space-y-3">
        {isLoading && <p className="text-sm text-[#5C6B63]">Loading…</p>}
        {(data?.appointments ?? []).map((a) => (
          <div
            key={String(a.id)}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1F4D3A]/10 bg-white/80 px-4 py-3"
          >
            <div>
              <p className="font-medium">
                {(a.client as { name?: string })?.name} ·{' '}
                {(a.service as { name?: string })?.name}
              </p>
              <p className="text-sm text-[#5C6B63]">
                {new Date(String(a.startAt)).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {(a.staff as { name?: string })?.name
                  ? ` · ${(a.staff as { name?: string }).name}`
                  : ''}
                {' · '}
                {String(a.source)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {['CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => statusMu.mutate({ id: String(a.id), status: st })}
                    className={`rounded-full px-3 py-1 text-xs ${
                      a.status === st
                        ? 'bg-[#1F4D3A] text-white'
                        : 'bg-[#1F4D3A]/8 text-[#1F4D3A]'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ),
              )}
            </div>
          </div>
        ))}
        {!isLoading && !(data?.appointments ?? []).length && (
          <p className="rounded-2xl border border-dashed border-[#1F4D3A]/20 px-4 py-8 text-center text-sm text-[#5C6B63]">
            No bookings for this day
          </p>
        )}
      </div>
    </div>
  );
}
