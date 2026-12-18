'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';

const ROLE_OPTIONS = [
  { code: 'TENANT_ADMIN', label: 'Cafe admin — web + team + settings' },
  { code: 'CAFE_MANAGER', label: 'Manager — ops, cash, purchases' },
  { code: 'CAFE_COUNTER', label: 'Counter — billing & passes' },
  { code: 'CAFE_KITCHEN', label: 'Kitchen — KOT board only' },
];

type TeamUser = {
  id: string;
  email: string;
  mobile: string;
  firstName: string;
  lastName: string;
  roles: Array<{ code: string; name: string }>;
  lastLoginAt?: string;
};

function roleLabel(code: string): string {
  return ROLE_OPTIONS.find((r) => r.code === code)?.label ?? code;
}

export default function CafeTeamPage() {
  const qc = useQueryClient();
  const usersQ = useQuery({ queryKey: ['cafe-team-users'], queryFn: cafeApi.listTeamUsers });
  const rolesQ = useQuery({ queryKey: ['cafe-team-roles'], queryFn: cafeApi.listTeamRoles });

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    mpin: '1357',
    password: 'Staff@12345',
    roleCode: 'CAFE_COUNTER',
  });

  const [editUser, setEditUser] = useState<TeamUser | null>(null);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    mpin: '',
    password: '',
    roleCode: 'CAFE_COUNTER',
  });

  const invite = useMutation({
    mutationFn: () => cafeApi.inviteStaff(form),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message ?? 'Staff invited');
      qc.invalidateQueries({ queryKey: ['cafe-team-users'] });
      setForm((f) => ({ ...f, firstName: '', lastName: '', email: '', mobile: '' }));
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Invite failed'),
  });

  const update = useMutation({
    mutationFn: () =>
      cafeApi.updateTeamUser(editUser!.id, {
        firstName: editForm.firstName,
        lastName: editForm.lastName,
        email: editForm.email,
        mobile: editForm.mobile,
        roleCode: editForm.roleCode,
        ...(editForm.mpin ? { mpin: editForm.mpin } : {}),
        ...(editForm.password ? { password: editForm.password } : {}),
      }),
    onSuccess: () => {
      toast.success('User updated');
      setEditUser(null);
      qc.invalidateQueries({ queryKey: ['cafe-team-users'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => cafeApi.removeTeamUser(id),
    onSuccess: () => {
      toast.success('Access removed');
      qc.invalidateQueries({ queryKey: ['cafe-team-users'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Remove failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    invite.mutate();
  }

  function openEdit(u: TeamUser) {
    setEditUser(u);
    setEditForm({
      firstName: u.firstName,
      lastName: u.lastName ?? '',
      email: u.email,
      mobile: u.mobile,
      mpin: '',
      password: '',
      roleCode: u.roles[0]?.code ?? 'CAFE_COUNTER',
    });
  }

  function confirmRemove(u: TeamUser) {
    const name = `${u.firstName} ${u.lastName ?? ''}`.trim();
    if (window.confirm(`Remove login for ${name} (${u.mobile})? They cannot sign in again.`)) {
      remove.mutate(u.id);
    }
  }

  const users = usersQ.data?.users ?? [];
  const roles = rolesQ.data?.roles ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Team & roles</h1>
        <p className="text-sm text-stone-500">
          Cafe admin can add Manager, Counter, Kitchen, or another admin — mobile + MPIN on app and web.
        </p>
      </div>

      <form onSubmit={onSubmit} className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
        <h2 className="mb-4 font-semibold">Add team login</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            First name
            <input
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Last name
            <input
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Email
            <input
              required
              type="email"
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Mobile (login)
            <input
              required
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
            />
          </label>
          <label className="text-sm">
            MPIN (4–6 digits)
            <input
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
              value={form.mpin}
              onChange={(e) => setForm({ ...form, mpin: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Role
            <select
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
              value={form.roleCode}
              onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="submit"
          disabled={invite.isPending}
          className="mt-4 rounded-xl bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {invite.isPending ? 'Adding…' : 'Create login'}
        </button>
      </form>

      <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Cafe roles</h2>
        <div className="space-y-2 text-sm">
          {roles.map((r) => (
            <div key={r.id} className="rounded-xl bg-amber-50/60 px-3 py-2">
              <p className="font-medium">
                {r.name} <span className="text-stone-400">({r.code})</span>
              </p>
              <p className="text-xs text-stone-500">{r.permissions.join(' · ')}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Team users</h2>
        {usersQ.isLoading ? (
          <p className="text-sm text-stone-500">Loading…</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-stone-500">No users yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-stone-500">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Mobile</th>
                  <th className="py-2 pr-3">Roles</th>
                  <th className="py-2 pr-3">Last login</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-stone-100">
                    <td className="py-2 pr-3">
                      {u.firstName} {u.lastName}
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{u.mobile}</td>
                    <td className="py-2 pr-3">
                      {u.roles.map((r) => (
                        <span
                          key={r.code}
                          className="mr-1 inline-block rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900"
                        >
                          {roleLabel(r.code)}
                        </span>
                      ))}
                    </td>
                    <td className="py-2 pr-3 text-xs text-stone-500">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="py-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium hover:bg-stone-50"
                          onClick={() => openEdit(u)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          onClick={() => confirmRemove(u)}
                          disabled={remove.isPending}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              update.mutate();
            }}
          >
            <h2 className="font-bold text-stone-900">Edit login</h2>
            <label className="block text-sm">
              Role
              <select
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                value={editForm.roleCode}
                onChange={(e) => setEditForm((f) => ({ ...f, roleCode: e.target.value }))}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <input
              required
              placeholder="First name"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={editForm.firstName}
              onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
            />
            <input
              placeholder="Last name"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={editForm.lastName}
              onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
            />
            <input
              required
              type="email"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            />
            <input
              required
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={editForm.mobile}
              onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
            />
            <input
              placeholder="New MPIN (optional)"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={editForm.mpin}
              onChange={(e) => setEditForm({ ...editForm, mpin: e.target.value })}
            />
            <input
              type="password"
              placeholder="New password (optional)"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={editForm.password}
              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
            />
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={update.isPending}
                className="flex-1 rounded-xl bg-amber-700 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                className="flex-1 rounded-xl border border-stone-200 py-2 text-sm font-medium"
                onClick={() => setEditUser(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
