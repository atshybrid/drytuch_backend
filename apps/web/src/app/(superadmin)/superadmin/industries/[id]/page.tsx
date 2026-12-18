'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

const FIELD_TYPES = ['TEXT', 'NUMBER', 'DECIMAL', 'DATE', 'BOOLEAN', 'SELECT'];
const MODULE_CODES = [
  'sales',
  'purchase',
  'inventory',
  'partner',
  'catalog',
  'ai',
  'storefront',
  'manufacture',
  'digital_marketing',
  'accounting',
  'salon',
  'appointments',
  'memberships',
  'workspace',
  'leases',
  'billing',
];

export default function IndustryDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['sa-industry', id],
    queryFn: () => platformApi.industry(id),
  });

  const [meta, setMeta] = useState({ name: '', description: '' });
  const [field, setField] = useState({
    name: '',
    code: '',
    fieldType: 'TEXT',
    isRequired: false,
  });

  useEffect(() => {
    if (!data) return;
    setMeta({ name: data.name, description: data.description ?? '' });
  }, [data]);

  const saveMeta = useMutation({
    mutationFn: () =>
      platformApi.updateIndustry(id, {
        name: meta.name,
        description: meta.description || undefined,
      }),
    onSuccess: () => {
      toast.success('Industry updated');
      qc.invalidateQueries({ queryKey: ['sa-industry', id] });
      qc.invalidateQueries({ queryKey: ['sa-industries'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const addField = useMutation({
    mutationFn: () =>
      platformApi.addIndustryField(id, {
        name: field.name,
        code: field.code.toUpperCase().replace(/\s+/g, '_'),
        fieldType: field.fieldType,
        isRequired: field.isRequired,
      }),
    onSuccess: () => {
      toast.success('Field added');
      setField({ name: '', code: '', fieldType: 'TEXT', isRequired: false });
      qc.invalidateQueries({ queryKey: ['sa-industry', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const removeField = useMutation({
    mutationFn: (fieldId: string) => platformApi.deleteIndustryField(fieldId),
    onSuccess: () => {
      toast.success('Field removed');
      qc.invalidateQueries({ queryKey: ['sa-industry', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const toggleModule = useMutation({
    mutationFn: (payload: { moduleCode: string; isEnabled: boolean }) =>
      platformApi.upsertIndustryModule(id, payload),
    onSuccess: () => {
      toast.success('Module updated');
      qc.invalidateQueries({ queryKey: ['sa-industry', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  if (isLoading) return <p className="text-slate-500">Loading industry…</p>;
  if (!data) return <p className="text-slate-500">Industry not found</p>;

  const enabled = new Set(
    (data.industryModules ?? []).filter((m) => m.isEnabled).map((m) => m.moduleCode),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/superadmin/industries" className="text-sm text-slate-500 hover:text-slate-900">
          ← Industries
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">{data.name}</h1>
        <p className="text-sm text-slate-500">{data.code}</p>
        <Link
          href={`/superadmin/masters?industry=${data.code}`}
          className="mt-3 inline-block text-sm font-medium text-slate-700 underline"
        >
          Open industry masters (categories, brands, voice aliases) →
        </Link>
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Details</h2>
        <input
          value={meta.name}
          onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))}
          className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
        />
        <textarea
          value={meta.description}
          onChange={(e) => setMeta((m) => ({ ...m, description: e.target.value }))}
          rows={2}
          className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
          placeholder="Description"
        />
        <button
          type="button"
          disabled={saveMeta.isPending}
          onClick={() => saveMeta.mutate()}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          Save details
        </button>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Industry modules</h2>
        <p className="text-xs text-slate-500">
          Enable ERP / ecommerce modules for tenants in this industry.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODULE_CODES.map((code) => {
            const on = enabled.has(code);
            return (
              <label
                key={code}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              >
                <span className="font-medium capitalize text-slate-800">{code}</span>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) =>
                    toggleModule.mutate({ moduleCode: code, isEnabled: e.target.checked })
                  }
                />
              </label>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Custom fields</h2>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {(data.industryFields ?? []).length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-400">No custom fields yet</li>
          ) : (
            (data.industryFields ?? []).map((f) => (
              <li key={f.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{f.name}</p>
                  <p className="text-xs text-slate-400">
                    {f.code} · {f.fieldType}
                    {f.isRequired ? ' · required' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeField.mutate(f.id)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </li>
            ))
          )}
        </ul>

        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            addField.mutate();
          }}
          className="grid gap-2 sm:grid-cols-2"
        >
          <input
            required
            placeholder="Field name"
            value={field.name}
            onChange={(e) => setField((f) => ({ ...f, name: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <input
            required
            placeholder="Code"
            value={field.code}
            onChange={(e) => setField((f) => ({ ...f, code: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <select
            value={field.fieldType}
            onChange={(e) => setField((f) => ({ ...f, fieldType: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          >
            {FIELD_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={field.isRequired}
              onChange={(e) => setField((f) => ({ ...f, isRequired: e.target.checked }))}
            />
            Required
          </label>
          <button
            type="submit"
            disabled={addField.isPending}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2 disabled:opacity-50"
          >
            Add field
          </button>
        </form>
      </section>
    </div>
  );
}
