'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';

export default function SalonClientsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['salon-clients', search],
    queryFn: () => salonApi.clients(search || undefined),
  });
  const detail = useQuery({
    queryKey: ['salon-client', selected],
    queryFn: () => salonApi.client(selected!),
    enabled: !!selected,
  });

  const [form, setForm] = useState({ name: '', mobile: '', notes: '', tags: '' });
  const create = useMutation({
    mutationFn: () =>
      salonApi.createClient({
        name: form.name,
        mobile: form.mobile,
        notes: form.notes || undefined,
        tags: form.tags
          ? form.tags.split(',').map((t) => t.trim()).filter(Boolean)
          : [],
      }),
    onSuccess: () => {
      toast.success('Client added');
      setForm({ name: '', mobile: '', notes: '', tags: '' });
      qc.invalidateQueries({ queryKey: ['salon-clients'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl text-[#1F4D3A]">
          Customer CMS
        </h1>
        <p className="mt-1 text-sm text-[#5C6B63]">
          Profiles, visit history, spend, allergies & preferences
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid gap-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5 md:grid-cols-4"
      >
        <input
          placeholder="Name"
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <input
          placeholder="Mobile"
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.mobile}
          onChange={(e) => setForm({ ...form, mobile: e.target.value })}
          required
        />
        <input
          placeholder="Tags (VIP, Bridal)"
          className="rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5"
          value={form.tags}
          onChange={(e) => setForm({ ...form, tags: e.target.value })}
        />
        <button
          type="submit"
          className="rounded-xl bg-[#1F4D3A] px-4 py-2.5 text-sm font-semibold text-white"
        >
          Add client
        </button>
      </form>

      <input
        placeholder="Search name / mobile"
        className="w-full rounded-2xl border border-[#1F4D3A]/15 bg-white/80 px-4 py-3"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80">
          {isLoading && <p className="p-4 text-sm text-[#5C6B63]">Loading…</p>}
          {(data?.clients ?? []).map((c) => (
            <button
              key={String(c.id)}
              type="button"
              onClick={() => setSelected(String(c.id))}
              className={`flex w-full items-center justify-between border-b border-[#1F4D3A]/8 px-4 py-3 text-left last:border-0 ${
                selected === c.id ? 'bg-[#1F4D3A]/5' : ''
              }`}
            >
              <div>
                <p className="font-medium">{String(c.name)}</p>
                <p className="text-sm text-[#5C6B63]">{String(c.mobile)}</p>
              </div>
              <div className="text-right text-sm">
                <p>{formatInr(Number(c.totalSpend ?? 0))}</p>
                <p className="text-xs text-[#8B6B4A]">{String(c.visitCount ?? 0)} visits</p>
              </div>
            </button>
          ))}
        </div>

        <div className="rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5">
          {!selected && (
            <p className="text-sm text-[#5C6B63]">Select a client to see history</p>
          )}
          {detail.data && (
            <div className="space-y-4">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1F4D3A]">
                  {(detail.data.client as { name?: string })?.name}
                </h2>
                <p className="text-sm text-[#5C6B63]">
                  {(detail.data.client as { mobile?: string })?.mobile}
                  {(detail.data.client as { notes?: string })?.notes
                    ? ` · ${(detail.data.client as { notes?: string }).notes}`
                    : ''}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-[#8B6B4A]">Recent visits</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {((detail.data.appointments as Array<Record<string, unknown>>) ?? []).map(
                    (a) => (
                      <li key={String(a.id)} className="flex justify-between">
                        <span>
                          {(a.service as { name?: string })?.name} · {String(a.status)}
                        </span>
                        <span className="text-[#5C6B63]">
                          {new Date(String(a.startAt)).toLocaleDateString()}
                        </span>
                      </li>
                    ),
                  )}
                </ul>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-[#8B6B4A]">Invoices</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {((detail.data.invoices as Array<Record<string, unknown>>) ?? []).map((inv) => (
                    <li key={String(inv.id)} className="flex justify-between">
                      <span>{String(inv.invoiceNo)}</span>
                      <span>{formatInr(Number(inv.total))}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
