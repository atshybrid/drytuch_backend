'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

export default function IndustriesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['sa-industries'],
    queryFn: () => platformApi.industries(),
  });
  const [form, setForm] = useState({ name: '', code: '', description: '' });
  const [open, setOpen] = useState(false);

  const create = useMutation({
    mutationFn: () =>
      platformApi.createIndustry({
        name: form.name,
        code: form.code.toUpperCase().replace(/\s+/g, '_'),
        description: form.description || undefined,
      }),
    onSuccess: () => {
      toast.success('Industry created');
      setForm({ name: '', code: '', description: '' });
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['sa-industries'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Industries</h1>
          <p className="mt-1 text-sm text-slate-500">
            Multi-industry engine — fields, modules, and tenant mapping per vertical.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          {open ? 'Cancel' : 'Add industry'}
        </button>
      </div>

      {open && (
        <form
          onSubmit={onSubmit}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Name (e.g. Pharma Retail)"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="rounded-xl border border-slate-200 px-3 py-2.5"
            />
            <input
              required
              placeholder="Code (e.g. PHARMA_RETAIL)"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              className="rounded-xl border border-slate-200 px-3 py-2.5"
            />
          </div>
          <input
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {create.isPending ? 'Creating…' : 'Create'}
          </button>
        </form>
      )}

      {isLoading ? (
        <p className="text-slate-500">Loading…</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {(data ?? []).map((ind) => (
              <li key={ind.id}>
                <Link
                  href={`/superadmin/industries/${ind.id}`}
                  className="flex items-center justify-between px-5 py-4 hover:bg-slate-50"
                >
                  <div>
                    <p className="font-medium text-slate-900">{ind.name}</p>
                    <p className="text-sm text-slate-500">
                      {ind.code}
                      {ind.description ? ` · ${ind.description}` : ''}
                    </p>
                  </div>
                  <span className="text-sm text-slate-400">Configure →</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
