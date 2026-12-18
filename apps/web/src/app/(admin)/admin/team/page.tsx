'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import {
  AdminEditorSheet,
  AdminListHeader,
  FieldLabel,
  inputCls,
} from '@/components/admin/admin-editor-sheet';

export default function AdminTeamPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-accountants'],
    queryFn: adminApi.accountants,
  });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: 'CA',
    email: '',
    mobile: '',
    password: '',
    mpin: '',
  });

  const invite = useMutation({
    mutationFn: () => adminApi.inviteAccountant(form),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message || 'CA invited');
      setForm({
        firstName: '',
        lastName: 'CA',
        email: '',
        mobile: '',
        password: '',
        mpin: '',
      });
      qc.invalidateQueries({ queryKey: ['admin-accountants'] });
      setOpen(false);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Invite failed'),
  });

  const users = data?.users ?? [];
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AdminListHeader
        title="Team"
        subtitle="Your CA gets their own login to see GST reports only, not products or orders"
        addLabel="Add CA"
        onAdd={() => setOpen(true)}
      />

      <ul className="adm-group mb-24 min-[981px]:mb-0">
        {isLoading ? <li className="px-4 py-8 text-center text-sm text-muted">Loading…</li> : null}
        {!isLoading && users.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-muted">
            No one added yet. Add your CA so they can download GST files themselves.
          </li>
        ) : null}
        {users.map((u) => (
          <li key={u.id} className="adm-row">
            <span className="adm-row-icon text-sm font-bold">
              {(u.firstName?.[0] ?? '?').toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {u.firstName} {u.lastName}
              </span>
              <span className="block truncate text-[0.76rem] text-[var(--nc-ink-soft)]">
                CA · {u.email}
                {u.mobile ? ` · ${u.mobile}` : ''}
              </span>
            </span>
            <span
              className={cn(
                'shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold',
                String(u.status).toUpperCase() === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-slate-100 text-slate-600',
              )}
            >
              {String(u.status).toUpperCase() === 'ACTIVE'
                ? 'Active'
                : String(u.status).toLowerCase()}
            </span>
          </li>
        ))}
      </ul>

      <AdminEditorSheet
        open={open}
        title="Add CA"
        onClose={() => setOpen(false)}
        onSubmit={() => invite.mutate()}
        saving={invite.isPending}
        saveLabel="Create login"
      >
        <p className="rounded-xl bg-[var(--nc-panel)] px-3 py-2.5 text-xs text-muted">
          Share the email and password with your CA. They can only open the GST page.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <FieldLabel label="First name">
            <input
              required
              value={form.firstName}
              onChange={set('firstName')}
              className={inputCls}
            />
          </FieldLabel>
          <FieldLabel label="Last name">
            <input required value={form.lastName} onChange={set('lastName')} className={inputCls} />
          </FieldLabel>
        </div>
        <FieldLabel label="Email">
          <input
            required
            type="email"
            autoComplete="off"
            value={form.email}
            onChange={set('email')}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="Mobile" hint="10 digits">
          <input
            required
            type="tel"
            inputMode="tel"
            value={form.mobile}
            onChange={set('mobile')}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="Password" hint="At least 8 characters">
          <input
            required
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={form.password}
            onChange={set('password')}
            className={inputCls}
          />
        </FieldLabel>
        <FieldLabel label="MPIN" hint="4–6 digits, for quick login on the phone app">
          <input
            required
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={form.mpin}
            onChange={set('mpin')}
            className={inputCls}
          />
        </FieldLabel>
      </AdminEditorSheet>
    </div>
  );
}
