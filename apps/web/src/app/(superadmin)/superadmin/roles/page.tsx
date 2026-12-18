'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

export default function RolesPage() {
  const qc = useQueryClient();
  const rolesQ = useQuery({
    queryKey: ['sa-roles'],
    queryFn: () => platformApi.roles(),
  });
  const permsQ = useQuery({
    queryKey: ['sa-permissions'],
    queryFn: () => platformApi.permissions(),
  });

  const [selectedId, setSelectedId] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', description: '' });
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());

  const roleDetailQ = useQuery({
    queryKey: ['sa-role', selectedId],
    queryFn: () => platformApi.role(selectedId),
    enabled: Boolean(selectedId),
  });

  useEffect(() => {
    const roles = rolesQ.data?.data ?? [];
    if (!selectedId && roles[0]?.id) setSelectedId(roles[0].id);
  }, [rolesQ.data, selectedId]);

  useEffect(() => {
    const assigned =
      roleDetailQ.data?.rolePermissions?.map((rp) => rp.permission.id) ?? [];
    setSelectedPerms(new Set(assigned));
  }, [roleDetailQ.data]);

  const byModule = useMemo(() => {
    const map = new Map<string, typeof permsQ.data>();
    for (const p of permsQ.data ?? []) {
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [permsQ.data]);

  const create = useMutation({
    mutationFn: () =>
      platformApi.createRole({
        name: form.name,
        code: form.code.toUpperCase().replace(/\s+/g, '_'),
        description: form.description || undefined,
      }),
    onSuccess: () => {
      toast.success('Role created');
      setCreateOpen(false);
      setForm({ name: '', code: '', description: '' });
      qc.invalidateQueries({ queryKey: ['sa-roles'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const savePerms = useMutation({
    mutationFn: () =>
      platformApi.assignRolePermissions(selectedId, [...selectedPerms]),
    onSuccess: () => {
      toast.success('Permissions saved');
      qc.invalidateQueries({ queryKey: ['sa-role', selectedId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function toggle(id: string) {
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Roles & access</h1>
          <p className="mt-1 text-sm text-slate-500">
            Platform RBAC — create roles and assign permission modules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen((v) => !v)}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          {createOpen ? 'Cancel' : 'New role'}
        </button>
      </div>

      {createOpen && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            create.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2"
        >
          <input
            required
            placeholder="Role name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <input
            required
            placeholder="Code"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5"
          />
          <input
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2.5 sm:col-span-2"
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2 disabled:opacity-50"
          >
            Create role
          </button>
        </form>
      )}

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <aside className="rounded-2xl border border-slate-200 bg-white p-2">
          <ul className="space-y-1">
            {(rolesQ.data?.data ?? []).map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full rounded-xl px-3 py-2.5 text-left text-sm ${
                    selectedId === r.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="block font-medium">{r.name}</span>
                  <span
                    className={`text-xs ${
                      selectedId === r.id ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {r.code}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          {!selectedId ? (
            <p className="text-slate-500">Select a role</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">
                    {roleDetailQ.data?.name ?? '…'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedPerms.size} permissions selected
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savePerms.isPending}
                  onClick={() => savePerms.mutate()}
                  className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {savePerms.isPending ? 'Saving…' : 'Save permissions'}
                </button>
              </div>

              <div className="mt-4 max-h-[60vh] space-y-4 overflow-y-auto">
                {byModule.map(([module, perms]) => (
                  <div key={module}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {module}
                    </p>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {(perms ?? []).map((p) => (
                        <label
                          key={p.id}
                          className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={selectedPerms.has(p.id)}
                            onChange={() => toggle(p.id)}
                          />
                          <span>
                            <span className="font-medium text-slate-800">{p.code}</span>
                            {p.name ? (
                              <span className="block text-xs text-slate-400">{p.name}</span>
                            ) : null}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
